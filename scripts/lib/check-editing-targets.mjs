// Disposable library only. The source contains duplicate words so a
// replacement at the wrong offset cannot pass just by changing the count.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const note = '00 2问答.md'
const expected = '# 参会说明\n\n交流时间：上午\n\n分会场：上午\n\n讲座时间：上午\n'
const speaker = '00 4发言.txt'

export async function seedEditingTargets(root) {
  await writeFile(path.join(root, note), expected)
  await writeFile(path.join(root, speaker), '开始：发言计划\r\n开场：上午\r\n结束：发言计划\r\n')
  await mkdir(path.join(root, '资料'))
}

export async function checkEditingTargets({ page, root, file, tab, menu, editor, button, screenshot, viewport }) {
  const resize = async (width, height) => {
    await viewport.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor:1, mobile:false})
    await page.waitForFunction(([w,h]) => innerWidth === w && innerHeight === h, [width,height])
  }
  const source = page.getByLabel('同篇笔记对照编辑')
  const dialog = page.locator('.document-find-dialog')
  const replace = page.getByLabel('替换内容', { exact: true })
  const query = page.getByLabel('查找内容', { exact: true })
  const read = () => readFile(path.join(root, note), 'utf8')
  assert.equal(await read(), expected)
  await file(note).click()
  await editor().getByText('参会说明', {exact:true}).waitFor()
  await menu(tab('00 2问答'), '在右侧打开')
  await source.waitFor()
  await resize(922,596)
  await source.focus()
  await source.evaluate(el => el.setSelectionRange(0, el.value.length))
  await source.press('Control+h')
  await query.fill('上午')
  await button('上一处').click()
  await replace.fill('傍晚')
  assert.match(await dialog.locator('[role=status]').first().innerText(), /3\s*\/\s*3/)
  await dialog.getByText('对照源码').waitFor()
  const content = dialog.locator('.n-card__content')
  const bounds = await content.evaluate(e => [e.scrollHeight, e.clientHeight])
  assert.ok(bounds[0] <= bounds[1] + 1, 'unexpected outer scrolling ' + bounds)
  await page.waitForFunction(() => document.querySelector('.sidebar')?.getBoundingClientRect().width < 2)
  await screenshot('22-compact')
  await button('替换这一处').click()
  await page.waitForFunction(text => document.querySelector('textarea[aria-label="同篇笔记对照编辑"]')?.value === text,
    expected.replace('讲座时间：上午', '讲座时间：傍晚'))
  assert.equal(await read(), expected)
  await button('关闭').click()
  await dialog.waitFor({state:'hidden'})
  await source.press('Control+z')
  assert.equal(await source.inputValue(), expected)
  await button('合并').click()
  await source.waitFor({state:'hidden'})

  await menu(file('资料'), '重命名')
  const input = page.locator('.rename-editor input')
  await input.waitFor()
  await page.waitForFunction(() => document.activeElement === document.querySelector('.rename-editor input'))
  assert.deepEqual(await input.evaluate(e => [e.selectionStart, e.selectionEnd]), [0, 2])
  await input.fill('资料?')
  await page.locator('.rename-editor .is-error').waitFor()
  await button('取消').click()
  await input.waitFor({ state: 'hidden' })

  const search = page.getByPlaceholder('搜索文件与正文')
  await search.fill('发言')
  await button('在侧边参考 ' + speaker).click()
  const reference = page.locator('#library-reference')
  await reference.locator('.preview-text').waitFor()
  await resize(828,522)
  await page.waitForFunction(() => document.querySelector('.sidebar')?.hasAttribute('inert'))
  await page.waitForFunction(() => document.querySelector('.editor-main')?.clientWidth > 500)
  await page.waitForFunction(() => document.querySelector('.sidebar')?.getBoundingClientRect().width < 2)
  await screenshot('23-compact-reference')
  const overflows = await reference.locator('.excerpt-actions button').evaluateAll(items =>
    items.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))
  assert.deepEqual(overflows, [])
  await button('返回编辑').click()
  await search.waitFor()
  assert.equal(await search.inputValue(), '发言')
  await button('导航').click()
  await button('参考').click()
  await reference.locator('.preview-text').waitFor()
  await button('返回编辑').click()
  await reference.waitFor({state:'detached'})
  assert.equal(await button('导航').getAttribute('aria-expanded'), 'false')
  assert.equal(await read(), expected)
  console.log('OK last match from selection, folder validation, compact layout, explicit navigation preference')
}
