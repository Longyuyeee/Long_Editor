import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { nativeUserInput } from './v118-native-user-input.mjs'
import { markdownPerformanceFixture } from './markdown-performance-fixture.mjs'
import { exercisePdfDrafts } from './installed-pdf-drafts.mjs'
import { exerciseSaveShortcuts } from './installed-save-shortcuts.mjs'
import { withDeadline } from './with-deadline.mjs'

export async function prepareContinuity(root) {
  await fs.writeFile(path.join(root, '项目交接.md'), markdownPerformanceFixture(), { flag: 'wx' })
  await fs.writeFile(path.join(root, '出差安排.markdown'), '# 出差安排\n\n周五出发，请核实车次。\n', { flag: 'wx' })
}

export async function connect(endpoint, external, errors, origin) {
  let page, diagnostic
  for (let n = 0; n < 100 && !page; n++) {
    const targets = await fetch(endpoint + '/json/list', { signal: AbortSignal.timeout(2500) })
      .then(r => r.json()).catch(error => { diagnostic = error.cause?.code || String(error); return [] })
    if (targets.length) diagnostic = targets.map(target => [target.type, URL.parse(target.url)?.origin])
    page = targets.find(t => t.type === 'page' && t.url.startsWith(origin+'/') && t.url.includes('external=1') === external)
    if (!page) await delay(350)
  }
  assert.ok(page, 'Missing ' + (external ? 'external' : 'main') + ' document window ' + JSON.stringify(diagnostic))
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await withDeadline(() => new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  }), 8000, 'connect to document')
  let id = 0
  const pending = new Map()
  socket.onmessage = event => {
    const reply = JSON.parse(event.data)
    if (reply.method === 'Runtime.exceptionThrown') errors.push(reply.params.exceptionDetails.text)
    const request = pending.get(reply.id)
    if (request) {
      if (reply.error) request.reject(Error(reply.error.message))
      else request.resolve(reply.result)
    }
  }
  const send = (method, params = {}) => {
    const seq = ++id
    return withDeadline(() => new Promise((resolve, reject) => {
      pending.set(seq, { resolve, reject })
      socket.send(JSON.stringify({ method, params, id: seq }))
    }), 20000, method).finally(() => pending.delete(seq))
  }
  const evaluate = async expression => {
    const message = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (message.exceptionDetails) throw Error(message.exceptionDetails.exception?.description || message.exceptionDetails.text)
    return message.result.value
  }
  await send('Runtime.enable')
  const ui = nativeUserInput({ send, evaluate })
  // A CDP target advertises the navigation before its initial blank document
  // has been replaced. Never send input until the actual app has committed.
  await ui.waitFor("location.origin !== 'null' && document.readyState !== 'loading'", 'application document')
  assert.equal(await evaluate('location.origin'), origin)
  const capture = async file => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await fs.writeFile(file, Buffer.from(data, 'base64'))
  }
  return { send, evaluate, capture, ...ui, disconnect: () => socket.close() }
}

export async function exerciseContinuity({ endpoint, origin, root, output, launch, snapshot, checkpoint, duration }) {
  const errors = []
  const main = await connect(endpoint, false, errors, origin)
  const note = path.join(root, '出差安排.markdown')
  const long = path.join(root, '项目交接.md')
  const read = () => fs.readFile(note, 'utf8')
  const tree = name => main.clickText('.library-file-tree .n-tree-node-content__text', name)
  const mainEditor = '#vditor-lib .vditor-wysiwyg'
  const heading = mainEditor + ' h2'
  const small = mainEditor + ' h1'
  const diskBefore = await read()
  let external
  try {
    await main.waitFor('document.querySelector(".app-navigation")', 'main navigation')
    if (!await main.evaluate('!!document.querySelector(".library-file-tree")')) {
      await main.click('.app-navigation [aria-label="资料库"]')
    }
    await tree('项目交接.md')
    const checkLong = async () => {
      await main.waitFor('document.querySelectorAll("' + heading + '").length === 225', '225 headings')
      assert.equal(await main.evaluate('document.querySelectorAll("' + mainEditor + ' table").length'), 167)
      assert.equal(await fs.readFile(long, 'utf8'), markdownPerformanceFixture())
    }
    await checkLong()
    await main.capture(path.join(output, 'long.png'))
    await main.evaluate('window.__idleFrames = 0; window.__raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = callback => window.__raf(time => { window.__idleFrames++; callback(time) })')
    const history = () => main.evaluate('window.__TAURI_INTERNALS__.invoke("list_history",' +
      JSON.stringify({ libraryRoot:root, path:long }) + ').then(rows => rows.map(row => row[0]))')
    const original = await history()
    let observedWindow
    const sample = async (mode, visible, minimized) => {
      await delay(4200)
      const nativeState = await main.evaluate("Promise.all(['is_visible','is_minimized'].map(key => window.__TAURI_INTERNALS__.invoke('plugin:window|' + key, {label:'main'})))")
      console.log('Tauri window state', mode, nativeState)
      assert.deepEqual(nativeState, [visible, minimized], 'Tauri state before ' + mode)
      const frames = await main.evaluate('window.__idleFrames')
      const first = await snapshot()
      if (mode === 'visible') observedWindow = first.hwnd
      assert.equal(first.hwnd, observedWindow)
      assert.equal(first.visible, visible, 'Win32 visibility before ' + mode)
      assert.equal(first.minimized, minimized, 'Win32 minimize before ' + mode)
      await delay(duration)
      const last = await snapshot()
      const deltaFrames = await main.evaluate('window.__idleFrames') - frames
      const seconds = (last.ms - first.ms) / 1000
      const rows = first.processes.map(p => {
        const next = last.processes.find(other => other.id === p.id && other.start === p.start)
        return { id: p.id, type: p.type, cpuSeconds: next ? (next.ticks - p.ticks) / 1e7 : null }
      })
      const cpuSeconds = rows.reduce((total, row) => total + (row.cpuSeconds ?? 0), 0)
      const result = { mode, seconds, first, last, rows, cpuSeconds, oneCorePercent: cpuSeconds * 100 / seconds, deltaFrames }
      await checkpoint('sample', result)
      for (const state of [first, last]) {
        assert.equal(state.hwnd, observedWindow)
        assert.equal(state.visible, visible)
        assert.equal(state.minimized, minimized)
        assert.ok(state.processes.some(p => p.type === 'renderer'))
      }
      assert.ok(seconds >= duration/1000)
      assert.ok(rows.every(p => p.cpuSeconds !== null && p.cpuSeconds >= 0), 'Process tree changed during measurement')
      assert.equal(last.processes.length, rows.length)
      assert.deepEqual(await history(), original, 'Quiet document generated redundant history')
      assert.equal(deltaFrames, 0, 'Unexpected idle animation loop')
    }
    await sample('visible', true, false)
    await main.click('.win-btn.minimize')
    await sample('minimized', true, true)
    await launch()
    await delay(1500)
    await checkLong()
    assert.equal((await snapshot()).minimized, false, 'Failed to restore from minimize')
    await main.click('.win-btn.close')
    await main.clickText('button', '最小化到托盘')
    await sample('tray', false, false)
    await launch()
    await delay(1500)
    await checkLong()
    assert.equal((await snapshot()).visible, true)
    await main.evaluate('window.requestAnimationFrame = window.__raf')
    await main.click(heading)
    await main.key('End','End',35)
    await main.send('Input.insertText', { text: '，补充车次' })
    await main.waitFor('document.querySelector("' + heading + '").textContent.includes("补充车次")', 'long document input')
    await main.key('z','KeyZ',90,2)
    await main.waitFor('document.querySelector("' + heading + '").textContent === "Synthetic section 0"', 'long document undo')
    await main.key('y','KeyY',89,2)
    await main.waitFor('document.querySelector("' + heading + '").textContent.includes("补充车次")', 'long document redo')
    await main.key('z','KeyZ',90,2)
    await main.waitFor('document.querySelector("' + heading + '").textContent === "Synthetic section 0"', 'long document repeated undo')
    await checkLong()
    await checkpoint('long-restored-and-edited')
    await checkScrollAndGraph({ main, snapshot, checkpoint, output, tree })
    await checkLong()
    await exerciseSaveShortcuts({ main, root, output, checkpoint })
    await checkpoint('pdf-drafts', await exercisePdfDrafts({main,root,output}))
    await tree('出差安排.markdown')
    await main.waitFor('document.querySelector("' + small + '")?.textContent === "出差安排"', 'Markdown alias')
    await launch(note)
    external = await connect(endpoint, true, errors, origin)
    const edit = async (target, selector, text) => {
      await target.click(selector)
      await target.key('End','End',35)
      await target.send('Input.insertText',{ text })
      await target.waitFor('document.querySelector("' + selector + '").textContent.includes("' + text + '")', 'draft text')
      await delay(920)
    }
    const other = '#vditor .vditor-wysiwyg h1'
    await external.click(other)
    await external.key('End','End',35)
    await external.send('Input.insertText',{ text:'，临时文字' })
    await external.waitFor('document.querySelector("' + other + '").textContent.includes("临时文字")', 'external input')
    await external.key('z','KeyZ',90,2)
    await external.waitFor('document.querySelector("' + other + '").textContent === "出差安排"', 'immediate undo in external window')
    await edit(external, other, '，车次待确认')
    await edit(main, small, '，改到周四')
    assert.equal(await read(), diskBefore)
    await main.click('[data-testid="library-explicit-save"]')
    for (let n = 0; n < 80 && !(await read()).includes('改到周四'); n++) await delay(125)
    const saved = await read()
    assert.ok(saved.includes('改到周四') && saved.includes('周五出发') && !saved.includes('待确认'))
    await delay(800)
    const dialog = 'document.querySelector(".text-conflict-dialog")'
    if (!await external.evaluate('!!' + dialog)) await external.clickText('button','保存')
    await external.waitFor(dialog + '?.innerText.includes("车次待确认") && ' + dialog + '.innerText.includes("改到周四")', 'both revisions in conflict dialog')
    await external.capture(path.join(output,'conflict.png'))
    await external.clickText('.text-conflict-dialog button', '另存当前副本')
    await external.waitFor('!' + dialog, 'protected copy')
    assert.equal(await read(), saved)
    const copies = (await fs.readdir(root)).filter(name => name.endsWith('.markdown') && name !== path.basename(note))
    assert.equal(copies.length, 1)
    const copy = await fs.readFile(path.join(root,copies[0]),'utf8')
    assert.ok(copy.includes('车次待确认') && copy.includes('周五出发') && !copy.includes('改到周四'))
    assert.deepEqual(errors, [])
    await checkpoint('conflict-kept-both')

    // Another program moves the original while an unsaved draft remains open.
    const moved = path.join(root, '已整理-出差安排.markdown')
    await fs.rename(note, moved)
    await external.clickText('button', '保存')
    await external.waitFor(dialog + '?.innerText.includes("选择位置另存副本")', 'orphan recovery action')
    assert.equal(await external.evaluate(dialog + '.innerText.includes("使用磁盘版本")'), false)
    await external.clickText('.text-conflict-dialog button', '继续编辑')
    await external.waitFor('!' + dialog, 'continue editing without a source')
    assert.ok(await external.evaluate('document.querySelector("' + other + '").textContent.includes("车次待确认")'))
    assert.equal(await fs.readFile(moved,'utf8'), saved)
    await assert.rejects(read(), {code:'ENOENT'})
    assert.deepEqual(errors, [])
    await checkpoint('moved-source-kept-draft')
  } catch (error) {
    await (external || main).capture(path.join(output,'failure.png')).catch(() => {})
    throw error
  } finally {
    external?.disconnect()
    main.disconnect()
  }
}

async function checkScrollAndGraph({ main, snapshot, checkpoint, output, tree }) {
  const point = await main.evaluate(`(() => {
    const editor = document.querySelector('#vditor-lib .vditor-wysiwyg')
    const r = editor.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  })()`)
  const index = () => main.evaluate(`Array.from(document.querySelectorAll('#vditor-lib .vditor-wysiwyg h2'))
    .findIndex(h => h.getBoundingClientRect().bottom > 0)`)
  const measure = async (label, task) => {
    const first = await snapshot()
    await task()
    const last = await snapshot()
    const rows = first.processes.map(p => {
      const next = last.processes.find(other => other.id === p.id && other.start === p.start)
      assert.ok(next && next.ticks >= p.ticks, 'Process changed during ' + label)
      return { type:p.type, cpuSeconds:(next.ticks-p.ticks)/1e7 }
    })
    assert.equal(rows.length, last.processes.length)
    assert.equal(first.hwnd, last.hwnd)
    await checkpoint(label, { seconds:(last.ms - first.ms)/1000, rows })
  }
  for (const direction of [1,-1]) {
    const start = await index()
    await measure(direction === 1 ? 'scroll-down' : 'scroll-up', async () => {
      for (let i=0; i<120; i++) {
        await main.send('Input.dispatchMouseEvent', { type:'mouseWheel', ...point, deltaX:0, deltaY:150*direction })
        await delay(80)
      }
      await delay(4900)
    })
    const end = await index()
    await checkpoint('viewport', {start,end})
    assert.ok(start>=0 && end>=0 && (end-start)*direction>0, 'Long document must actually move')
  }
  await main.click('.app-navigation [aria-label="图谱"]')
  await main.waitFor(`document.querySelector('.graph-main-canvas')?.width > 0 &&
    document.querySelector('.graph-stats')?.innerText.replaceAll(' ', '').includes('2/2节点')`, 'both Markdown files on the graph')
  await delay(6000)
  await main.capture(path.join(output,'graph.png'))
  await main.evaluate('window.__graphFrames=0; window.requestAnimationFrame=cb=>window.__raf(t=>{window.__graphFrames++;cb(t)})')
  await measure('graph-idle', () => delay(15000))
  const frames = await main.evaluate('window.requestAnimationFrame=window.__raf; window.__graphFrames')
  await checkpoint('graph-idle-frames', frames)
  assert.equal(frames, 0, 'Idle graph should stop requesting frames')
  await main.click('.app-navigation [aria-label="资料库"]')
  await tree('项目交接.md')
}
