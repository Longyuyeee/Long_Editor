import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pauseTextReplies } from './check-delayed-writes.mjs'

const files = {
  '01 活动.md': '# 新学期活动\n\n准备签到\n',
  '02 日程.md': '# 日程\n\n本周开幕。\n',
  '04 工作纪要.md': '# 周会\n\n讨论顺序',
  '06 预算.txt': '预算一',
  '12 数据.json': '{ "count": 2 }',
  '13 进度.yaml': 'count: 4\n',
}
export async function seedTextTabs(root) {
  for (const [name, source] of Object.entries(files)) await writeFile(path.join(root, name), source)
}

export async function checkTextTabs({ page, root, file, menu, button, screenshot }) {
  const disk = name => readFile(path.join(root, name), 'utf8')
  const tab = name => page.locator('.workspace-tab').filter({ hasText: name }).first()
  const close = name => tab(name).locator('.close-tab').click()
  const open = async name => {
    await file(name).click()
    await page.waitForFunction(n => testStore.activeTabId?.endsWith(n), name)
  }
  const press = key => page.keyboard.press(key)
  const type = content => page.keyboard.insertText(content)
  const cm = page.locator('.cm-content:visible').first()
  const ready = () => page.waitForFunction(() => document.activeElement?.matches('.cm-content'))
  const waitDraft = (name, text, dirty) => page.waitForFunction(([n, value, d]) =>
    testStore.tabs.some(t => t.path.endsWith(n) && t.content === value && t.isDirty === d), [name, text, dirty])

  await open('01 活动.md')
  await menu(tab('01 活动'), /^固定标签$/)
  await page.locator('.workspace-tab.pinned').filter({ hasText: '01 活动' }).waitFor()
  await open('02 日程.md')
  await open('06 预算.txt')
  await cm.click()
  await press('Control+End')
  await type('，待确认')
  await waitDraft('06 预算.txt', '预算一，待确认', true)
  await open('04 工作纪要.md')
  await close('06 预算')
  await button('转到文档').waitFor()
  await screenshot('30-review')
  await button('转到文档').click()
  await ready()
  assert.equal(await disk('06 预算.txt'), files['06 预算.txt'])
  console.log('OK background close reviewed the right draft without writing')

  await pauseTextReplies(page, 'write_text_document', async ({received, release}) => {
    await close('06 预算')
    await button('保存并关闭').click()
    await received(1)
    await cm.click()
    await press('Control+End')
    await type('，调整金额')
    await waitDraft('06 预算.txt', '预算一，待确认，调整金额', true)
    await release(1)
    await page.getByText(/本次已保存，新增修改尚未保存/).first().waitFor()
  })
  assert.equal(await disk('06 预算.txt'), '预算一，待确认')
  await waitDraft('06 预算.txt', '预算一，待确认，调整金额', true)
  await screenshot('31-still-open')
  await press('Control+z')
  await waitDraft('06 预算.txt', '预算一，待确认', false)
  await press('Control+y')
  await waitDraft('06 预算.txt', '预算一，待确认，调整金额', true)
  console.log('OK save and close retained later typing, undo and redo tracked the actual disk receipt')

  await menu(tab('02 日程'), '关闭其他未固定标签')
  await button('只关闭已保存的').click()
  await tab('04 工作纪要').waitFor({ state: 'detached' })
  assert.deepEqual(await page.evaluate(() => testStore.tabs.map(t => t.title)), ['01 活动', '02 日程', '06 预算'])
  assert.equal(await page.evaluate(() => testStore.tabs[0].pinned), true)
  await ready()
  await screenshot('32-kept')
  await press('Control+Shift+t')
  await page.waitForFunction(() => testStore.activeTabId?.endsWith('04 工作纪要.md'))
  await waitDraft('06 预算.txt', '预算一，待确认，调整金额', true)
  console.log('OK batch cleanup left pinned tab and active draft alone, reopen recovered the clean tab')

  await open('12 数据.json')
  const json = page.locator('.json-workspace .cm-content:visible').first()
  await json.click()
  await press('Control+a')
  await type('{"count":')
  await waitDraft('12 数据.json', '{"count":', true)
  await close('12 数据')
  await button('保存并关闭').click()
  await button('按源码保存').waitFor()
  await screenshot('33-invalid')
  await button('继续编辑').click()
  await ready()
  await waitDraft('12 数据.json', '{"count":', true)
  assert.equal(await disk('12 数据.json'), files['12 数据.json'])
  console.log('OK invalid JSON confirmation cancelled without changing the file')

  await open('13 进度.yaml')
  const yaml = page.locator('.yaml-workspace .cm-content:visible').first()
  await yaml.click()
  await press('Control+a')
  await type('count: 6\n')
  await waitDraft('13 进度.yaml', 'count: 6\n', true)
  await close('13 进度')
  await button('保存并关闭').click()
  await tab('13 进度').waitFor({ state: 'detached' })
  assert.equal((await disk('13 进度.yaml')).trim(), 'count: 6')
  await waitDraft('12 数据.json', '{"count":', true)
  assert.equal(await disk('12 数据.json'), files['12 数据.json'])
  assert.equal(await disk('06 预算.txt'), '预算一，待确认')
  console.log('OK YAML saved independently, JSON and text kept their drafts')
}

// A long, pre-existing Windows file exercises the caret and encoding together.
// Reopening another TXT uses the same editor type, unlike Markdown -> TXT.
const ledger = '01 流水.txt'
const original = '\uFEFF' + Array.from({length: 100}, (_, i) => '第' + (i + 1) + '行').join('\r\n')
export async function seedTextPosition(root) {
  await writeFile(path.join(root, ledger), original)
  await writeFile(path.join(root, '02 价格.txt'), '草案')
}
export async function checkTextPosition({ page, root, file, screenshot }) {
  const doc = page.locator('.text-workspace .cm-content:visible').first()
  const key = key => page.keyboard.press(key)
  const state = (name, ending, dirty) => page.waitForFunction(([n, tail, d]) =>
    testStore.tabs.some(t => t.id === testStore.activeTabId && t.path.endsWith(n) && t.content?.endsWith(tail) && t.isDirty === d),
    [name, ending, dirty])
  const scroll = () => page.locator('.text-workspace .cm-scroller:visible').first().evaluate(el => el.scrollTop)
  const disk = () => readFile(path.join(root, ledger), 'utf8')
  await file('02 价格.txt').click()
  await state('02 价格.txt', '草案', false)
  await file(ledger).click()
  await state(ledger, '第100行', false)
  await doc.click()
  await key('Control+End')
  await page.keyboard.insertText('，审批')
  await state(ledger, '第100行，审批', true)
  await key('Shift+ArrowLeft')
  await key('Shift+ArrowLeft')
  await page.waitForFunction(() => document.getSelection()?.toString() === '审批')
  const top = await scroll()
  assert.ok(top > 0)
  await key('Control+s')
  await state(ledger, '第100行，审批', false)
  assert.equal(await disk(), original + '，审批')
  assert.equal(await page.evaluate(() => document.getSelection()?.toString()), '审批')
  assert.ok(Math.abs(await scroll() - top) <= 2)
  await screenshot('34-bom')
  await key('Control+z')
  await state(ledger, '第100行', true)
  await key('Control+y')
  await state(ledger, '第100行，审批', false)
  await key('Control+End')
  await page.keyboard.insertText('中')
  await state(ledger, '第100行，审批中', true)
  await key('Control+Tab')
  await state('02 价格.txt', '草案', false)
  await page.waitForFunction(() => document.activeElement?.matches('.cm-content'))
  await key('Control+Tab')
  await state(ledger, '第100行，审批中', true)
  await page.waitForFunction(() => document.activeElement?.matches('.cm-content'))
  await page.keyboard.insertText('。')
  await state(ledger, '第100行，审批中。', true)
  assert.equal(await disk(), original + '，审批')
  assert.equal(await readFile(path.join(root, '02 价格.txt'), 'utf8'), '草案')
  await screenshot('35-position')
  console.log('OK 100-line UTF-8 BOM + CRLF, exact bytes, selection, undo, dirty and TXT-to-TXT caret')
}

// Two tabs with the same display name should never share a save handler.
const twinSources = [
  ['项目.toml', 'count = 1\n', 'count = 2\n'],
  ['项目.xml', '<task id="1"/>\n', '<task id="3"/>\n'],
]
export async function seedTwinDocuments(root) {
  for (const [name, before] of twinSources) await writeFile(path.join(root, name), before)
}
export async function checkTwinDocuments({ page, root, file, button, screenshot }) {
  const disk = name => readFile(path.join(root, name), 'utf8')
  for (const [name, , after] of twinSources) {
    await file(name).click()
    const host = page.locator('.' + name.split('.')[1] + '-workspace[data-loading="false"]')
    const area = host.locator('.cm-content:visible').first()
    await area.click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(after)
    await page.waitForFunction(([n, draft]) => testStore.tabs.some(t =>
      t.path.endsWith(n) && t.content === draft && t.isDirty), [name, after])
  }
  for (const [index, [name, , after]] of [...twinSources.entries()].reverse()) {
    await page.locator('.workspace-tab.active .close-tab').click()
    const dialog = page.getByRole('dialog').last()
    await dialog.getByText(name, { exact: false }).waitFor()
    if (index === 1) await screenshot('36-twins')
    await button('保存并关闭').click()
    await page.waitForFunction(n => !testStore.tabs.some(t => t.path.endsWith(n)), name)
    assert.equal(await disk(name), after)
    if (index === 1) {
      const [other, before, draft] = twinSources[0]
      await page.waitForFunction(([n, source]) => testStore.tabs.some(t =>
        t.id === testStore.activeTabId && t.path.endsWith(n) && t.content === source && t.isDirty), [other, draft])
      assert.equal(await disk(other), before)
      await page.locator('.toml-workspace[data-loading="false"]').waitFor()
    }
  }
  console.log('OK matching base names, XML and TOML closed separately with exact contents')
}
