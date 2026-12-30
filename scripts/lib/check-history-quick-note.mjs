// Run with scripts/test-v140-native-workflows.mjs --history-quick-note.
// Keep the visible Markdown identical across all three versions. Only the
// title on the reference definition distinguishes disk, draft and history.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fixture } from './check-markdown-source-split.mjs'

export async function checkHistoryQuickNote({ page, root, file, tab, menu, editor, button, screenshot }) {
  const name = '00 H说明.md'
  const read = filename => readFile(path.join(root, filename), 'utf8')
  const draft = fixture.replace('重要文档', '校对中')
  const historical = fixture.replace('重要文档', '归档标题')
  assert.equal(await read(name), fixture)
  await file(name).click()
  await editor().getByText('交通', {exact:true}).waitFor()
  const owner = await page.evaluate(() => ({
    path: window.testStore.activeTabId, libraryRoot: window.testStore.libraryPath,
  }))
  assert.ok(owner.path.endsWith(name))
  await page.evaluate(args => window.__TAURI_INTERNALS__.invoke('save_history_version', args),
    {...owner, content: historical, maxCount: 20})
  await menu(tab('00 H说明'), '在右侧打开')
  const source = page.getByLabel('同篇笔记对照编辑')
  await source.fill(draft)
  await button('合并').click()
  await source.waitFor({state:'detached'})
  await page.locator('#tab-history').click()
  await page.locator('.sidebar button').filter({hasText:'归档标题'}).first().click()
  const dialog = page.locator('.history-diff-dialog')
  await dialog.getByText('[ref]: ./01.md "校对中"', {exact:true}).waitFor()
  assert.equal(await dialog.locator('.change-heading').count(), 1)
  await screenshot('source-only')
  await button('恢复此处').click()
  await dialog.waitFor({state:'detached'})
  assert.equal(await read(name), fixture)
  const versions = await page.evaluate(args => window.__TAURI_INTERNALS__.invoke('list_history', args), owner)
  assert.ok(versions.some(([,content]) => content === draft), 'Expected a complete draft snapshot')
  await page.waitForFunction(expected => window.testStore.tabs.some(t => t.isDirty && t.content === expected), historical)

  // Save a different note and activate it via the second native window.
  const opened = page.context().waitForEvent('page', {timeout:10000})
  await button('快速笔记').click()
  const quick = await opened
  quick.setDefaultTimeout(10000)
  await quick.waitForURL('**/#/quick-note')
  const library = quick.getByLabel('资料库', {exact:true})
  await quick.locator('select[aria-label="资料库"]:enabled').waitFor()
  assert.equal(await library.inputValue(), root)
  await quick.getByLabel('保存到', {exact:true}).selectOption({label:'根目录'})
  await quick.getByLabel('保存后操作').selectOption('open')
  const area = quick.getByLabel('笔记正文')
  const capture = '# 确认会场\n\n九点开门'
  await area.fill(capture)
  await area.press('Control+s')
  await page.waitForFunction(() => window.testStore.activeTabId?.endsWith('确认会场.md'))
  assert.equal(await read('确认会场.md'), capture)
  assert.equal(await read(name), fixture)
  await tab('00 H说明').click()
  await editor().getByText('交通', {exact:true}).waitFor()
  await menu(tab('00 H说明'), '在右侧打开')
  await source.waitFor()
  assert.equal(await source.inputValue(), historical)
  await screenshot('after-quick-note')
  await source.press('Control+s')
  await page.locator('.document-save-state').filter({hasText:'已保存'}).waitFor()
  assert.equal(await read(name), historical)
  assert.equal(await read('确认会场.md'), capture)
  console.log('OK source-only history, exact backup and quick note handoff')
}
