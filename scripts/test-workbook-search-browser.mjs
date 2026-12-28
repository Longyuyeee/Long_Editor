import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const server = await createServer({ configFile:'vite.config.ts', logLevel:'error',
  server:{host:'127.0.0.1',port:19369,strictPort:true,open:false,hmr:false,watch:{ignored:['**/*']}} })
let browser
try {
  await server.listen()
  browser = await chromium.launch({headless:true,executablePath:process.env.LONGEDIT_BROWSER_PATH || undefined})
  const page = await browser.newPage({viewport:{width:1080,height:700}})
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('http://127.0.0.1:19369/scripts/fixtures/workbook-save-browser.html')
  const formula = page.locator('.formula-bar input[placeholder]')
  const address = page.locator('.formula-bar output')
  const hit = (...args) => page.evaluate(args => window.workbookAudit.openHit(...args),args)
  const selected = async (cell, value) => {
    await page.waitForFunction(cell => document.querySelector('.formula-bar output')?.textContent === cell,cell)
    assert.equal(await formula.inputValue(), value)
  }
  await address.waitFor()
  await page.evaluate(() => { window.workbookAudit.searchPages = true })
  await hit('Sheet2','C2001','预算')
  await selected('C2001','成本预算')
  await hit('Sheet2','A1','清单')
  await selected('A1','第二张表的客户清单')
  await hit('Sheet2','C2001','过期')
  await page.getByText('单元格内容已变化，请刷新搜索结果').first().waitFor()
  await selected('A1','第二张表的客户清单')
  await formula.fill('尚未确认的输入')
  await hit('Sheet1','A1','确认')
  await page.getByText('请先确认或取消正在编辑的单元格').first().waitFor()
  assert.equal(await formula.inputValue(),'尚未确认的输入')
  await formula.press('Escape')
  await page.evaluate(() => { window.workbookAudit.holdReads = true })
  await hit('Sheet1','A1','确认')
  await page.waitForFunction(() => window.workbookAudit.readQueue.length === 1)
  await page.evaluate(() => { window.workbookAudit.holdReads = false })
  await hit('Sheet2','A1','清单')
  await selected('A1','第二张表的客户清单')
  await page.evaluate(() => window.workbookAudit.readQueue.shift().resolve())
  await selected('A1','第二张表的客户清单')
  await page.evaluate(() => { window.workbookAudit.holdReads = true })
  await hit('Sheet1')
  await page.waitForFunction(() => window.workbookAudit.readQueue.length === 1)
  await page.evaluate(() => window.workbookAudit.readQueue.shift().reject())
  await page.getByText('过期读取失败').first().waitFor()
  assert.equal(await page.evaluate(() => window.workbookAudit.readQueue.length),0)
  assert.deepEqual(errors,[])
  console.log('Workbook search passed: paged and same-sheet cells, stale result, pending input, late reply and no retry loop')
} finally {
  await browser?.close()
  await server.close()
}
