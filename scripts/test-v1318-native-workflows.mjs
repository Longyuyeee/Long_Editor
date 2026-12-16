// Isolated Tauri debug instance with native filesystem access and a throwaway library.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, mkdir, writeFile, readFile, access, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { installedMarkdownValueExpression } from './lib/installed-markdown-observation.mjs'
const {chromium}=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE||'playwright')
const executable=path.resolve('src-tauri/target/debug/tauri-app.exe')
const outDir=path.resolve(process.env.LONGEDIT_WEB_DIST||'.tmp/v1318-web')
await access(executable)
await access(path.join(outDir,'index.html'))
const base=await mkdtemp(path.join(tmpdir(),'longedit-v1318-'))
const root=path.join(base,'临时资料库'), config=path.join(base,'config')
for(const dir of ['甲','乙'])await mkdir(path.join(root,dir),{recursive:true})
await mkdir(config)
await writeFile(path.join(root,'甲','同名.md'),'# 甲目录内容\n')
await writeFile(path.join(root,'乙','同名.md'),'# 乙目录内容\n')
const notes=path.join(root,'01方案.md'), content='# 方案\n\n正文\n'
await writeFile(notes,content)
await writeFile(path.join(root,'02说明.txt'),'说明文字')
await writeFile(path.join(root,'03清单.csv'),'商品,数量\n苹果,5\n')
await writeFile(path.join(root,'04图片.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'))
await writeFile(path.join(root,'05工作簿.xlsx'),await readFile('src-tauri/tests/fixtures/workbook/compatibility-baseline.xlsx'))
console.log('Fixture:',base)
const port=19627
const origin='http://127.0.0.1:'+port
const server=await preview({configFile:false,build:{outDir},preview:{port,strictPort:true,host:'127.0.0.1',open:false}})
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
 console.log('Connected to isolated WebView2')
 await page.waitForFunction(()=>!!document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia?._s.get('app')?.activeLibraryPath)
 await page.evaluate(()=>{
  window.testStore=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  if(!location.hash.startsWith('#/library'))location.hash='#/library'
 })
 await page.locator('.library-picker').waitFor({state:'visible'})
}
const file=name=>page.locator('.library-file-tree').getByText(name,{exact:true}).first()
const markdown=()=>page.evaluate(installedMarkdownValueExpression)
async function waitForText(text){
 const end=Date.now()+8000
 while(Date.now()<end){if((await markdown())?.trimEnd()===text.trimEnd())return;await delay(150)}
 assert.equal((await markdown())?.trimEnd(),text.trimEnd())
}
const button=name=>page.getByRole('button',{name,exact:true}).last()
const menu=async (target,action)=>{
 await target.click({button:'right'})
 await page.locator('.n-dropdown-option-body__label:visible').filter({hasText:action}).first().click()
}
const tabCount=()=>page.evaluate(()=>window.testStore.tabs.length)
const previewPanel=()=>page.locator('.quick-preview')
async function verifyPreview(text) {
 await previewPanel().getByText(text,{exact:false}).first().waitFor({timeout:4500})
}
async function verifyLayout(selector) {
 const session=await page.context().newCDPSession(page)
 for(const width of [820,1360]){
  await session.send('Emulation.setDeviceMetricsOverride',{width,height:width===820?640:800,deviceScaleFactor:1,mobile:false})
  await page.waitForFunction(w=>innerWidth===w,width)
  for(const style of ['soft','neo','glass','airy','minimal','sharp']){
   await page.evaluate(style=>{window.testStore.visualStyle=style},style)
   await page.waitForFunction(style=>document.body.dataset.style===style,style)
   assert.ok(await page.locator(selector).count() > 1)
   const clipped=await page.locator(selector).evaluateAll(nodes=>nodes.filter(el=>{
    const r=el.getBoundingClientRect()
    return r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1||!r.width||el.scrollWidth>el.clientWidth+2
   }).map(el=>el.className))
   assert.deepEqual(clipped,[],selector+' '+width+' '+style)
  }
 }
 await session.detach()
 console.log(selector,'fits 6 styles × 2 window sizes')
}
async function closePreview() {
 await page.keyboard.press('Escape')
 await previewPanel().waitFor({state:'hidden'})
}
async function launchFromTree(name){
 await file(name).click({modifiers:['Control']})
 await page.keyboard.press('Space')
 await previewPanel().waitFor({timeout:3500})
}
try{
 await start()
 const before=await tabCount()
 await file('01方案.md').hover()
 await delay(680)
 assert.equal(await page.locator('#file-tree-detail-preview').count(),0)
 const search=page.getByPlaceholder('搜索文件与正文')
 await search.click()
 await page.keyboard.type('A B')
 assert.equal(await search.inputValue(),'A B')
 await search.clear()
 await launchFromTree('01方案.md')
 await verifyPreview('正文')
 await page.keyboard.press('ArrowDown')
 await verifyPreview('说明文字')
 await page.keyboard.press('ArrowRight')
 await verifyPreview('苹果')
 await page.keyboard.press('ArrowRight')
 await page.waitForFunction(()=>document.querySelector('.quick-preview img')?.naturalWidth===1,null,{timeout:4000})
 await page.keyboard.press('ArrowRight')
 await previewPanel().locator('table td').first().waitFor({timeout:5000})
 assert.ok((await previewPanel().locator('table').innerText()).trim())
 await closePreview()
 assert.equal(await tabCount(),before)
 assert.ok(await file('01方案.md').evaluate(el=>el.closest('.n-tree-node').classList.contains('n-tree-node--selected')))
 console.log('Space, arrow navigation, Esc, five formats, selection preserved and no extra tabs passed')
 await page.keyboard.press('Space')
 await verifyPreview('正文')
 await verifyLayout('.quick-preview, .quick-preview footer, .quick-preview button')
 await page.keyboard.press('Space')
 await previewPanel().waitFor({state:'hidden',timeout:3500})
 await menu(file('甲'),'收藏文件夹')
 await page.locator('#tab-quick').click()
 await page.locator('.favorite-folder').getByText('甲',{exact:true}).click()
 await file('同名.md').waitFor()
 await file('乙').click()
 const same=page.locator('.library-file-tree').getByText('同名.md',{exact:true})
 await same.nth(1).waitFor()
 await menu(same.nth(0),'预览 (空格)')
 await previewPanel().waitFor()
 await delay(350)
 await page.keyboard.press('ArrowDown')
 await page.keyboard.press('ArrowUp')
 await page.keyboard.press('ArrowDown')
 const destination=await same.nth(1).evaluate(el=>el.closest('[data-drop-path]').dataset.dropPath)
 await verifyPreview(destination.includes('甲')?'甲目录内容':'乙目录内容')
 assert.equal(await tabCount(),before)
 await previewPanel().getByText('加入临时集合',{exact:true}).click()
 await previewPanel().getByText('已加入临时集合',{exact:true}).click()
 await closePreview()
 console.log('Folder favorite and rapid navigation between same-name notes passed')
 await file('01方案.md').click()
 await waitForText(content)
 await file('02说明.txt').click({modifiers:['Control']})
 await menu(file('02说明.txt'),'加入临时集合（2 个文件）')
 await page.locator('#tab-collections').click()
 await page.locator('.picked-row').filter({hasText:'临时集合'}).click()
 assert.equal(await page.locator('.picked-file').count(),2)
 await verifyLayout('.picked-files, .picked-actions, .picked-actions button')
 await button('命名并保留').click()
 await page.getByPlaceholder('清单名称').fill('方案 资料')
 await page.getByPlaceholder('清单名称').press('Enter')
 await page.locator('.picked-row').filter({hasText:'方案 资料'}).waitFor()
 await page.locator('#tab-files').click()
 await file('01方案.md').click()
 await menu(file('02说明.txt'),'收藏文件')
 await menu(file('02说明.txt'),'重命名 (F2)')
 const rename=page.locator('.rename-editor input')
 await rename.fill('02新')
 await rename.press('Space')
 await rename.pressSequentially('note.txt')
 await button('更新名称').click()
 await file('02新 note.txt').waitFor()
 await menu(file('甲'),'重命名 (F2)')
 await rename.fill('已归档')
 await button('更新名称').click()
 await file('已归档').waitFor()
 await menu(file('02新 note.txt'),'移动到…')
 await page.locator('.directory-field input').fill('已归档')
 await button('移动').click()
 await page.locator('.file-operation-form').waitFor({state:'hidden'})
 assert.equal(await readFile(path.join(root,'已归档','02新 note.txt'),'utf8'),'说明文字')
 await stop()
 await start()
 await page.locator('#tab-quick').click()
 await page.locator('.favorite-folder').getByText('已归档',{exact:true}).waitFor()
 await page.locator('#panel-quick').getByText('02新 note.txt',{exact:true}).first().waitFor()
 await page.locator('#tab-collections').click()
 await page.locator('.picked-row').filter({hasText:'方案 资料'}).click()
 await page.locator('.picked-file').filter({hasText:'02新 note.txt'}).getByText('已归档',{exact:true}).waitFor()
 await button('从清单移除 02新 note.txt').click()
 assert.equal(await page.locator('.picked-file').count(),1)
 await button('删除清单').click()
 await page.locator('.n-dialog').getByText('删除清单',{exact:true}).click()
 await page.locator('.picked-row').waitFor({state:'hidden'})
 assert.equal(await readFile(notes,'utf8'),content)
 assert.equal(await readFile(path.join(root,'已归档','02新 note.txt'),'utf8'),'说明文字')
 console.log('File/folder rename, move, multi-select, persisted list, restart, remove/delete and original file checks passed')
 await page.locator('#tab-files').click()
 if(!await file('02新 note.txt').isVisible())await file('已归档').click()
 await menu(file('02新 note.txt'),'加入临时集合')
 await page.locator('#tab-collections').click()
 await page.locator('.picked-row').filter({hasText:'临时集合'}).click()
 await button('清空').click()
 await page.locator('.n-dialog').getByText('清空',{exact:true}).click()
 await page.locator('.picked-row').waitFor({state:'hidden'})
 assert.equal(await readFile(path.join(root,'已归档','02新 note.txt'),'utf8'),'说明文字')
 await page.locator('#tab-files').click()
 await file('01方案.md').click()
 await waitForText(content)
 await file('04图片.png').click({modifiers:['Shift']})
 await menu(file('04图片.png'),'加入临时集合（3 个文件）')
 await page.locator('#tab-collections').click()
 await page.locator('.picked-row').filter({hasText:'临时集合'}).click()
 assert.equal(await page.locator('.picked-file').count(),3)
 await page.locator('.picked-file').getByText('01方案.md').click()
 await page.locator('.picked-files').waitFor({state:'hidden'})
 await page.locator('#tab-files').click()
 await waitForText(content)
 const editor=page.locator('#vditor-lib .vditor-wysiwyg:visible [contenteditable=true]').first()
 await editor.click()
 await page.keyboard.press('Control+End')
 await page.keyboard.type(' Unsaved draft')
 await page.waitForFunction(()=>window.testStore.tabs.some(t=>t.isDirty))
 await menu(file('01方案.md'),'预览 (空格)')
 await verifyPreview('Unsaved draft')
 await verifyPreview('未保存草稿')
 await closePreview()
 assert.equal(await readFile(notes,'utf8'),content)
 assert.match(await markdown(),/Unsaved draft/)
 assert.deepEqual(errors,[])
 console.log('Shift range, opening a pick, unsaved Markdown, spaces in the editor and unchanged source passed')
} catch(error){
 if(page&&!page.isClosed()){
  console.error('Diagnostics:',await page.evaluate(()=>({url:location.href,library:window.testStore?.activeLibraryPath,labels:document.body.innerText.slice(-220)})).catch(()=>null),errors)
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
