// Isolated Windows debug WebView2 regression. The OS folder chooser is the only
// simulated response. All directory checks, config writes and file I/O are native.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, mkdir, writeFile, readFile, access, readdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { installedMarkdownValueExpression } from './lib/installed-markdown-observation.mjs'
import { relativeFileDestination } from '../src/utils/inlineFileLinks.ts'

const {chromium}=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE||'playwright')
const executable=path.resolve('src-tauri/target/debug/tauri-app.exe')
const outDir=path.resolve('.tmp/v1317-web')
await access(executable)
await access(path.join(outDir,'index.html'))
const base=await mkdtemp(path.join(tmpdir(),'longedit-v1317-'))
const root=path.join(base,'原库'), folder=path.join(base,'甲','同名资料'), empty=path.join(base,'乙','同名资料')
const config=path.join(base,'config'), missing=path.join(base,'已移走')
for(const dir of [root,folder,empty,config])await mkdir(dir,{recursive:true})
const mode=process.argv[2]||'wysiwyg'
assert.ok(['wysiwyg','ir','sv'].includes(mode))
const source=path.join(root,'方案.md'),target=path.join(root,'新 目标.md')
const content='第一轮 [旧方案][方案]。\n第二轮 [新方案][方案]。\n\n[方案]: <设计资料/首版 方案.md#预算> "评审记录"\n'
const expected=content.replace('[新方案][方案]','[新方案]('+relativeFileDestination(source,target,'预算')+' "评审记录")')
const bytes=text=>Buffer.from('\uFEFF'+text.replaceAll('\n','\r\n'))
await writeFile(source,bytes(content))
await writeFile(target,'# 预算\n\n目标正文\n')
await writeFile(path.join(folder,'继续.md'),'# 真实目录\n')
console.log('Fixture:',base)
const port=19627
const origin='http://127.0.0.1:'+port
// Tauri's IPC bridge can be read-only. Replace just the open-dialog call in
// the response served to this WebView, never in the on-disk distribution.
const pickers=new Map()
const assets=path.join(outDir,'assets')
for(const name of (await readdir(assets)).filter(n=>n.endsWith('.js'))){
 const source=await readFile(path.join(assets,name),'utf8')
 if(!source.includes('plugin:dialog|open'))continue
 const patched=source.replace(/[\w$]+\("plugin:dialog\|open",\{options:([\w$]+)\}\)/g,'window.testPick($1)')
 assert.ok(!patched.includes('plugin:dialog|open'),'Unrecognized picker API')
 pickers.set('/assets/'+name,patched)
}
assert.equal(pickers.size,1)
const server=await preview({configFile:false,build:{outDir},preview:{port,strictPort:true,host:'127.0.0.1',open:false},plugins:[{
 name:'test-folder-selection',
 configurePreviewServer(server){
  server.middlewares.use((req,res,next)=>{
   const js=pickers.get(req.url)
   if(!js)return next()
   res.setHeader('Content-Type','text/javascript')
   res.setHeader('Cache-Control','no-store')
   res.end(js)
  })
 }
}]})
let child,browser,page
const errors=[]
async function stop(){
 if(browser)await browser.close().catch(()=>{})
 if(child&&child.exitCode===null&&child.signalCode===null){
  const stopped=once(child,'exit')
  child.kill()
  await stopped
 }
}
async function start(){
 const listener=createServer()
 listener.listen(0,'127.0.0.1')
 await once(listener,'listening')
 const cdp=listener.address().port
 listener.close()
 await once(listener,'close')
 console.log('Debug test port',cdp)
 child=spawn(executable,['--minimized'],{cwd:path.resolve('src-tauri'),windowsHide:true,stdio:['ignore','ignore','inherit'],env:{
  ...process.env,LONGEDIT_E2E_LIBRARY:root,LONGEDIT_E2E_CONFIG_DIR:config,LONGEDIT_E2E_MOTION:'normal',
  WEBVIEW2_USER_DATA_FOLDER:path.join(base,'webview'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+cdp+' --disable-background-timer-throttling --disable-renderer-backgrounding'
 }})
 const until=Date.now()+25000
 let lastError
 while(Date.now()<until&&child.exitCode===null){
  try{
   const {webSocketDebuggerUrl}=await (await fetch('http://127.0.0.1:'+cdp+'/json/version',{signal:AbortSignal.timeout(2000)})).json()
   browser=await chromium.connectOverCDP(webSocketDebuggerUrl,{timeout:5000});break
  }catch(e){lastError=e;await delay(350)}
 }
 if(!browser?.isConnected())throw Error('Debug WebView2 did not start',{cause:lastError})
 const context=browser.contexts()[0]
 page=context.pages()[0]??await context.waitForEvent('page',{timeout:10000})
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.waitForURL(origin+'/**',{timeout:15000})
 const session=await context.newCDPSession(page)
 await session.send('Emulation.setFocusEmulationEnabled',{enabled:true})
 console.log('Connected to isolated WebView2',mode)
 await page.waitForFunction(()=>!!document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia?._s.get('app')?.activeLibraryPath)
 await page.evaluate(()=>{
  window.testStore=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  window.testPick=options=>{
   if(!options?.directory||!Object.hasOwn(window,'pickedFolder'))throw Error('Unexpected dialog')
   const selected=window.pickedFolder
   delete window.pickedFolder
   return Promise.resolve(selected)
  }
  if(!location.hash.startsWith('#/library'))location.hash='#/library'
 })
 await page.locator('.library-picker').waitFor({state:'visible'})
}
const current=()=>page.evaluate(()=>window.testStore.activeLibraryPath)
const readConfig=async()=>JSON.parse(await readFile(path.join(config,'config.json'),'utf8'))
async function pick(value,hero=false){
 await page.evaluate(value=>window.pickedFolder=value,value)
 if(hero)await page.locator('.hero-actions').getByText('打开文件夹…',{exact:true}).click()
 else{
  await page.locator('.library-picker').click()
  await page.locator('.n-dropdown-option-body__label:visible').filter({hasText:'打开文件夹…'}).first().click()
 }
 await page.waitForFunction(()=>!Object.hasOwn(window,'pickedFolder')&&!document.querySelector('.library-picker')?.disabled)
}
async function verifyLayout(){
 const session=await page.context().newCDPSession(page)
 for(const width of [820,1360]){
  await session.send('Emulation.setDeviceMetricsOverride',{width,height:width===820?640:800,deviceScaleFactor:1,mobile:false})
  await page.waitForFunction(width=>innerWidth===width,width)
  for(const style of ['soft','neo','glass','airy','minimal','sharp']){
   await page.evaluate(style=>{window.testStore.visualStyle=style},style)
   await page.waitForFunction(style=>document.body.dataset.style===style,style)
   const buttons=page.locator('.hero-actions button')
   await buttons.first().waitFor()
   assert.equal(await buttons.count(),3)
   await page.locator('.library-picker').click()
   const action=page.locator('.n-dropdown-option-body__label:visible').filter({hasText:'打开文件夹'}).first()
   await action.waitFor()
   await action.click({trial:true})
   await page.keyboard.press('Escape')
   if(await action.isVisible())await page.locator('.hero-title').click()
   await action.waitFor({state:'hidden'})
   const fits=await buttons.evaluateAll(bs=>bs.every(b=>{
    const r=b.getBoundingClientRect()
    return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.width>0&&b.scrollWidth<=b.clientWidth+2
   }))
   assert.ok(fits,'folder controls clipped at '+width+' '+style)
  }
 }
 console.log('OK 6 styles × 2 sizes')
}
const file=name=>page.locator('.library-file-tree').getByText(name,{exact:true}).first()
const markdown=()=>page.evaluate(installedMarkdownValueExpression)
async function waitForText(text){
 const end=Date.now()+8000
 while(Date.now()<end){if((await markdown())?.trimEnd()===text.trimEnd())return;await delay(150)}
 assert.equal((await markdown())?.trimEnd(),text.trimEnd())
}
try{
 await start()
 assert.equal(await current(),root)
 if(mode!=='wysiwyg')await page.evaluate(editorMode=>window.testStore.updateConfig({editorMode,editorModeExplicit:true}),mode)
 await file('方案.md').click()
 const editor=page.locator('#vditor-lib .vditor-'+mode+':visible').first()
 await editor.waitFor()
 await waitForText(content)
 await delay(350)
 const point=await editor.evaluate(root=>{
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  let n
  while((n=walker.nextNode())){
   const start=n.data.indexOf('新方案')
   if(start===-1)continue
   const range=document.createRange()
   range.setStart(n,start);range.setEnd(n,start+1)
   const r=range.getBoundingClientRect()
   if(r.width)return {x:r.left+r.width/2,y:r.top+r.height/2}
  }
 })
 assert.ok(point,'reference usage must be visible')
 await page.mouse.click(point.x,point.y,{button:'right'})
 await page.getByText('更换文件目标…',{exact:true}).first().click()
 const dialog=page.getByTestId('inline-link-repair-dialog')
 await dialog.locator('.n-base-selection').click()
 await page.locator('.n-base-select-option:visible').filter({hasText:'新 目标.md'}).first().click()
 await page.getByTestId('inline-link-repair-apply').click()
 await dialog.waitFor({state:'hidden',timeout:4000})
 await waitForText(expected)
 await page.keyboard.press('Control+z')
 await waitForText(content)
 await page.keyboard.press('Control+y')
 await waitForText(expected)
 await pick(folder)
 assert.equal(await current(),root)
 assert.deepEqual(await readFile(source),bytes(content))
 await waitForText(expected)
 console.log('OK selected occurrence, undo/redo, dirty switch refused')
 await page.locator('#vditor-lib [contenteditable="true"]:visible').first().focus()
 await page.keyboard.press('Control+s')
 await page.waitForFunction(()=>!window.testStore.tabs.some(t=>t.isDirty))
 assert.deepEqual(await readFile(source),bytes(expected))
 await waitForText(expected)
 const success=page.getByText('已安全保存',{exact:true}).first()
 await success.waitFor({state:'hidden'})
 await page.getByTestId('library-explicit-save').click()
 await success.waitFor()
 await waitForText(expected)
 assert.deepEqual(await readFile(source),bytes(expected))
 assert.equal(await readFile(target,'utf8'),'# 预算\n\n目标正文\n')
 console.log('OK saved original BOM, CRLF, title, fragment and untouched definition')
 for(const skipped of [null,root,missing]){
  await pick(skipped)
  assert.equal(await current(),root)
  await waitForText(expected)
 }
 await assert.rejects(access(missing),{code:'ENOENT'})
 assert.equal(await page.evaluate(()=>window.testStore.libraries.length),1)
 await page.locator('#tab-collections').click()
 await page.locator('#panel-collections').waitFor()
 await page.locator('.shell-navigation-action').click()
 await pick(folder)
 await file('继续.md').click()
 await waitForText('# 真实目录')
 await pick(empty)
 await page.locator('.hero-actions').waitFor()
 assert.equal(await current(),empty)
 assert.equal((await readConfig()).libraries.length,3)
 if(mode==='wysiwyg')await verifyLayout()
 await page.locator('.library-picker').click()
 for(const dir of [folder,empty])await page.locator('.n-dropdown-option-body__label:visible').filter({hasText:dir}).first().waitFor()
 await page.locator('.hero-title').click()
 await pick(root,true)
 await waitForText(expected)
 await pick(folder)
 assert.equal((await readConfig()).activeLibraryPath,folder)
 console.log('OK cancel, missing path, current folder, duplicate names, reopen original and empty folder')
 await stop()
 await start()
 assert.equal(await current(),folder)
 assert.equal(await page.evaluate(()=>window.testStore.libraries.length),3)
 await file('继续.md').waitFor()
 assert.deepEqual(errors,[])
 console.log('OK persisted library after a native restart')
} catch(error){
 if(page&&!page.isClosed()){
  console.error('Diagnostics:',await page.evaluate(()=>({url:location.href,selected:window.pickedFolder,library:window.testStore?.activeLibraryPath,labels:document.body.innerText.slice(-220)})).catch(()=>null),errors)
  await page.screenshot({path:path.join(base,'failure.png'),timeout:4000}).catch(()=>{})
 }
 throw error
} finally{
 await stop()
 await new Promise(done=>server.httpServer.close(done))
 // Keep the test Markdown, config and any failure screenshot, but drop the
 // private browser cache so repeated runs don't accumulate Chromium profiles.
 const profile=path.join(base,'webview')
 const resolved=await realpath(profile).catch(()=>null)
 if(resolved&&resolved===path.join(await realpath(base),'webview')){
  await rm(resolved,{recursive:true,maxRetries:5,retryDelay:300}).catch(e=>console.warn('Test profile cleanup:',e.message))
 }
}
