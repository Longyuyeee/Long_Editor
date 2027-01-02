import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pauseTextReplies } from './check-delayed-writes.mjs'

const note = '01 活动.md', budget = '02 预算.txt', minutes = '03 纪要.md'
const files = {
  [note]: '# 读书会活动\n\n旧会场白鹭厅\n\n准备签到\n',
  [budget]: '本周预算\r\n大巴一辆\r\n',
  [minutes]: '# 读书会纪要\n\n开始讨论。\n',
  '方案一/资料/任务单.md': '# 一区任务单\n\n进场时间九点。\n',
  '方案二/资料/任务单.md': '# 二区任务单\n\n确认时间十点。\n',
}
export async function seedPaletteDrafts(root) {
  for (const [name, contents] of Object.entries(files)) {
    const target = path.join(root, name)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, contents)
  }
}

export async function checkPaletteDrafts({ page, root, file, editor, viewport, screenshot, saveOnly }) {
  const disk = name => readFile(path.join(root, name), 'utf8')
  const press = key => page.keyboard.press(key)
  const type = value => page.keyboard.insertText(value)
  const active = name => page.waitForFunction(n => testStore.activeTabId?.replaceAll('\\', '/').endsWith(n), name)
  const palette = page.getByRole('dialog', { name: '命令与资料' })
  const field = palette.getByLabel('搜索资料或命令')
  const cards = palette.locator('.search-file-card')
  const cm = page.locator('.cm-content:visible').first()
  const resize = (width, height) => viewport.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  const show = async () => {
    await press('Control+p')
    await field.waitFor()
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '搜索资料或命令')
  }
  const closed = () => palette.waitFor({ state: 'hidden' })
  const search = async (q, count) => {
    await field.fill(q)
    await palette.locator('.search-page-line [role=status]').filter({ hasText: '当前显示 ' + count + ' 个文件' }).waitFor()
    await palette.locator('.search-page-status[aria-busy=false]').first().waitFor()
    assert.equal(await cards.count(), count)
  }
  const checkDrafts = async () => {
    const dirty = await page.evaluate(() => testStore.tabs.filter(t => t.isDirty).map(t => t.content))
    assert.equal(dirty.length, 2)
    assert.ok(dirty.some(text => text.includes('明天改到赤松馆集合') && !text.includes('白鹭厅')))
    assert.ok(dirty.some(text => text.endsWith('赤松馆场租')))
    for (const name of [note, budget, minutes]) assert.equal(await disk(name), files[name])
  }

  await file(note).click()
  await editor().waitFor()
  await editor().click()
  await press('Control+a')
  await type('明天改到赤松馆集合')
  await page.waitForFunction(() => testStore.tabs.some(t => t.isDirty && t.content.includes('赤松馆')))
  await file(budget).click()
  await cm.click()
  await press('Control+End')
  await type('赤松馆场租')
  await page.waitForFunction(() => testStore.tabs.some(t => t.isDirty && t.content.endsWith('赤松馆场租')))
  if (saveOnly) {
    await resize(945, 598)
    await cm.click()
    await pauseTextReplies(page, 'write_text_document', async ({ received, release }) => {
      await press('Control+s')
      await received(1)
      await show()
      await search('赤松馆', 2)
      assert.equal(await cards.locator('.draft-label').count(), 2)
      await release(1)
      await page.waitForFunction(() => {
        const hits = document.querySelectorAll('.command-palette-container .search-file-card')
        return hits.length === 2 && [...hits].filter(hit => hit.querySelector('.draft-label')).length === 1
      })
    })
    assert.match(await cards.filter({ hasText: note }).innerText(), /未保存/)
    assert.doesNotMatch(await cards.filter({ hasText: budget }).innerText(), /未保存/)
    assert.equal(await disk(budget), files[budget] + '赤松馆场租\r\n')
    assert.equal(await disk(note), files[note])
    await screenshot('35-after-save')
    await press('Escape')
    await closed()
    console.log('OK save completion updates live hits, one CRLF file saved and the other buffer untouched')
    return
  }
  await file(minutes).click()
  await active(minutes)
  await editor().click()
  await press('Control+End')
  await resize(1060, 655)
  await show()
  await search('赤松馆', 2)
  assert.equal(await cards.locator('.draft-label').count(), 2)
  assert.doesNotMatch(await palette.innerText(), /没有找到|已加载 0|共 0 个文件/)
  await screenshot('30-drafts')
  await search('旧会场白鹭厅', 0)
  await palette.locator('.search-page-empty').waitFor()
  assert.doesNotMatch(await palette.innerText(), /共 1 个文件|已加载 1/)
  await screenshot('31-no-stale')
  await palette.locator('.palette-scope').click()
  await page.locator('.n-base-select-option').filter({ hasText: '全部资料库' }).click()
  await search('"赤松馆" -场租', 1)
  assert.match(await cards.innerText(), /游戏设计项目/)
  await cards.getByRole('button', { name: '在侧边参考 ' + note }).click()
  await closed()
  const reference = page.locator('#library-reference')
  await reference.getByText(/明天改到赤松馆集合/).first().waitFor()
  assert.doesNotMatch(await reference.innerText(), /旧会场白鹭厅/)
  await active(minutes)
  await screenshot('32-reference')
  await reference.locator('.reference-close').click()
  await reference.waitFor({ state: 'hidden' })
  await checkDrafts()
  console.log('OK draft-only hits, deleted text hidden, all-libraries scope, exclusion and readonly reference')

  await show()
  await palette.locator('.palette-scope').click()
  await page.locator('.n-base-select-option').filter({ hasText: '当前资料库' }).click()
  await search('任务单', 2)
  const folders = await cards.locator('.search-file-path').allInnerTexts()
  assert.deepEqual([...folders].sort(), ['方案一 / 资料', '方案二 / 资料'])
  await press('ArrowDown')
  await press('Enter')
  await closed()
  await active(folders[1].replaceAll(' / ', '/') + '/任务单.md')
  await show()
  await field.fill('任务单')
  await press('Enter')
  await closed()
  await active(folders[0].replaceAll(' / ', '/') + '/任务单.md')
  await resize(945, 598)
  await show()
  const recent = await palette.locator('.result-item').allInnerTexts()
  assert.ok(recent[0].includes(folders[0]) && recent[1].includes(folders[1]))
  assert.equal(recent.filter(s => s.includes('任务单.md')).length, 2)
  assert.equal(recent.filter(s => s.includes('未保存')).length, 2)
  assert.ok(!recent.join('').includes(root))
  await screenshot('33-recent')
  await checkDrafts()
  console.log('OK keyboard selection, fast Enter on disk hits, same-name recent paths and badges')

  // Hold the real IPC response until after Escape. A queued Enter must expire
  // on close and must not hijack the document on a late network callback.
  await pauseTextReplies(page, 'search_knowledge_libraries_page', async ({ received, release }) => {
    await field.fill(folders[1].startsWith('方案一') ? '进场时间九点' : '确认时间十点')
    await press('Enter')
    await received(1)
    await press('Escape')
    await closed()
    await release(1)
  })
  await delay(280)
  await active(folders[0].replaceAll(' / ', '/') + '/任务单.md')
  await show()
  await field.fill('赤松馆场租')
  await press('Enter')
  await closed()
  await active(budget)
  await page.waitForFunction(() => window.getSelection()?.toString() === '赤松馆场租')
  await screenshot('34-location')
  await checkDrafts()
  console.log('OK Escape cancels pending Enter, fast Enter selects the text in the original dirty TXT tab')
}
