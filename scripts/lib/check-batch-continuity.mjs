import assert from 'node:assert/strict'
import path from 'node:path'
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { pauseTextReplies } from './check-delayed-writes.mjs'

const budget = '01 预算.txt', expense = '交通费.txt', source = '报销明细\r\n大巴一辆'
const a = '通知.md', b = '日程.table.json', c = '费用.txt'
const conflict = '02-' + b
const replacement = '另外一份文件，不能移动'

export async function seedBatch(root, sequence) {
  const files = sequence ? { [a]: '# 通知\n', [b]: '{}', [c]: source, [conflict]: replacement } : { [budget]: source }
  for (const [file, content] of Object.entries(files)) await writeFile(path.join(root, file), content)
  if (!sequence) for (const name of ['归档', '报销', '资料']) await mkdir(path.join(root, name))
}

export async function checkBatch({ page, root, file, menu, button, viewport, screenshot, sequence }) {
  const key = name => page.keyboard.press(name)
  const type = text => page.keyboard.insertText(text)
  const disk = name => readFile(path.join(root, name), 'utf8')
  const resize = (width, height) => viewport.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  const shot = async name => { await wait(330); await screenshot(name) }
  const dialogsClosed = async () => {
    await page.locator('.n-modal, .n-dialog').first().waitFor({ state: 'detached' })
    await page.waitForFunction(() => !document.body.inert)
  }
  const text = value => page.getByText(value, { exact: true }).first()
  const cm = page.locator('.cm-content:visible').first()
  const open = async name => {
    await file(name).click()
    await page.waitForFunction(name => testStore.activeTabId?.endsWith(name), name)
    await wait(380)
  }
  const active = (suffix, tail) => page.waitForFunction(([suffix, tail]) => testStore.tabs.some(t =>
    t.id === testStore.activeTabId && t.path.replaceAll('\\', '/').endsWith('/' + suffix) && t.isDirty && t.content?.endsWith(tail)), [suffix, tail])
  const target = page.getByRole('textbox', { name: '目标文件夹', exact: true })
  const transfer = page.locator('.file-operation-selection')
  await resize(1100, 654)
  if (!sequence) {
    await open(budget)
    await key('Control+x')
    await text('已剪切 1 项').waitFor()
    await key('F2')
    await page.getByPlaceholder('例如：项目说明.md').fill(expense)
    await key('Enter')
    await file(expense).waitFor()
    await dialogsClosed()
    await writeFile(path.join(root, budget), replacement, { flag: 'wx' })
    await menu(file('报销'), /^粘贴/)
    assert.equal(await transfer.innerText(), expense)
    assert.equal(await target.inputValue(), '报销')
    await shot('20-protected')
    await key('Enter')
    await dialogsClosed()
    assert.equal(await disk(budget), replacement)
    assert.equal(await disk('报销/' + expense), source)
    assert.deepEqual((await readdir(path.join(root, '报销'))).filter(v => !v.startsWith('.')), [expense])
    await shot('21-cut')
    console.log('OK cut followed the renamed source. A new file at the original path was not moved.')

    // Move the enclosing folder while a descendant is copied, then create
    // an unrelated file under the old name before requesting Paste.
    await menu(file(expense), /^复制 \(Ctrl\+C\)/)
    await menu(file('报销'), /^移动到/)
    await target.fill('归档')
    await key('Enter')
    await dialogsClosed()
    assert.equal(await disk('归档/报销/' + expense), source)
    await mkdir(path.join(root, '报销'))
    await writeFile(path.join(root, '报销', expense), replacement, { flag: 'wx' })
    await file('资料').click()
    await key('Control+v')
    assert.equal(await transfer.innerText(), '归档/报销/' + expense)
    assert.equal(await target.inputValue(), '资料')
    await shot('22-copy')
    await button('复制').click()
    await dialogsClosed()
    assert.equal(await disk('资料/' + expense), source)
    assert.equal(await disk('归档/报销/' + expense), source)
    assert.equal(await disk('报销/' + expense), replacement)
    console.log('OK copied child followed its moved parent. Old-path replacement, source and destination all verified.')
    return
  }

  const modal = page.locator('.batch-rename-dialog')
  const rows = modal.locator('.rename-row')
  const prefix = modal.getByRole('textbox', { name: '名称前添加' })
  const previewReady = () => page.waitForFunction(() => document.querySelectorAll('.rename-row').length === 3 &&
    document.querySelector('.rename-preview')?.getAttribute('aria-busy') === 'false')
  await open(c)
  await cm.click()
  await key('Control+End')
  await type('，发票在路上')
  await active(c, '发票在路上')
  await open(a)
  for (const name of [b, c]) await file(name).click({ modifiers: ['Control'] })
  await key('F2')
  await prefix.waitFor()
  await previewReady()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '名称前添加')
  await shot('23-ready')

  await pauseTextReplies(page, 'preview_library_renames', async ({ received, release }) => {
    await prefix.fill('旧-')
    await received(1)
    await prefix.fill('新版-')
    await key('Enter')
    await received(2)
    await release(2)
    await previewReady()
    await page.waitForFunction(() => document.activeElement?.innerText?.includes('重命名 3 项') && document.activeElement.tagName === 'BUTTON')
    await release(1)
    await wait(350)
    assert.equal(await rows.locator('strong').first().innerText(), '新版-' + a)
    assert.equal(await disk(a), '# 通知\n')
    assert.ok(!(await readdir(root)).some(name => /^(旧|新版)-/.test(name)))
    await shot('24-preview')
  })
  console.log('OK multi-select F2 focused batch rename. A late preview did not replace the typed rule or mutate files.')
  await modal.locator('.n-base-selection').first().click()
  await text('添加序号').click()
  await button('仅重命名 2 项').waitFor()
  await resize(480, 490)
  await wait(450)
  await modal.locator('.jump-conflict').click()
  await shot('25-compact')
  const compact = await modal.evaluate(el => {
    const box = el.getBoundingClientRect()
    const row = el.querySelector('[data-state=error]').getBoundingClientRect()
    const submit = el.querySelector('[type=submit]').getBoundingClientRect()
    return box.x >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1 &&
      row.top >= 0 && row.bottom <= submit.top && submit.bottom <= innerHeight && el.scrollWidth <= el.clientWidth + 1
  })
  assert.ok(compact, 'The collision and submission must both fit in the narrow window')
  await resize(1180, 706)
  await shot('26-preview')
  await button('仅重命名 2 项').click()
  await rows.filter({ hasText: '已完成' }).nth(1).waitFor()
  await button('刷新预览').waitFor()
  await shot('27-partial')
  assert.equal(await disk(conflict), replacement)
  assert.equal(await disk('01-' + a), '# 通知\n')
  assert.equal(await disk('03-' + c), source)
  await rename(path.join(root, conflict), path.join(root, '往期.table.json'))
  await button('刷新预览').click()
  await button('重命名 1 项').waitFor()
  await previewReady()
  assert.deepEqual(await rows.locator('strong').allInnerTexts(), ['01-' + a, conflict, '03-' + c])
  await shot('28-resume')
  await button('重命名 1 项').click()
  await modal.locator('.rename-row.completed').nth(2).waitFor()
  await button('完成').click()
  await dialogsClosed()
  assert.equal(await disk('往期.table.json'), replacement)
  assert.equal(await disk(conflict), '{}')
  assert.equal(await disk('01-' + a), '# 通知\n')
  await open('03-' + c)
  await active('03-' + c, '发票在路上')
  assert.equal(await disk('03-' + c), source)
  await shot('29-draft')
  await key('Control+s')
  await page.waitForFunction(() => !testStore.tabs.some(t => t.isDirty))
  assert.equal(await disk('03-' + c), source + '，发票在路上')
  assert.equal(await page.evaluate(() => testStore.tabs.filter(t => t.path.endsWith('费用.txt')).length), 1)
  console.log('OK positional numbering after conflict, stable row order, compound extension, dirty background text and CRLF save.')
}
