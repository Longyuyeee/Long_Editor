// Exercise the shipping Vue components against synthetic files. This Vite
// server is test-only and never talks to the desktop or user libraries.
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSubviewGallery } from './workspace-subviews-gallery.mjs'
import {mkdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const {chromium}=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE||'playwright')
const output='.tmp/subview-shots'
await mkdir(output,{recursive:true})
const entry='/scripts/fixtures/workspace-subviews.js'
const server=await createServer({
  configFile:false,cacheDir:'.tmp/subview-cache',server:{host:'127.0.0.1',port:0,hmr:false,open:false,watch:null},
  optimizeDeps:{entries:[entry.slice(1)]},
  plugins:[vue(),{name:'subview-fixture',configureServer({middlewares}){
    middlewares.use('/subviews.html',(req,res)=>{
      res.setHeader('Content-Type','text/html;charset=utf-8')
      res.end('<!doctype html><html lang="zh-CN"><link rel="icon" href="data:,"><style>body{margin:0;font:14px "Inter","Microsoft YaHei",sans-serif;background:var(--theme-bg);color:var(--theme-text)}</style><div id="app"></div><script type="module" src="'+entry+'"></script>')
    })
  }}]
})
const errors=[]
let browser
try {
  await server.listen()
  console.log('Component server ready')
  browser=await chromium.launch({channel:process.env.LONGEDIT_BROWSER||'msedge',headless:true})
  const page=await browser.newPage()
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('Missing required prop')){console.error(msg.text().slice(0,220));errors.push(msg.text().slice(0,220))}})
  await page.goto(server.resolvedUrls.local[0]+'subviews.html',{waitUntil:'commit'})
  await page.waitForFunction(()=>window.openSurface!==undefined,null,{timeout:45000})
  const cases=await page.evaluate(()=>window.cases)
  let checks=0
  for(const key of cases){
    if(process.argv.length>2&&!process.argv.slice(2).includes(key))continue
    await page.setViewportSize({width:920,height:640})
    await page.evaluate(()=>window.design('island'))
    await page.evaluate(key=>window.openSurface(key),key)
    const surface=page.locator(key==='retry'?'.workspace-error-state':'.n-modal:visible').last()
    await surface.waitFor({timeout:4000})
    if(key==='retry'){
      await surface.locator('summary').click()
      assert.ok(await surface.locator('pre').isVisible())
    }
    if(key==='rename'){
      await page.getByLabel('名称前添加').fill('北境-')
      await page.locator('.rename-row[data-state=ready]').first().waitFor({timeout:2500})
      const submit=page.locator('.rename-actions button[type=submit]')
      assert.ok(await submit.evaluate(el=>el.form?.id==='batch-rename-form'&&!el.disabled))
    }
    if(key==='trash')await page.locator('.trash-entry input').first().check({timeout:3000})
    if(key==='transfer'){
      await page.locator('.transfer-selection summary').click({timeout:2500})
      assert.equal(await page.locator('.transfer-selection li').count(),12)
    }
    await delay(250)
    if(['history','structured','conflict'].includes(key)){
      for(let i=0;i<5;i++)await surface.getByText('下一处',{exact:true}).click({timeout:2000})
      const shown=await surface.evaluate(el=>{
        const head=el.querySelector('.diff-lines .head').getBoundingClientRect()
        const row=el.querySelector('[aria-current=step]').getBoundingClientRect()
        return row.top>=head.bottom-2&&row.bottom<=el.querySelector('.diff-lines').getBoundingClientRect().bottom+1
      })
      assert.ok(shown,'selected change hidden in '+key)
    }
    for(const [width,height] of [[920,640],[1440,900],[540,540]]){
      await page.setViewportSize({width,height})
      for(const layout of ['island','folio','studio','classic']){
        await page.evaluate(layout=>window.design(layout),layout)
        await delay(width===920?310:60)
        const bad=await surface.evaluate(el=>{
          const rect=el.getBoundingClientRect()
          const issues=[]
          if(rect.left< -1||rect.right>innerWidth+1||rect.top< -1||rect.bottom>innerHeight+1)issues.push('window '+JSON.stringify(rect))
          for(const panel of [el,...el.querySelectorAll('.n-card__content,.n-card__footer,.n-card-header,form,.rename-rule,.session-targets,.history-content,.archive-item,.template-workspace,.template-default,.import-workspace,.content-scope,.content-options,.bundle,.files,.file-operation-form,.history-comparison,.conflict-actions,.diff-lines,.check-actions,.issues-actions')]){
            if(panel.scrollWidth>panel.clientWidth+3)issues.push('overflow '+panel.className+' '+(panel.scrollWidth-panel.clientWidth))
          }
          const footer=el.querySelector('.n-card__footer')
          if(footer&&footer.querySelector('button')){
            const r=footer.getBoundingClientRect()
            if(r.bottom>innerHeight+1||r.top<0)issues.push('footer')
          }
          return issues
        })
        if(bad.length)errors.push([key,width,layout,...bad])
        if(layout!=='classic'&&(width===920||bad.length||process.env.LONGEDIT_CAPTURE_ALL==='1')){
          await page.screenshot({path:output+'/'+key+'-'+layout+'-'+width+'.png'})
        }
        checks++
      }
    }
    console.log(key,errors.length?'warnings '+errors.length:'OK')
  }
  if(errors.length)console.log(JSON.stringify(errors.slice(0,32)))
  assert.equal(errors.length,0)
  if(process.argv.length===2)await createSubviewGallery(output,cases)
  console.log('Passed',checks,'component checks')
} finally {
  await browser?.close()
  await server.close()
}
