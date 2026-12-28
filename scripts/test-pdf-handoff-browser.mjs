import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {readingPdfFixture} from './lib/pdf-reading-fixture.mjs'
const { chromium }=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const browser=await chromium.launch({executablePath:process.env.LONGEDIT_BROWSER_PATH,headless:true})
const errors=[]
try {
  for (const [width, height, section, top, fit] of [[1000,700,3,0,false],[1440,900,3,3800,true],[1000,700,1,92,false]]) {
    const page=await browser.newPage({viewport:{width,height}})
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/v126-search/Paper.pdf',route=>route.fulfill({contentType:'application/pdf',body:readingPdfFixture(5)}))
    await page.addInitScript(view=>localStorage.setItem('longedit.session-view-state.v1',JSON.stringify({'c:/pdf-fixture/paper.pdf':view})),{scrollTop:top,scrollLeft:0,section:String(section),fitWidth:fit,zoom:1})
    await page.goto((process.env.LONGEDIT_TEST_BASE_URL||'http://127.0.0.1:9000')+'/scripts/fixtures/v1137-pdf-resume-browser.html',{waitUntil:'domcontentloaded',timeout:60000})
    await page.waitForFunction(()=>window.pdfNotesAudit?.calls.some(c=>c.command==='read_pdf_ocr'))
    await page.locator('#pdf-page-'+section+' canvas').first().waitFor({timeout:12000})
    // Wait through scroll and the delayed remember-position callback.
    await page.waitForTimeout(450)
    assert.equal(await page.locator('.page-jump input').inputValue(),String(section))
    const scroll=await page.locator('.page-list').evaluate(list=>list.parentElement.scrollTop)
    if(top===92)assert.ok(Math.abs(scroll-top)<2,'valid within-page offset '+scroll)
    else assert.ok(scroll>0,'must not jump back to the first page')
    console.log('Restored',width,height,'page',section,'offset',top,'->',scroll)
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {await browser.close()}
