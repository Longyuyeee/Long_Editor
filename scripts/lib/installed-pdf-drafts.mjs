import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { trailingCommentsPdf, trailingPdfSha } from './pdf-range-fixture.mjs'

const samples = new URL('../../docs/evidence/source-and-draft-review-2026-12-27/', import.meta.url)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const original = '# 出差安排\n\n请核对周五的车次。\n'
const marker = '这里的 480 美元已经确认过了'
const title = '整理预算.md'
const editor = '#vditor-lib .vditor-wysiwyg'
const sourceName = '预算原件.pdf'

// Disposable library only. The only external write after setup models a PDF
// producer's incremental save. All app actions use the real WebView controls.
export async function exercisePdfDrafts({ main, root, output }) {
  const before = await fs.readFile(new URL('before.pdf', samples))
  const after = await fs.readFile(new URL('after.pdf', samples))
  assert.ok(after.length > before.length && after.subarray(0,before.length).equals(before))
  const pdf = path.join(root, sourceName)
  const note = path.join(root, title)
  const sidecar = pdf + '.annotations.json'
  await fs.writeFile(pdf, before, {flag:'wx'})
  await fs.writeFile(note, original, {flag:'wx'})
  const tree = name => main.clickText('.library-file-tree .n-tree-node-content__text', name)
  const screen = name => main.capture(path.join(output, 'pdf-' + name + '.png'))
  const visible = selector => 'document.querySelector(' + JSON.stringify(selector) + ')?.getClientRects().length'
  const openPdf = async amount => {
    await tree(sourceName)
    await main.waitFor(`[...document.querySelectorAll('.pdf-view .textLayer, .pdf-view .text-layer')].some(e => e.textContent.includes('Budget USD ${amount}'))`, 'actual budget ' + amount)
    await main.clickText('.pdf-task-navigation button', '批注')
  }
  await main.click('[aria-label="刷新列表"]')
  await tree(title)
  await main.waitFor(`document.querySelector('${editor} h1')?.textContent === '出差安排'`, 'target file')
  await main.click(editor+' h1')
  await main.key('End','End',35)
  await main.send('Input.insertText',{text:'（周五要发给客户）'})
  await main.waitFor(`document.querySelector('${editor} h1').textContent.includes('周五要发给客户')`, 'unsaved draft')
  await openPdf(480)
  await main.click('[data-app-tooltip="为当前页添加评论"]')
  await main.fill('.n-dialog textarea', marker)
  await main.clickText('.n-dialog button','添加页评论')
  await main.waitFor(`document.querySelector('.annotation-card')?.textContent.includes('${marker}') && document.querySelector('.annotation-save-state')?.innerText.includes('批注已保存')`, 'comment persisted')
  const savedComment = await fs.readFile(sidecar,'utf8')
  assert.equal(JSON.parse(savedComment).annotations[0].comment, marker)
  await main.clickText('.reading-selection button','全选筛选结果')
  await main.click('.reading-organize')
  await main.waitFor(`document.querySelector('.reading-note-preview')?.innerText.includes('${marker}')`, 'preview')
  const select = 'select[aria-label="阅读笔记插入目标"]'
  await main.tabTo(select)
  await main.key('Home','Home',36)
  for (let n=0; n<20; n++) {
    if (await main.evaluate(`document.querySelector('${select}').selectedOptions[0]?.textContent.includes('整理预算')`)) break
    await main.key('ArrowDown','ArrowDown',40)
  }
  assert.equal(await main.evaluate(`document.querySelector('${select}').selectedOptions[0]?.textContent.includes('整理预算')`),true)
  await main.clickText('.reading-note-footer button','插入草稿')
  await main.waitFor(visible(editor+' h1') + ` && document.querySelector('${editor} h1').textContent.includes('周五要发给客户') && !document.querySelector('.reading-note-preview')`, 'back to the edited note')
  await delay(1200)
  await screen('draft')
  const content = () => main.evaluate(`document.querySelector('${editor}').innerText`)
  const count = text => text.split(marker).length-1
  const draft = await content()
  assert.equal(await fs.readFile(note,'utf8'),original,'Insertion must not auto-save')
  assert.equal(count(draft),1,'The editor must show exactly one insertion')
  assert.ok(!draft.includes('longedit:pdf-reading:'),'Internal metadata must not cover the note')
  assert.ok(await main.evaluate("document.body.innerText.includes('已追加到 整理预算 草稿')"),'Confirm only after editor insertion')
  await main.click(editor+' h1')
  await main.key('z','KeyZ',90,2)
  await main.waitFor("!document.querySelector('#vditor-lib .vditor-wysiwyg').innerText.includes('" + marker + "')", 'undo only the insertion')
  assert.ok((await content()).includes('周五要发给客户'))
  await main.key('y','KeyY',89,2)
  await main.waitFor("document.querySelector('#vditor-lib .vditor-wysiwyg').innerText.includes('" + marker + "')", 'redo note insertion')
  assert.equal(count(await content()),1)
  assert.equal(await fs.readFile(note,'utf8'),original,'Undo and redo must not save')
  await main.click(editor+' h1')
  await main.key('s','KeyS',83,2)
  for (let n=0; n<80 && !(await fs.readFile(note,'utf8')).includes('周五要发给客户'); n++) await delay(125)
  const saved = await fs.readFile(note,'utf8')
  await main.waitFor("document.querySelector('.document-save-state')?.innerText.includes('已保存')", 'reading note save receipt')
  assert.equal(await main.evaluate("document.body.innerText.includes('已追加到 整理预算 草稿')"), false,
    'The draft reminder must be gone when the reading note is saved')
  assert.ok(saved.includes('周五要发给客户') && saved.includes('请核对周五的车次。'))
  assert.deepEqual(await fs.readFile(pdf),before)
  await main.click(editor+' a[href^="longedit://pdf"]')
  await main.waitFor("document.querySelector('.annotation-panel textarea')?.value.includes('" + marker + "')", 'link selects original PDF comment')
  await tree(title)
  await main.waitFor(visible(editor+' h1') + " && document.querySelector('#vditor-lib .vditor-wysiwyg').innerText.includes('" + marker + "')", 'return from source')
  assert.equal(count(await content()),1)
  await fs.appendFile(pdf, after.subarray(before.length))
  await openPdf(620)
  await main.waitFor(`document.querySelector('.annotation-card')?.textContent.includes('${marker}')`,'old comment available for review')
  await main.clickText('.reading-selection button','全选筛选结果')
  await screen('changed')
  const checks = {
    insertedOnce: count(draft)===1 && draft.includes('周五要发给客户'),
    savedOnce: count(saved)===1 && saved.includes('sha256='+sha(before)),
    oldSourceWarning: !!await main.evaluate("document.querySelector('.annotation-alert')?.innerText.trim()"),
    cannotCite: await main.evaluate("document.querySelector('.reading-organize').disabled"),
    cannotAnnotate: await main.evaluate("document.querySelector('[data-app-tooltip=\"为当前页添加评论\"]').disabled"),
    sidecarPreserved: savedComment===await fs.readFile(sidecar,'utf8'),
    sourcePreserved: (await fs.readFile(pdf)).equals(after)
  }
  // A triple click can select the surrounding paragraph and leave both buttons
  // disabled even in a broken build. Drag across the actual matched characters.
  await tree(title)
  await main.waitFor(visible(editor+' h1'), 'note beside reference')
  const search = 'input[placeholder="搜索文件与正文"]'
  await main.fill(search, '美元已经确认')
  await main.click('.search-file-card .knowledge-preview-button')
  await main.waitFor("document.querySelector('#library-reference .preview-state')?.innerText.includes('待核对') && document.querySelector('#library-reference .preview-text mark')", 'old annotation identified in reference')
  await main.click(editor+' h1')
  await main.key('End','End',35)
  const rect = await main.evaluate("document.querySelector('#library-reference .preview-text mark').getBoundingClientRect().toJSON()")
  const mouse = (type, x, buttons) => main.send('Input.dispatchMouseEvent', {
    type, x, y: rect.y + rect.height / 2, buttons, button: 'left', clickCount: 1,
  })
  await mouse('mousePressed', rect.left + 1, 1)
  for (let i = 1; i <= 10; i++) await mouse('mouseMoved', rect.left + 1 + (rect.width - 2) * i / 10, 1)
  await mouse('mouseReleased', rect.right - 1, 0)
  await main.waitFor("window.getSelection().toString().includes('美元已经确认') && document.querySelector('#library-reference .excerpt-actions small')?.innerText.includes('核对')", 'selected stale text has an explicit guard')
  checks.referenceBlocked = await main.evaluate("(() => { const b = [...document.querySelectorAll('#library-reference .excerpt-actions button')]; return b.length === 2 && b.every(el => el.disabled) })()")
  await screen('reference')
  assert.equal(await fs.readFile(note,'utf8'),saved)
  await main.click('#library-reference .reference-close')
  await main.click('.search-file-card .search-match-open')
  await main.waitFor("document.querySelector('.pdf-view .annotation-card.active') && document.querySelector('.annotation-editor textarea')?.value === " + JSON.stringify(marker), 'search selects the original comment for review')
  checks.readOnlyHit = await main.evaluate(`(() => {
    const actions = [...document.querySelectorAll('.annotation-reference-actions button')]
    return document.querySelector('.annotation-editor textarea').disabled && actions.length === 2 &&
      actions.every(button => button.disabled) && !document.querySelector('[data-annotation-id]') &&
      !!document.querySelector('.annotation-alert')?.innerText.trim()
  })()`)
  await screen('readonly')
  assert.equal(savedComment, await fs.readFile(sidecar, 'utf8'))
  assert.deepEqual(await fs.readFile(pdf), after)
  await main.fill(search, '')
  await main.waitFor(visible('.library-file-tree'), 'return to file tree')
  await fs.writeFile(path.join(output,'pdf-drafts.json'),JSON.stringify(checks,null,2)+'\n',{flag:'wx'})
  assert.deepEqual(Object.keys(checks).filter(k=>!checks[k]),[], 'Reading-note and source regressions')
  // Leave the stale-version page first. Its text layer must never count as a new page.
  await tree(title)
  await main.waitFor(visible(editor+' h1') + " && !document.querySelector('.pdf-view .textLayer, .pdf-view .text-layer')", 'back to the saved draft')
  const large = '预算附件.pdf'
  const file = path.join(root, large)
  await fs.writeFile(file, trailingCommentsPdf(), {flag:'wx'})
  await main.click('[aria-label="刷新列表"]')
  const started = performance.now()
  await tree(large)
  await main.waitFor(`[...document.querySelectorAll('.pdf-view .textLayer, .pdf-view .text-layer')].some(e =>
    e.getClientRects().length && e.textContent.includes('Budget USD 480'))`, 'first page with trailing comments')
  const elapsedMs = Math.ceil(performance.now() - started)
  await screen('range')
  const source = sha(await fs.readFile(file))
  assert.equal(source, trailingPdfSha)
  await fs.writeFile(path.join(output,'pdf-range.json'), JSON.stringify({source, elapsedMs})+'\n', {flag:'wx'})
  assert.ok(elapsedMs < 18000, 'PDF with trailing comments must be readable within 18 seconds')
  return checks
}
