import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.LONGEDIT_BROWSER_PATH, headless: true })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1050, height: 690 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto((process.env.LONGEDIT_TEST_BASE_URL || 'http://127.0.0.1:9000') + '/scripts/fixtures/file-management-browser.html')
  await page.getByRole('link', { name: '资料库', exact: true }).click()
  const project = page.locator('[data-drop-path="C:/workflow-fixture/项目方案.md"]')
  await project.waitFor()
  await page.evaluate(() => {
    const original = window.__TAURI_INTERNALS__.invoke
    window.workflowAudit.mode = 'blocked'
    window.__TAURI_INTERNALS__.invoke = async (command, args) => {
      if (command === 'preview_library_move_reference') {
        if (args.warning.line !== 3 || args.warning.path !== '归档.md') throw Error('Wrong source')
        return '参考 ![旧图](旧图.png) <b>原文</b>'
      }
      if (command !== 'preview_library_move_impact') return original(command, args)
      const mode = window.workflowAudit.mode
      return { rows: [{
        source: '项目方案.md', target: args.targetDir + '/项目方案.md',
        documents: mode === 'empty' ? [] : [{ path: '笔记/会议记录.md', count: 2, snapshot: 'original' },
          ...Array.from({length: 30}, (_, i) => ({path: '资料/' + i + '.md', count: 1, snapshot: 'snapshot'}))],
        warnings: mode === 'blocked' ? [{path:'归档.md',line:3,reason:'找不到目标',target:'旧图.png',snapshot:'original'}] : [],
      }] }
    }
  })
  const move = async target => {
    await project.click({ button: 'right' })
    await page.getByText('移动到…', { exact: true }).click()
    await page.getByRole('textbox', { name: '目标文件夹', exact: true }).fill(target)
  }
  const click = name => page.getByRole('button', { name, exact: true }).last().click()
  const calls = () => page.evaluate(() => window.workflowAudit.calls.filter(call => call.command === 'transfer_library_items'))
  const modal = page.locator('.move-impact')
  await move('Inbox')
  await click('移动')
  await modal.getByText('归档.md 第 3 行', { exact: false }).waitFor()
  assert.equal(await page.getByRole('button', { name: '移动并更新' }).count(), 0)
  await modal.getByRole('button', { name: /查看原文/ }).click()
  await modal.getByText('参考 ![旧图](旧图.png) <b>原文</b>', {exact: true}).waitFor()
  assert.equal(await modal.locator('b').count(), 0)
  await click('返回检查')
  await modal.waitFor({ state: 'hidden' })
  assert.equal((await calls()).length, 0)
  await page.evaluate(() => { window.workflowAudit.mode = 'linked' })
  await click('移动')
  await modal.getByText('笔记/会议记录.md').waitFor()
  assert.match(await modal.innerText(), /32 处/)
  assert.equal(await modal.locator('.impact-document').count(), 30)
  await click('下一页')
  await modal.getByText('资料/29.md', { exact: true }).waitFor()
  assert.equal(await modal.locator('.impact-document').count(), 1)
  await click('上一页')
  await page.keyboard.press('Escape')
  await modal.waitFor({ state: 'hidden' })
  assert.equal((await calls()).length, 0)
  assert.equal(await page.getByRole('textbox', { name: '目标文件夹', exact: true }).inputValue(), 'Inbox')
  await click('移动')
  await click('移动并更新')
  await page.waitForFunction(() => window.workflowAudit.store.activeTabId.endsWith('/Inbox/项目方案.md'))
  const sent = await calls()
  assert.equal(sent.length, 1)
  assert.equal(sent[0].args.approved.rows[0].documents[0].snapshot, 'original')
  await page.evaluate(() => { window.workflowAudit.mode = 'empty' })
  const other = page.locator('[data-drop-path="C:/workflow-fixture/会议记录.md"]')
  await other.click({ button: 'right' })
  await page.getByText('移动到…', { exact: true }).click()
  await page.getByRole('textbox', { name: '目标文件夹', exact: true }).fill('Inbox')
  await click('移动')
  await page.waitForFunction(() => window.workflowAudit.disk.has('C:/workflow-fixture/Inbox/会议记录.md'))
  assert.equal((await calls()).length, 2)
  assert.equal(await modal.count(), 0)
  assert.deepEqual(errors, [])
  console.log('Move review passed: unresolved, Escape, retained directory, approved once, no-impact direct move.')
} finally {
  await browser.close()
}
