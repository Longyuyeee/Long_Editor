import assert from 'node:assert/strict'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pauseTextReplies } from './check-delayed-writes.mjs'

const budget = '01 预算.txt', renamed = '交通费.txt', note = '02 日程.md'
const lines = Array.from({ length: 90 }, (_, index) => '第' + (index + 1) + '项交通预算')
const original = '\ufeff' + lines.join('\r\n')
const initialNote = '# 日程\n\n第一天签到。\n'

export async function seedFileActions(root) {
  await writeFile(path.join(root, budget), original)
  await writeFile(path.join(root, note), initialNote)
}

export async function checkFileActions({ page, root, file, button, menu, editor, viewport, screenshot, copyOnly }) {
  const items = page.locator('.n-dropdown-option-body__label:visible')
  const key = value => page.keyboard.press(value)
  const type = text => page.keyboard.insertText(text)
  const cm = page.locator('.cm-content:visible').first()
  const target = page.getByRole('textbox', { name: '目标文件夹', exact: true })
  const ready = async () => {
    try { await page.waitForFunction(() => document.activeElement?.matches('.cm-content')) }
    catch (error) {
      console.error('Focus after move:', await page.evaluate(() => [document.body.inert, document.activeElement?.className]))
      throw error
    }
  }
  const dialogsClosed = () => page.locator('.n-modal, .n-dialog').first().waitFor({ state: 'detached' })
  const disk = name => readFile(path.join(root, name), 'utf8')
  const active = (suffix, tail, dirty = true) => page.waitForFunction(([name, value, changed]) =>
    testStore.tabs.some(t => t.path.replaceAll('\\', '/').endsWith(testStore.libraryPath.replaceAll('\\', '/') + '/' + name) &&
      t.id === testStore.activeTabId && t.content?.endsWith(value) && t.isDirty === changed),
    [suffix, tail, dirty])
  const moveBack = async name => {
    await file(name).click({ button: 'right' })
    await items.filter({ hasText: '更多操作' }).first().hover()
    await items.filter({ hasText: '撤销上次移动' }).first().click()
  }
  await viewport.send('Emulation.setDeviceMetricsOverride', { width: 1050, height: 636, deviceScaleFactor: 1, mobile: false })
  await file(budget).click()
  await cm.click()
  await key('Control+End')
  await type('，待开票')
  await active(budget, '，待开票')

  if (copyOnly) {
    const copyName = '01 预算 - 副本.txt'
    // Only delay the real write result. The duplicate must wait for the
    // originating tab to acknowledge a clean save, not just for a file write.
    await pauseTextReplies(page, 'write_text_document', async ({ received, release }) => {
      await menu(file(budget), /^创建副本$/)
      await button('保存并创建副本').click()
      await received(1)
      await cm.click()
      await key('Control+End')
      await type('，金额待改')
      await active(budget, '待开票，金额待改')
      await release(1)
      await page.getByText('还有未保存的修改，未复制文件', { exact: true }).first().waitFor()
    })
    await active(budget, '待开票，金额待改')
    assert.equal(await disk(budget), original + '，待开票')
    assert.ok(!(await readdir(root)).some(name => name.includes('副本')))
    await screenshot('34-new-input')
    console.log('OK copy stopped when the active draft changed during save')

    await menu(file(budget), /^创建副本$/)
    await button('保存并创建副本').click()
    await file(copyName).waitFor()
    const expected = original + '，待开票，金额待改'
    assert.equal(await disk(budget), expected)
    assert.equal(await disk(copyName), expected)
    await active(budget, '待开票，金额待改', false)
    await file(note).click()
    await editor().click()
    await key('Control+End')
    await type('下午集合')
    await page.waitForFunction(() => testStore.tabs.some(t => t.isDirty && t.content.includes('下午集合')))
    await file(budget).click()
    await active(budget, '待开票，金额待改', false)
    await menu(file(note), /^复制到/)
    await target.fill('备份')
    await key('Enter')
    await button('只复制已保存的版本').waitFor()
    await screenshot('35-saved-only')
    await key('Escape')
    await button('只复制已保存的版本').waitFor({ state: 'hidden' })
    assert.equal(await target.inputValue(), '备份')
    assert.ok(!(await readdir(root)).includes('备份'))
    await button('复制').click()
    await button('只复制已保存的版本').click()
    await dialogsClosed()
    assert.equal(await disk(note), initialNote)
    assert.equal(await disk('备份/' + note), initialNote)
    assert.ok(await page.evaluate(() => testStore.tabs.some(t => t.isDirty && t.content.includes('下午集合'))))
    console.log('OK saved duplicate matches BOM and CRLF, cancelled copy keeps folder, background draft left intact')
    return
  }

  await key('Shift+ArrowLeft')
  await key('Shift+ArrowLeft')
  const selection = () => page.waitForFunction(() => document.getSelection()?.toString() === '开票')
  const scroll = () => page.locator('.cm-scroller:visible').first().evaluate(el => el.scrollTop)
  await selection()
  await delay(180)
  const top = await scroll()
  assert.ok(top > 0)
  const moved = '报销/一月/'
  await menu(file(budget), /^移动到/)
  assert.equal(await target.inputValue(), '')
  assert.equal(await button('移动').isDisabled(), true)
  await target.fill(moved.slice(0, -1))
  await key('Enter')
  await active(moved + budget, '待开票')
  await dialogsClosed()
  await ready()
  await selection()
  assert.ok(Math.abs(await scroll() - top) <= 2)
  assert.equal(await disk(moved + budget), original)
  await screenshot('30-long-move')
  await moveBack(budget)
  await active(budget, '待开票')
  await ready()
  await selection()
  assert.equal(await disk(budget), original)
  await key('Control+z')
  await active(budget, lines.at(-1), false)
  await key('Control+y')
  await active(budget, '待开票')
  console.log('OK 90-line document kept selection, scroll, savepoint and undo through move and normal return')

  await menu(file(budget), /^移动到/)
  await target.fill('报销')
  await key('Enter')
  await active('报销/' + budget, '待开票')
  await dialogsClosed()
  await menu(file(budget), /^重命名/)
  const field = page.getByPlaceholder('例如：项目说明.md')
  await field.waitFor()
  await field.fill(renamed)
  await key('Enter')
  await active('报销/' + renamed, '待开票')
  await dialogsClosed()
  await ready()
  await key('Control+End')
  await type('，核实保险')
  await active('报销/' + renamed, '待开票，核实保险')
  await writeFile(path.join(root, '报销', budget), '另一个人的新文档', { flag: 'wx' })
  await moveBack(renamed)
  await page.getByText('移回原文件夹', { exact: true }).waitFor()
  assert.match(await page.locator('.file-operation-selection').innerText(), /报销\/交通费.txt/)
  assert.equal(await target.inputValue(), '')
  await target.fill('别处')
  await button('回到根目录').click()
  assert.equal(await target.inputValue(), '')
  await screenshot('31-new-name')
  await key('Enter')
  await active(renamed, '待开票，核实保险')
  await dialogsClosed()
  await ready()
  await key('Control+z')
  await active(renamed, '待开票')
  await key('Control+y')
  await active(renamed, '待开票，核实保险')
  assert.equal(await disk(renamed), original)
  await screenshot('32-returned')
  await key('Control+s')
  await active(renamed, '待开票，核实保险', false)
  assert.equal(await disk(renamed), original + '，待开票，核实保险')
  assert.equal(await disk('报销/' + budget), '另一个人的新文档')
  assert.equal(await page.evaluate(() => testStore.tabs.length), 1)
  console.log('OK rename and return kept the new name, selection history and draft. Old-path replacement not touched.')
}

export async function checkFileFeedback({ page, file, menu, viewport, screenshot }) {
  await viewport.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 612, deviceScaleFactor: 1, mobile: false })
  await menu(file(note), /^创建副本$/)
  const notices = page.locator('.n-message:visible').filter({ hasText: /已创建 .* 个副本|已重命名为/ })
  await notices.first().waitFor()
  const originalMessage = await notices.first().elementHandle()
  await menu(file(note), /^重命名/)
  const field = page.getByPlaceholder('例如：项目说明.md')
  await field.fill('集合时间.md')
  await page.keyboard.press('Enter')
  await notices.filter({ hasText: '集合时间.md' }).first().waitFor()
  await file('集合时间.md').waitFor()
  assert.equal(await notices.count(), 1)
  assert.ok(await originalMessage.evaluate(el => el.isConnected && el.innerText.includes('集合时间.md')))
  await delay(220)
  await screenshot('36-latest')
  await notices.first().waitFor({ state: 'hidden' })
  console.log('OK duplicate and rename updated the same success notification, then dismissed it')
}
