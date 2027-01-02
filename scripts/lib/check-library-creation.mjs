import assert from 'node:assert/strict'
import path from 'node:path'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { pauseTextReplies } from './check-delayed-writes.mjs'

const current = '01 活动.md'
const original = '# 读书会活动\n\n会前准备\n'
const memo = '确认白鹭厅'
const project = '方案一.md' // a real directory whose name looks like a document
const parent = '资料'
const folder = '一月活动'

export async function seedCreation(root, scenario) {
  if (scenario === 'creation-resume') {
    await mkdir(path.join(root, 'Inbox'))
    await writeFile(path.join(root, current), original)
  }
  if (scenario === 'named-folders') {
    await mkdir(path.join(root, project, parent), { recursive: true })
    await writeFile(path.join(root, project, parent, '清单.md'), memo)
  }
}

export async function checkCreation({ page, root, file, editor, tab, markdown, screenshot, viewport, scenario }) {
  const key = name => page.keyboard.press(name)
  const type = text => page.keyboard.insertText(text)
  const disk = name => readFile(path.join(root, name), 'utf8')
  const list = async dir => (await readdir(path.join(root, dir))).filter(n => !n.startsWith('.')).sort()
  const resize = async (width, height) => {
    await viewport.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await wait(300)
  }
  const shot = async name => { await wait(330); await screenshot(name) }
  const options = page.locator('.n-dropdown-option-body__label:visible')
  const choose = async label => {
    await page.locator('[data-testid="library-create-menu"]:visible').first().click()
    await options.filter({ hasText: label }).first().click()
  }
  const active = name => page.waitForFunction(name => testStore.activeTabId?.replaceAll('\\', '/').endsWith('/' + name), name)
  const focused = () => page.waitForFunction(() => document.activeElement?.matches('#vditor-lib [contenteditable=true]'))
  const saved = () => page.waitForFunction(() => !testStore.tabs.find(t => t.id === testStore.activeTabId)?.isDirty)
  const drafted = text => page.waitForFunction(text => testStore.tabs.some(t => t.isDirty && t.id === testStore.activeTabId && t.content?.includes(text)), text)
  const open = async name => {
    await file(name).click()
    await active(name)
    await editor().waitFor()
    await wait(510)
  }
  const inEditor = async () => { await editor().click(); await key('Control+End') }
  const close = async () => {
    await page.locator('.new-folder-dialog').waitFor({ state: 'detached' })
    await page.waitForFunction(() => !document.body.inert)
  }
  await resize(1120, 676)
  if (scenario === 'creation-resume') {
    const notice = page.locator('.n-message').filter({ hasText: '已创建' }).getByRole('button', { name: '打开', exact: true }).last()
    await open('方案.md')
    await pauseTextReplies(page, 'create_format_file', async ({ received, release }) => {
      await choose(/^Markdown 笔记/)
      await received(1)
      await open(current)
      await inEditor()
      await type('签到登记表，')
      await drafted('签到登记表')
      await release(1)
      await notice.waitFor()
      await active(current)
      await focused()
      await type('记录人数')
      await drafted('签到登记表，记录人数')
      await shot('30-keep')
      assert.equal(await disk('未命名.md'), '')
      assert.equal(await disk(current), original)
      await notice.click()
      await active('未命名.md')
      await focused()
    })
    await tab('01 活动').click()
    await active(current)
    await page.waitForFunction(() => document.querySelector('#vditor-lib .vditor-wysiwyg')?.textContent.includes('记录人数'))
    await key('Control+s')
    await saved()
    assert.ok((await disk(current)).includes('签到登记表，记录人数'))
    assert.equal(await disk('未命名.md'), '')
    console.log('OK delayed creation did not steal the next sentence. The offer opened the blank file, then Ctrl+S saved to the original path.')
    // Same active tab, so comparing just IDs would miss this gesture.
    await page.locator('.sidebar').getByText('收集箱', { exact: true }).first().click()
    const inbox = page.locator('.inbox-browser')
    await inbox.waitFor()
    const newNote = inbox.getByRole('button', { name: '新建笔记', exact: true })
    await newNote.waitFor()
    await pauseTextReplies(page, 'create_new_file', async ({ received, release }) => {
      await newNote.click()
      await received(1)
      await inEditor()
      await type('活动结束后')
      await drafted('活动结束后')
      await release(1)
      await notice.waitFor()
      await focused()
      await type('归还钥匙')
      await drafted('活动结束后归还钥匙')
      await active(current)
      await shot('31-inbox')
      assert.equal(await disk('Inbox/未命名.md'), '')
    })
    console.log('OK delayed Inbox creation while typing in the same document left the draft in place.')
    return
  }
  if (scenario === 'named-folders') {
    const field = page.getByRole('textbox', { name: '文件夹名称', exact: true })
    const form = page.locator('.new-folder-dialog')
    const submit = form.getByRole('button', { name: '创建', exact: true })
    await file(project).click()
    await choose(/^文件夹$/)
    await field.waitFor()
    await page.waitForFunction(() => document.activeElement?.id === 'new-folder-name')
    await type('取消试验')
    await key('Escape')
    await close()
    assert.deepEqual(await list(project), [parent])
    await file(parent).click({ button: 'right' })
    await options.filter({ hasText: /^新建$/ }).first().hover()
    await options.filter({ hasText: /^文件夹$/ }).first().click()
    await field.waitFor()
    assert.equal(await form.locator('.folder-parent').innerText(), project + ' / ' + parent)
    await resize(480, 454)
    await field.fill('清单.md')
    await field.press('Enter')
    await form.getByText(/已有同名项目/).waitFor()
    assert.ok(await submit.isDisabled())
    assert.equal(await field.inputValue(), '清单.md')
    assert.equal(await disk(project + '/' + parent + '/清单.md'), memo)
    await shot('32-conflict')
    const rect = await form.boundingBox()
    assert.ok(rect.y >= 0 && rect.y + rect.height <= 455 && rect.width <= 480)
    await field.fill('费用?')
    assert.ok(await submit.isDisabled())
    await field.fill(folder)
    await field.evaluate(e => {
      e.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter', isComposing: true }))
      e.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter', repeat: true }))
    })
    await wait(320)
    assert.deepEqual(await list(project + '/' + parent), ['清单.md'])
    await resize(1120, 676)
    await shot('33-name')
    await field.press('Enter')
    await close()
    await file(folder).waitFor()
    await page.locator('[data-testid="library-create-menu"]:visible').first().click()
    await page.getByText('在「' + folder + '」中新建', { exact: true }).waitFor()
    await shot('34-target')
    await options.filter({ hasText: /^Markdown 笔记/ }).first().click()
    const note = [project, parent, folder, '未命名.md'].join('/')
    await active(note)
    await focused()
    await type('读书会流程')
    await drafted('读书会流程')
    await key('Control+s')
    await saved()
    assert.ok((await disk(note)).includes('读书会流程'))
    assert.deepEqual(await list(project + '/' + parent), [folder, '清单.md'].sort())
    await shot('35-created')
    console.log('OK cancel, right-click subfolder, name conflict, IME/repeat Enter, selected destination and saving into that folder.')
    return
  }
  const today = await page.evaluate(() => {
    const d = new Date()
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-') + '.md'
  })
  const dailyPath = 'Daily/' + today
  await choose(/今日笔记/)
  await active(dailyPath)
  await focused()
  await type(memo)
  await drafted(memo)
  await open('方案.md')
  // Explicit folder selection defines which day's file the command opens.
  await file('Daily').click()
  await key('Control+p')
  const input = page.getByLabel('搜索资料或命令')
  await input.fill('>今日笔记')
  await page.locator('.command-palette-container').getByText('今日笔记', { exact: true }).first().waitFor()
  await input.press('Enter')
  await active(dailyPath)
  await focused()
  assert.ok((await markdown()).includes(memo))
  await type('，安排座位')
  await drafted(memo + '，安排座位')
  await shot('36-resume')
  assert.equal(await disk(dailyPath), '')
  assert.deepEqual(await list('Daily'), [today])
  await key('Control+s')
  await saved()
  const body = await disk(dailyPath)
  assert.ok(body.includes(memo + '，安排座位'))
  await tab(today.slice(0, -3)).locator('.close-tab').click()
  await active('方案.md')
  await file('Daily').click()
  await choose(/今日笔记/)
  await active(dailyPath)
  await focused()
  assert.equal(await disk(dailyPath), body)
  assert.ok((await markdown()).includes(memo + '，安排座位'))
  assert.deepEqual(await list('Daily'), [today])
  assert.equal(await page.evaluate(n => testStore.tabs.filter(t => t.path.endsWith(n)).length, today), 1)
  await shot('37-open')
  console.log('OK daily note resumed its unsaved text via the command palette and reopened after a save and close, with no numbered copy.')
}
