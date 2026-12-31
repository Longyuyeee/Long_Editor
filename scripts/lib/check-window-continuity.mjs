// Native hide/show and a process restart. This is not a Windows S4 observation.
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { markdownPerformanceFixture } from './markdown-performance-fixture.mjs'

export async function checkWindowContinuity({ page, root, file, tab, editor, markdown, screenshot, restart }) {
  const long = '项目交接.md', name = '出差安排.markdown'
  const note = path.join(root, name)
  const original = '# 出差安排\n\n周五出发，请核实车次。\n'
  const pending = original.replace('出差安排', '出差安排，车次待确认')
  const final = pending.replace('待确认', '待确认，座位已订')
  const history = () => page.evaluate(args => window.__TAURI_INTERNALS__.invoke('list_history', args),
    {libraryRoot:root, path:note})
  const status = text => page.locator('.document-save-state').filter({hasText:text}).waitFor()
  const readPosition = () => editor().evaluate(el => ({
    top: el.scrollTop,
    section: [...el.querySelectorAll('h2')].findIndex(h => h.getBoundingClientRect().bottom > el.getBoundingClientRect().top)
  }))
  const showLong = async () => {
    await page.waitForFunction(() => document.querySelectorAll('#vditor-lib .vditor-wysiwyg h2').length === 225)
    await delay(700)
    assert.equal(await readFile(path.join(root,long),'utf8'), markdownPerformanceFixture())
  }
  const checkDraft = async () => {
    await status('未保存')
    assert.equal(await markdown(), pending)
    assert.equal(await readFile(note,'utf8'), original)
    assert.equal((await stat(note)).mtimeMs, modified)
    assert.deepEqual(await history(), [])
  }
  const toggle = async command => {
    const visible = await page.evaluate(async cmd => {
      const host = window.__TAURI_INTERNALS__
      await host.invoke('plugin:window|' + cmd)
      await host.invoke('sync_window_visibility')
      return host.invoke('plugin:window|is_visible', {label:'main'})
    }, command)
    assert.equal(visible, command === 'show')
  }
  const modified = (await stat(note)).mtimeMs
  await file(long).click()
  await showLong()
  await editor().hover()
  const delta = await editor().evaluate(el =>
    el.querySelectorAll('h2')[24].getBoundingClientRect().top - el.getBoundingClientRect().top - 50)
  await page.mouse.wheel(0,delta)
  await delay(700)
  const position = await readPosition()
  assert.equal(position.section, 24)
  assert.ok(position.top > 0)
  await file(name).click()
  await editor().getByText('出差安排', {exact:true}).click()
  await page.keyboard.press('End')
  await page.keyboard.insertText('，车次待确认')
  await checkDraft()
  await screenshot('window-draft')
  for (const ms of [5200, 250, 25]) {
    await toggle('hide')
    await delay(ms)
    await toggle('show')
    await checkDraft()
  }
  // No click, refocus or manual cursor repair after the window returns.
  await page.keyboard.insertText('，座位已订')
  assert.equal(await markdown(), final)
  await page.keyboard.press('Control+z')
  await checkDraft()
  await page.keyboard.press('Control+y')
  assert.equal(await markdown(), final)
  await page.keyboard.press('Control+s')
  await status('已保存')
  assert.equal(await readFile(note,'utf8'), final)
  await screenshot('window-saved')
  await tab('出差安排').locator('.close-tab').click()
  await showLong()
  assert.deepEqual(await readPosition(), position)
  await screenshot('window-position')
  const savedHistory = await history()
  assert.deepEqual(savedHistory.map(([,body]) => body), [final, original])
  page = await restart()
  await file(long).click()
  await showLong()
  assert.deepEqual(await readPosition(), position)
  await file(name).click()
  await editor().getByText('出差安排，车次待确认，座位已订', {exact:true}).waitFor()
  await status('已保存')
  assert.equal(await markdown(), final)
  assert.equal(await readFile(note,'utf8'), final)
  assert.deepEqual(await history(), savedHistory)
  await screenshot('window-reopened')
  console.log('OK native window hide/show, draft, undo, save, history and section 24 after restart')
  // Read the very first preview without waiting for the editor's delayed input.
  await page.getByPlaceholder('搜索文件与正文').fill('出差安排')
  const card = page.getByRole('button', {name:'在侧边参考 ' + name, exact:true}).first()
  await card.waitFor()
  const panel = page.locator('.search-document-preview')
  const preview = panel.locator('.preview-text')
  let body = '周五出发，请核实车次。'
  const typeAndCheck = async (extra, button) => {
    await editor().getByText(body, {exact:true}).click()
    await page.keyboard.press('End')
    await page.keyboard.insertText(extra)
    await button.click()
    body += extra
    await preview.waitFor()
    assert.ok((await preview.innerText()).includes(body))
    assert.match(await panel.innerText(), /未保存草稿/)
    assert.match(await page.locator('.document-save-state').innerText(), /未保存/)
    assert.equal(await readFile(note,'utf8'), final)
  }
  await typeAndCheck('我买了九点的车票。', card)
  await panel.getByRole('button', {name:'关闭参考'}).click()
  await typeAndCheck('从南站走。', page.getByTestId('library-reference-toggle'))
  await typeAndCheck('八点半见。', panel.getByRole('button', {name:'刷新参考'}))
  await screenshot('instant-reference')
  assert.deepEqual(await history(), savedHistory)
  await page.getByTestId('library-explicit-save').click()
  await status('已保存')
  assert.equal(await readFile(note,'utf8'), final.replace('周五出发，请核实车次。', body))
  console.log('OK latest live Markdown on first reference, reopen and refresh before save')

  // Select text with the mouse, keeping the insertion point in our own note.
  await panel.getByRole('button', {name:'取消参考来源'}).click()
  await page.getByPlaceholder('搜索文件与正文').fill('方案')
  await page.getByRole('button', {name:'在侧边参考 方案.md', exact:true}).first().click()
  await preview.getByText(/战士在林地出发/).first().waitFor()
  await editor().getByText(body, {exact:true}).click()
  await page.keyboard.press('End')
  const phrase = '战士在林地出发'
  const {left, right, y} = await preview.evaluate((el, phrase) => {
    const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    while (nodes.nextNode()) {
      const node = nodes.currentNode, index = node.textContent.indexOf(phrase)
      if (index < 0) continue
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + phrase.length)
      const box = range.getBoundingClientRect()
      return {left:box.left + 1, right:box.right - 1, y:box.y + box.height / 2}
    }
    throw Error('Missing passage')
  }, phrase)
  await page.mouse.move(left, y)
  await page.mouse.down()
  await page.mouse.move(right, y, {steps:12})
  await page.mouse.up()
  assert.equal(await page.evaluate(() => window.getSelection().toString()), phrase)
  await panel.getByRole('button', {name:'插入到 ' + name}).click()
  const messages = page.locator('.n-message')
  await messages.filter({hasText:/摘录.*尚未保存/}).waitFor()
  assert.ok(!(await readFile(note,'utf8')).includes(phrase))
  await page.keyboard.press('Control+s')
  await status('已保存')
  assert.match(await readFile(note,'utf8'), /战士在林地出发[\s\S]*longedit:\/\/source/)
  const notices = await messages.allInnerTexts()
  assert.equal(notices.filter(text => text.includes('已安全保存')).length, 1)
  assert.doesNotMatch(notices.join(' '), /摘录.*尚未保存/)
  await screenshot('saved-excerpt')
  console.log('OK immediate save after inserting an excerpt leaves no stale draft notice')

  // Hold an actual Windows file handle that allows readers but blocks
  // replacement. Close it before retrying, even if an assertion fails.
  const saved = await readFile(note, 'utf8')
  await editor().getByText(body, {exact:true}).click()
  await page.keyboard.press('End')
  const extra = '请带上胸卡。'
  await page.keyboard.insertText(extra)
  const holder = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "$f=[IO.File]::Open($env:LOCKED_NOTE,'Open','Read','Read');try{Write-Output 'ready';[Console]::ReadLine()}finally{$f.Dispose()}"],
    {windowsHide:true, env:{...process.env, LOCKED_NOTE:note}, stdio:['pipe','pipe','inherit']})
  const closed = once(holder, 'exit')
  const retry = page.getByRole('button', {name:'重试保存', exact:true})
  try {
    const ready = once(holder.stdout, 'data').then(([chunk]) => chunk.toString().trim())
    assert.equal(await Promise.race([ready, closed.then(() => 'exited')]), 'ready')
    await page.keyboard.press('Control+s')
    await messages.filter({hasText:'保存失败'}).waitFor()
    await retry.waitFor()
    assert.equal(await readFile(note, 'utf8'), saved)
    assert.ok((await markdown()).includes(body + extra))
    assert.doesNotMatch((await messages.allInnerTexts()).join(' '), /已安全保存/)
    await screenshot('locked-note')
  } finally {
    holder.stdin.end('\n')
    await closed
  }
  await retry.click()
  await status('已保存')
  assert.equal(await readFile(note, 'utf8'), saved.replace(body, body + extra))
  const receipt = await messages.allInnerTexts()
  assert.doesNotMatch(receipt.join(' '), /保存失败|尚未保存/)
  assert.equal(receipt.filter(text => text.includes('已安全保存')).length, 1)
  // Check the receipt immediately above, then allow the icon transition
  // to finish before capturing the screenshot for visual review.
  await delay(350)
  await screenshot('retry-saved')
  await tab('项目交接').click()
  await messages.filter({hasText:name}).waitFor({state:'hidden', timeout:1200})
  console.log('OK write blocked, original kept, retry replaces error and switching tabs clears receipt')
}
