import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.LONGEDIT_BROWSER_PATH || undefined })
try {
  const base = process.env.LONGEDIT_TEST_BASE_URL || 'http://127.0.0.1:9000'
  const url = base + '/scripts/fixtures/workbook-save-browser.html?resume'
  const page = await browser.newPage({ viewport: { width: 1240, height: 760 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(9000)
  const formula = page.locator('.formula-bar input')
  const address = page.locator('.formula-bar output')
  const at = async value => page.waitForFunction(expected => document.querySelector('.formula-bar output')?.textContent === expected, value)
  const snapshot = () => page.evaluate(async () => {
    const { snapshotWindowDrafts } = await import('/src/services/windowDrafts.ts')
    const { captureWorkspaceViewStates } = await import('/src/services/workspaceViewState.ts')
    snapshotWindowDrafts()
    return captureWorkspaceViewStates(['tasks.xlsx'])['tasks.xlsx']
  })
  const reopen = async (view, flags = '') => {
    await page.evaluate(saved => localStorage.setItem('longedit.view-state.v1', JSON.stringify({ 'tasks.xlsx': saved })), view)
    await page.goto(url + flags + '&test=' + ++iteration)
    await address.waitFor()
  }
  let iteration = 0
  await page.goto(url)
  await address.waitFor()
  await page.evaluate(() => window.workbookAudit.openHit('Sheet2', 'C2001', '成本预算'))
  await at('C2001')
  await page.waitForFunction(() => document.querySelector('.sheet-scroll').scrollTop > 30000)
  await page.locator('.workbook-cell.selected').waitFor()
  const view = await snapshot()
  assert.deepEqual(view.workbookCell, { row: 2000, column: 2 })
  assert.equal(view.section, 'Sheet2')
  assert(!JSON.stringify(view).includes('成本预算'))
  // Reopen a local bookmark in a smaller window, with stale pixel offsets.
  const received = { ...view, scrollTop: 0, scrollLeft: 0 }
  await page.setViewportSize({ width: 820, height: 560 })
  await reopen(received)
  await at('C2001')
  assert.equal(await formula.inputValue(), '成本预算')
  assert(await page.locator('.sheet-scroll').evaluate(el => el.scrollTop > 30000))
  await reopen(view, '&readonly')
  await at('C2001')
  assert(await formula.isDisabled())
  assert.equal(await formula.inputValue(), '成本预算')

  await reopen({ ...view, section: 'Removed' })
  assert.equal(await page.locator('button[aria-pressed=true]').filter({ hasText: 'Sheet1' }).count(), 1)
  assert.equal(await address.innerText(), '—')
  assert.equal(await page.locator('.sheet-scroll').evaluate(el => el.scrollTop), 0)
  await reopen({ ...view, workbookCell: { row: 2001, column: 2 } })
  assert.equal(await address.innerText(), '—')
  await reopen({ section: 'Sheet2', scrollTop: 0, scrollLeft: 0 })
  assert.equal(await address.innerText(), '—')
  await page.locator('.workbook-cell[data-row="0"][data-column="0"]').click()
  await at('A1')
  await page.evaluate(() => { location.hash = '#/workbook?path=other.xlsx' })
  await at('—')
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('longedit.view-state.v1'))['tasks.xlsx'].workbookCell), { row: 0, column: 0 })

  // Do not let a slow page fetch steal a selection or replace a live formula.
  await reopen(view, '&pending')
  await page.waitForFunction(() => window.workbookAudit.readQueue.length === 1)
  await page.locator('.workbook-cell[data-row="0"][data-column="0"]').click()
  await formula.fill('=SUM(B1:B3)')
  await page.evaluate(() => window.workbookAudit.readQueue.shift().resolve())
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await address.innerText(), 'A1')
  assert.equal(await formula.inputValue(), '=SUM(B1:B3)')
  const pending = await snapshot()
  assert.deepEqual(pending.workbookCell, { row: 0, column: 0 })
  assert(!JSON.stringify(pending).includes('SUM'))
  assert.deepEqual(await page.evaluate(() => window.workbookAudit.writes), [])

  await reopen(view, '&pending')
  await page.waitForFunction(() => window.workbookAudit.readQueue.length === 1)
  await page.evaluate(() => window.workbookAudit.openHit('Sheet1', 'A1', '确认交付'))
  await at('A1')
  await page.evaluate(() => window.workbookAudit.readQueue.shift().resolve())
  assert.equal(await formula.inputValue(), '确认交付日期')
  assert.equal((await snapshot()).section, 'Sheet1')
  // A selection underneath a sticky header isn't usable, even if B2 is in the formula bar.
  await reopen({section:'Sheet2',scrollLeft:128,scrollTop:24,workbookCell:{row:1,column:1}}, '&frozen')
  const checkB2 = async () => {
    await at('B2')
    const b2 = page.locator('.workbook-cell[data-row="1"][data-column="1"]')
    await b2.click({trial:true,timeout:2500})
    assert(await b2.evaluate(el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }))
    assert.equal(await formula.inputValue(),'1250.5')
  }
  await checkB2()
  await page.locator('.workbook-cell[data-row="0"][data-column="0"]').click()
  await at('A1')
  await page.evaluate(() => window.workbookAudit.openHit('Sheet2', 'B2', '1250.5'))
  await checkB2()
  assert.deepEqual(errors, [])
  console.log('Workbook resume passed: page 2, read-only, missing sheet, bounds, legacy, tab change, formula race, explicit search and clickable B2 with frozen panes')
} finally { await browser.close() }
