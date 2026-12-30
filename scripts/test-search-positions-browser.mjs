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
  await page.waitForLoadState('networkidle')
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
  await page.goto('http://127.0.0.1:19369/scripts/fixtures/json-redesign-browser.html?jsonc=1')
  await page.locator('.cm-content').first().waitFor()
  await page.waitForLoadState('networkidle')
  const jsonHit = sourceHit => page.evaluate(hit => window.jsonAudit.openHit(hit),sourceHit)
  const field = {line:2,column:10,term:'项目计划',jsonPath:'$.title'}
  await jsonHit(field)
  await page.waitForFunction(() => getSelection().toString() === '项目计划')
  await jsonHit({...field,column:2,term:'title'})
  await page.waitForFunction(() => getSelection().toString() === 'title')
  await jsonHit({...field,jsonPath:'$.enabled'})
  await page.getByText('原文已变化，请刷新搜索结果').first().waitFor()
  assert.equal(await page.evaluate(() => getSelection().toString()),'title')
  assert.deepEqual(errors,[])
  console.log('JSONC search passed: UTF-8 path verification, key/value selection and stale position')
  await page.goto('http://127.0.0.1:19369/scripts/fixtures/file-management-browser.html')
  await page.getByRole('link',{name:'资料库',exact:true}).click()
  await page.evaluate(() => {
    const bridge = window.__TAURI_INTERNALS__, previous = bridge.invoke
    let revision = 0
    bridge.invoke = async (name,args) => {
      if (name !== 'search_knowledge_page') return previous(name,args)
      revision++
      const files = Array.from({length:20},(_,i) => {
        const title = '项目' + i + '.xlsx', path = window.workflowAudit.store.libraryPath + '/' + title
        return {title,path,objectType:'workbook',matches:[{title,path,objectType:'workbook',
          matchKind:'body',locatorKind:'workbook-sheet',locatorObjectId:'预算表',locationLabel:'工作表：预算表',
          workbookCell:{address:'C'+(revision*100+i),term:'项目'},context:'项目内容 '+i,score:70,extractionFailed:false}]}
      })
      return {sessionId:'fixture-'+revision,files,snapshotId:String(revision),totalFiles:files.length,
        scanState:'ready',scanComplete:true,examinedSources:20,totalSources:20,partial:false,warnings:[]}
    }
  })
  const query = page.getByPlaceholder('搜索文件与正文')
  await query.fill('项目')
  await page.getByText('C100 · 预算表',{exact:true}).waitFor()
  await page.getByRole('button',{name:'C100 · 预算表',exact:true}).getByText('C100 · 预算表',{exact:true}).waitFor()
  const viewport = page.getByTestId('library-tree-viewport')
  const before = await viewport.evaluate(el => { el.scrollTop=320; return el.scrollTop })
  assert.ok(before>0)
  await page.getByRole('button',{name:'刷新搜索结果',exact:true}).click()
  await page.getByText('C200 · 预算表',{exact:true}).waitFor()
  await page.getByRole('button',{name:'C200 · 预算表',exact:true}).getByText('C200 · 预算表',{exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'C100 · 预算表',exact:true}).count(),0)
  assert.equal(await query.inputValue(),'项目')
  assert.equal(await viewport.evaluate(el=>el.scrollTop),before)
  assert.deepEqual(errors,[])
  console.log('Search refresh passed: current cell label, preserved query and scroll')
} finally {
  await browser?.close()
  await server.close()
}
