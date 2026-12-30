// Run against a fresh disposable library in test-v140-native-workflows.mjs.
// The data exercises two details hidden by Vditor's WYSIWYG serialization.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const fixture = '# 交通\n\n入口  \n左侧\n\n[条款][ref]\n\n[ref]: ./01.md "重要文档"\n'

export async function checkSourceSplit({page, root, file, tab, menu, editor, button, screenshot}) {
  const note = '00 H说明', name = note + '.md'
  const source = page.getByLabel('同篇笔记对照编辑')
  const status = page.locator('.document-save-state')
  const read = () => readFile(path.join(root, name), 'utf8')
  const key = chord => page.keyboard.press(chord)
  const firstLineEnd = async () => {
    await key('Control+Home')
    await key('End')
  }
  assert.equal(await read(), fixture)
  await file(name).click()
  await editor().getByText('交通', {exact:true}).waitFor()
  await editor().click()
  await firstLineEnd()
  await page.keyboard.insertText(' 站台')
  await status.filter({hasText:'未保存'}).waitFor()
  await menu(tab(note), '在右侧打开')
  await source.waitFor()
  const heading = fixture.replace('交通','交通 站台')
  assert.equal(await source.inputValue(), heading)
  assert.equal(await source.isEditable(), true)
  await source.click()
  await firstLineEnd()
  await page.keyboard.type(' unit one', {delay:55})
  const mixed = heading.replace('站台','站台 unit one')
  assert.equal(await source.inputValue(), mixed)
  await screenshot('18-mixed')
  await key('Control+s')
  await status.filter({hasText:'已保存'}).waitFor()
  assert.equal(await read(), mixed)
  await firstLineEnd()
  await page.keyboard.insertText(' 。')
  await status.filter({hasText:'未保存'}).waitFor()
  await key('Control+z')
  await status.filter({hasText:'已保存'}).waitFor()
  assert.equal(await source.inputValue(), mixed)
  await screenshot('19-undo')
  await button('合并').click()
  await source.waitFor({state:'detached'})
  console.log('OK mixed edits, hard break, reference title, spacing, disk and source undo')
}
