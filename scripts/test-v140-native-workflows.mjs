// Isolated Tauri debug instance with native filesystem access and a throwaway library.
import { spawn,execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, mkdir, writeFile, readFile, access, realpath, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { installedMarkdownValueExpression } from './lib/installed-markdown-observation.mjs'
const {chromium}=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE||'playwright')
const executable=path.resolve('src-tauri/target/debug/tauri-app.exe')
const outDir=path.resolve(process.env.LONGEDIT_WEB_DIST||'.tmp/v140-web')
await access(executable)
await access(path.join(outDir,'index.html'))
const base=await mkdtemp(path.join(tmpdir(),'longedit-v140-'))
const root=path.join(base,'临时资料库'), config=path.join(base,'config')
await mkdir(root)
await mkdir(config)
const trashConflicts = process.argv.includes('--trash-conflicts')
const deleteGuards = trashConflicts || process.argv.includes('--delete-guards')
const batchSequence = process.argv.includes('--batch-sequence')
const batchFiles = batchSequence || process.argv.includes('--clipboard-continuity')
const creation = ['creation-resume', 'named-folders', 'daily-reopen'].find(key => process.argv.includes('--' + key))
const fileManagerRun = deleteGuards || batchFiles || Boolean(creation)
if (creation) {
 const {seedCreation}=await import('./lib/check-library-creation.mjs')
 await seedCreation(root, creation)
}
if (batchFiles) {
 const {seedBatch}=await import('./lib/check-batch-continuity.mjs')
 await seedBatch(root, batchSequence)
}
if (deleteGuards) {
 const {seedTrash}=await import('./lib/check-trash-recovery.mjs')
 await seedTrash(root)
}
const copyDrafts = process.argv.includes('--copy-drafts')
const fileFeedback = process.argv.includes('--file-feedback')
const fileActions = fileFeedback || copyDrafts || process.argv.includes('--file-actions')
if (fileActions) {
 const {seedFileActions}=await import('./lib/check-file-actions.mjs')
 await seedFileActions(root)
}
const paletteSave = process.argv.includes('--palette-save')
const paletteDrafts = paletteSave || process.argv.includes('--palette-drafts')
if (paletteDrafts) {
 const {seedPaletteDrafts}=await import('./lib/check-palette-drafts.mjs')
 await seedPaletteDrafts(root)
}
const twinDocuments = process.argv.includes('--twin-documents')
if (twinDocuments) {
 const {seedTwinDocuments}=await import('./lib/check-text-tabs.mjs')
 await seedTwinDocuments(root)
}
const textPosition = process.argv.includes('--text-position')
if (textPosition) {
 const {seedTextPosition}=await import('./lib/check-text-tabs.mjs')
 await seedTextPosition(root)
}
const textTabs = process.argv.includes('--text-tabs')
if (textTabs) {
 const {seedTextTabs}=await import('./lib/check-text-tabs.mjs')
 await seedTextTabs(root)
}
const inboxWriting = process.argv.includes('--inbox-writing')
if (inboxWriting) {
 const {seedInboxWriting}=await import('./lib/check-inbox-writing.mjs')
 await seedInboxWriting(root)
}
const tableSelection = process.argv.includes('--table-selection')
if (tableSelection) {
 const {seedTableSelection}=await import('./lib/check-table-selection.mjs')
 await seedTableSelection(root)
}
const editingTargets = process.argv.includes('--editing-targets')
if (editingTargets) {
 const {seedEditingTargets}=await import('./lib/check-editing-targets.mjs')
 await seedEditingTargets(root)
}
const splitOnly = process.argv.includes('--markdown-split')
const historyOnly = process.argv.includes('--history-quick-note')
const windowOnly = process.argv.includes('--window-continuity')
const delayedWrites = process.argv.includes('--delayed-writes')
const delayedReads = process.argv.includes('--delayed-reads')
const delayedHighlight = process.argv.includes('--delayed-highlight')
if (delayedHighlight) {
 const {seedHighlightedNote}=await import('./lib/check-delayed-highlight.mjs')
 await seedHighlightedNote(root)
}
if (delayedReads) {
 const {seedDelayedReads}=await import('./lib/check-delayed-reads.mjs')
 await seedDelayedReads(root)
}
if (delayedWrites) {
 const {seedDelayedWrites}=await import('./lib/check-delayed-writes.mjs')
 await seedDelayedWrites(root)
}
if (windowOnly) {
 const {prepareContinuity}=await import('./lib/installed-continuity.mjs')
 await prepareContinuity(root)
}
if (splitOnly || historyOnly) {
 const {fixture}=await import('./lib/check-markdown-source-split.mjs')
 await writeFile(path.join(root,'00 H说明.md'),fixture)
}
const notes=path.join(root,'方案.md'),content='# 方案\n\n战士在林地出发。\n\n攻击力记录\n'
await writeFile(notes,content)
await writeFile(path.join(root,'配置.json'),'{"roles":[{"id":"knight","hp":120}]}')
await writeFile(path.join(root,'记录.csv'),'角色,血量\n战士,120\n')
await writeFile(path.join(root,'参考.md'),'# 参考\n\n[来源一](方案.md)\n\n[来源二](方案.md)\n')
const workbook=path.join(root,'角色属性.xlsx')
const xlsx=value=>execFileSync('python',['-c','from openpyxl import Workbook;import sys;w=Workbook();s=w.active;s.title="战士";s["A9"]="战士";s["D9"]=int(sys.argv[2]);w.create_sheet("法师");w.save(sys.argv[1])',workbook,String(value)])
xlsx(120)
console.log('Fixture:',base)
const port=Number(process.env.LONGEDIT_E2E_PORT || (fileManagerRun ? 9000 : 19627))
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
async function start(library=root,configDir=config){
 const listener=createServer()
 listener.listen(0,'127.0.0.1')
 await once(listener,'listening')
 const cdp=listener.address().port
 listener.close()
 await once(listener,'close')
 console.log('Debug test port',cdp)
 child=spawn(executable,['--minimized'],{cwd:path.resolve('src-tauri'),windowsHide:true,stdio:['ignore','ignore','inherit'],env:{
  ...process.env,LONGEDIT_E2E_LIBRARY:library,LONGEDIT_E2E_CONFIG_DIR:configDir,LONGEDIT_E2E_MOTION:'normal',
  WEBVIEW2_USER_DATA_FOLDER:path.join(base,'webview'),WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+cdp+(windowOnly?'':' --disable-background-timer-throttling --disable-renderer-backgrounding')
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
 page.setDefaultTimeout(fileManagerRun ? 45000 : 15000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.waitForURL(origin+'/**', fileManagerRun ? { waitUntil: 'domcontentloaded', timeout: 45000 } : { timeout: 15000 })
 const session=await context.newCDPSession(page)
 if (!windowOnly) await session.send('Emulation.setFocusEmulationEnabled',{enabled:true})
 // Every start, including restart and the exported project, launches minimized.
 // Restore this test window so WebView2 actually paints before taking screenshots.
 await page.evaluate(async()=>{
  await window.__TAURI_INTERNALS__.invoke('plugin:window|show')
  await window.__TAURI_INTERNALS__.invoke('sync_window_visibility')
 })
 console.log('Connected to isolated WebView2')
 await page.waitForFunction(()=>!!document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia?._s.get('app')?.activeLibraryPath)
 await page.evaluate(()=>{
  window.testStore=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  window.testStore.libraries.find(item=>item.path===window.testStore.activeLibraryPath).name='游戏设计项目'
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
const editor=()=>page.locator('#vditor-lib .vditor-wysiwyg:visible [contenteditable=true]').first()
const tab=name=>page.locator('.workspace-tab').filter({hasText:name}).first()
const cell=()=>page.locator('.workbook-cell[data-row="8"][data-column="3"]:visible').first()
async function paste(){
 await editor().click()
 await page.keyboard.press('Control+End')
 await editor().evaluate(el=>{
  const data=new DataTransfer()
  data.setData('text/plain',window.clip)
  el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true,bubbles:true}))
 })
 await delay(520)
}
const clip=()=>page.evaluate(()=>window.clip)
const showMenu=async (target,name)=>{
 console.log('context menu',name,await target.evaluate(t=>[t.tagName,t.closest('pre')?.className,t.closest('pre')?.contentEditable]))
 await target.click({button:'right'})
 await page.getByText(name,{exact:true}).last().click()
}
const openNote=async()=>{
 await file('方案.md').click()
 await editor().waitFor()
 await delay(430)
}
async function setup(){
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.clip=text},readText:async()=>window.clip},configurable:true}))
 const session=await page.context().newCDPSession(page)
 await session.send('Emulation.setDeviceMetricsOverride',{width:1420,height:870,deviceScaleFactor:1,mobile:false})
 page.setDefaultTimeout(fileManagerRun ? 18000 : 9000)
 return session
}
const screenshot=async name=>page.screenshot({path:path.join(base,name+'.png'),scale:'css'})
try{
 await start()
 const viewport=await setup()
 if (creation) {
   const {checkCreation}=await import('./lib/check-library-creation.mjs')
   await checkCreation({page,root,file,editor,tab,markdown,screenshot,viewport,scenario:creation})
   assert.deepEqual(errors,[])
 } else if (batchFiles) {
   const {checkBatch}=await import('./lib/check-batch-continuity.mjs')
   await checkBatch({page,root,file,menu,button,viewport,screenshot,sequence:batchSequence})
   assert.deepEqual(errors,[])
 } else if (deleteGuards) {
   const {checkTrash}=await import('./lib/check-trash-recovery.mjs')
   await checkTrash({page,root,file,button,menu,viewport,screenshot,conflicts:trashConflicts})
   assert.deepEqual(errors,[])
 } else if (fileFeedback) {
  const {checkFileFeedback}=await import('./lib/check-file-actions.mjs')
  await checkFileFeedback({page,file,menu,viewport,screenshot})
  assert.deepEqual(errors,[])
 } else if (fileActions) {
  const {checkFileActions}=await import('./lib/check-file-actions.mjs')
  await checkFileActions({page,root,file,button,menu,editor,viewport,screenshot,copyOnly:copyDrafts})
  assert.deepEqual(errors,[])
 } else if (paletteDrafts) {
  const {checkPaletteDrafts}=await import('./lib/check-palette-drafts.mjs')
  await checkPaletteDrafts({page,root,file,editor,viewport,screenshot,saveOnly:paletteSave})
  assert.deepEqual(errors,[])
 } else if (twinDocuments) {
  const {checkTwinDocuments}=await import('./lib/check-text-tabs.mjs')
  await checkTwinDocuments({ page, root, file, button, screenshot })
  assert.deepEqual(errors,[])
 } else if (textPosition) {
  const {checkTextPosition}=await import('./lib/check-text-tabs.mjs')
  await checkTextPosition({ page, root, file, screenshot })
  assert.deepEqual(errors,[])
 } else if (textTabs) {
  const {checkTextTabs}=await import('./lib/check-text-tabs.mjs')
  await checkTextTabs({ page, root, file, menu, button, screenshot })
  assert.deepEqual(errors,[])
 } else if (inboxWriting) {
  const {checkInboxTargets,checkInboxDailyCommand,checkQuickWindow}=await import('./lib/check-inbox-writing.mjs')
  await checkInboxTargets({page,root,editor,file,screenshot})
  await checkInboxDailyCommand({page,root,screenshot})
  await checkQuickWindow({page,root,button,screenshot})
  assert.deepEqual(errors,[])
 } else if (tableSelection) {
  const {checkTableSelection}=await import('./lib/check-table-selection.mjs')
  await checkTableSelection({page,root,file,button,screenshot,viewport})
  assert.deepEqual(errors,[])
 } else if (editingTargets) {
  const {checkEditingTargets}=await import('./lib/check-editing-targets.mjs')
  await page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('plugin:window|show'))
  await checkEditingTargets({page,root,file,tab,menu,editor,button,screenshot,viewport})
  assert.deepEqual(errors,[])
 } else if (delayedHighlight) {
  const {checkDelayedHighlight}=await import('./lib/check-delayed-highlight.mjs')
  await checkDelayedHighlight({page,root,file,editor,screenshot})
  assert.deepEqual(errors,[])
 } else if (delayedReads) {
  const {checkDelayedReads}=await import('./lib/check-delayed-reads.mjs')
  await checkDelayedReads({page,root,file,tab,editor,markdown,screenshot})
  assert.deepEqual(errors,[])
 } else if (delayedWrites) {
  const {checkDelayedWrites}=await import('./lib/check-delayed-writes.mjs')
  await checkDelayedWrites({page,root,file,tab,editor,markdown,screenshot})
  assert.deepEqual(errors,[])
 } else if (windowOnly) {
  const {checkWindowContinuity}=await import('./lib/check-window-continuity.mjs')
  const restart=async()=>{await stop();await start();await setup();return page}
  await checkWindowContinuity({page,root,file,tab,editor,markdown,screenshot,restart})
  assert.deepEqual(errors,[])
 } else if (process.argv.includes('--ime-navigation')) {
  const {checkImeNavigation}=await import('./lib/check-ime-navigation.mjs')
  await checkImeNavigation({page,file,editor,tab,markdown,root,screenshot})
  assert.deepEqual(errors,[])
 } else if (process.argv.includes('--ime-enter')) {
  const {checkImeEnter}=await import('./lib/check-ime-enter.mjs')
  await checkImeEnter({root,page,file,editor,button,screenshot})
  assert.deepEqual(errors,[])
 } else if (historyOnly) {
  const {checkHistoryQuickNote}=await import('./lib/check-history-quick-note.mjs')
  await checkHistoryQuickNote({page,root,file,tab,menu,editor,button,screenshot})
  assert.deepEqual(errors,[])
 } else if (splitOnly) {
  const {checkSourceSplit}=await import('./lib/check-markdown-source-split.mjs')
  await checkSourceSplit({page,root,file,tab,menu,editor,button,screenshot})
  assert.deepEqual(errors,[])
 } else {
 await openNote()
 await waitForText(content)
 await page.locator('#tab-links').click()
 await page.locator('.document-relations .count').filter({hasText:'2 处'}).first().click()
 assert.equal(await page.locator('.document-relations .location').count(),2)
 await screenshot('relations')
 await page.locator('#tab-files').click()
 await showMenu(editor().getByText('战士在林地出发。'),'复制段落链接')
 assert.match(await clip(),/#le1-/)
 assert.equal(await readFile(notes,'utf8'),content)
 console.log('OK 1.3.19–20 grouped backlinks, paragraph link, no source writes')
 await file('角色属性.xlsx').click()
 await cell().waitFor()
 await showMenu(cell(),'复制值及来源')
 assert.match(await clip(),/120.*战士.*D9.*#le1-/)
 await button('法师').click()
 await page.getByRole('button',{name:'法师',exact:true}).and(page.locator('.active')).waitFor()
 await openNote()
 await paste()
 console.log('Current note', (await markdown())?.slice(0,110))
 await editor().locator('a[href*="le1-"]').first().waitFor()
 await paste()
 assert.equal(await editor().locator('a[href*="le1-"]').count(),2)
 await editor().locator('a[href*="le1-"]').first().click()
 await cell().waitFor()
 await delay(700)
 console.log('D9',await cell().getAttribute('class'))
 assert.match(await cell().getAttribute('class'),/selected|active|focus/)
 assert.equal((await cell().innerText()).trim(),'120')
 await openNote()
 console.log('OK 1.3.21 workbook link, selected D9, draft return')
 xlsx(135)
 await showMenu(editor().locator('a[href*="le1-"]').nth(1),'核对来源…')
 await page.getByText('值已变化',{exact:true}).waitFor()
 await screenshot('review')
 await button('仅更新此处').click()
 await page.locator('.review').waitFor({state:'hidden'})
 const modified=await markdown()
 assert.match(modified,/120.*135/s)
 await editor().click()
 await page.keyboard.press('Control+z')
 await delay(500)
 assert.doesNotMatch(await markdown(),/135 ·/)
 assert.equal(await readFile(notes,'utf8'),content)
 console.log('OK 1.3.22 changed only second reference, undo, source unchanged')
 await menu(tab('角色属性'),'在右侧打开')
 await cell().waitFor()
 await button('交换').click()
 await cell().click()
 await page.mouse.move(4,4)
 await delay(300)
 await screenshot('split')
 const session=await page.context().newCDPSession(page)
 await session.send('Emulation.setDeviceMetricsOverride',{width:960,height:640,deviceScaleFactor:1,mobile:false})
 await delay(320)
 const layout=await page.evaluate(()=>['.split-pane header','.editor-main','.split-pane'].map(selector=>{
   const rect=document.querySelector(selector).getBoundingClientRect()
   return rect.width>200&&rect.left>=-1&&rect.right<=window.innerWidth+1
 }))
 assert.deepEqual(layout,[true,true,true])
 await screenshot('split-narrow')
 await session.send('Emulation.setDeviceMetricsOverride',{width:1420,height:870,deviceScaleFactor:1,mobile:false})
 await delay(300)
 await cell().click()
 await page.keyboard.press('Delete')
 await delay(450)
 assert.match(await cell().getAttribute('class'),/dirty/)
 await button('合并').click()
 await delay(300)
 assert.ok(await cell().isVisible())
 await cell().click()
 await page.keyboard.press('Control+z')
 await delay(420)
 assert.equal(await cell().innerText().then(s=>s.trim()),'135')
 console.log('OK workbook dirty split protected, workbook undo')
 await button('合并').click()
 await menu(tab('方案'),'在右侧打开')
 const mirror=page.getByLabel('同篇笔记对照编辑')
 await mirror.waitFor()
 await mirror.click()
 await page.keyboard.press('Control+Home')
 await page.keyboard.type('intro ')
 await delay(400)
 assert.match(await markdown(),/intro /)
 await page.keyboard.press('Control+z')
 await delay(480)
 assert.doesNotMatch(await markdown(),/intro /)
 await button('合并').click()
 console.log('OK 1.3.23 split, swap, merge, mirrored input')
 await file('记录.csv').click()
 const valueCell=page.locator('.data-cell').nth(1)
 await showMenu(valueCell,'复制值及来源')
 assert.match(await clip(),/120.*记录.csv/)
 await openNote()
 await paste()
 await editor().locator('a[href*="le1-"]').last().click()
 await page.locator('.data-cell.range-selected').waitFor()
 await openNote()
 console.log('OK CSV link return')
 await file('配置.json').click()
 await delay(1250)
 console.log('json screen',await page.locator('.tree-row,.path-item').count(),(await page.locator('.library-embedded-editor').innerText()).slice(0,120))
 let jsonItem=page.locator('.path-item:visible,.tree-row:visible').filter({hasText:'hp'}).last()
 if(!await jsonItem.count()){
   await page.getByText(/树形|树视图/).first().click()
 }
 await showMenu(jsonItem,'复制值及来源')
 assert.match(await clip(),/120.*配置.json/)
 await openNote()
 await paste()
 await editor().locator('a[href*="le1-"]').last().click()
 await page.locator('.library-embedded-editor').waitFor()
 await delay(900)
 const selected=await page.locator('.library-embedded-editor .cm-content:visible').first().evaluate(el=>{
   const state=el.cmView?.view?.state
   return state?state.sliceDoc(state.selection.main.from,state.selection.main.to):window.getSelection()?.toString()
 })
 assert.equal(selected,'120')
 console.log('OK JSON link selection',selected)
 await openNote()
 await file('参考.md').click({button:'right'})
 await page.getByText('更多操作',{exact:true}).last().hover()
 await page.getByText('打包项目…',{exact:true}).last().click()
 await page.locator('.bundle .files').waitFor()
 assert.equal(await page.locator('.bundle .files label').count(),2)
 await screenshot('bundle')
 assert.deepEqual(errors,[])
 console.log('OK 1.3.24 project selection, dependency preview')
 await page.keyboard.press('Escape')
 await openNote()
 assert.equal(await readFile(notes,'utf8'),content)
 const saved=await markdown()
 await editor().click()
 await page.keyboard.press('Control+s')
 const deadline=Date.now()+8000
 while(Date.now()<deadline && !(await readFile(notes,'utf8')).includes('#le1-'))await delay(200)
 assert.equal((await readFile(notes,'utf8')).replaceAll('\r\n','\n').trimEnd(),saved.trimEnd())
 await menu(tab('方案'),'在右侧打开')
 await mirror.waitFor()
 await button('交换').click()
 await delay(800)
 await stop()
 await start()
 await setup()
 await page.locator('.split-pane.reversed:visible textarea').waitFor()
 await waitForText(saved)
 assert.equal((await readFile(notes,'utf8')).replaceAll('\r\n','\n').trimEnd(),saved.trimEnd())
 assert.deepEqual(errors,[])
 console.log('OK restored split and explicitly saved citations after process restart')
 // Use a disposable destination without opening the operating system's folder picker.
 const exported=await page.evaluate(async ({notes,destination})=>{
   const invoke=window.__TAURI_INTERNALS__.invoke
   const source={libraryRoot:window.testStore.activeLibraryPath,paths:[notes]}
   const preview=await invoke('preview_project_bundle',source)
   const selected=preview.files.filter(item=>!item.blocked).map(item=>item.path)
   const output=await invoke('export_project_bundle',{...source,selected,destination,fingerprint:preview.fingerprint})
   return {selected,output}
 },{notes,destination:base})
 assert.deepEqual(exported.selected.sort(),['方案.md','角色属性.xlsx','记录.csv','配置.json'].sort())
 assert.deepEqual(await readFile(path.join(exported.output,'角色属性.xlsx')),await readFile(workbook))
 await assert.rejects(access(path.join(exported.output,'参考.md')),{code:'ENOENT'})
 await stop()
 const parent=await realpath(base)
 const disposable=await realpath(root)
 const relocated=path.join(parent,'原库离线')
 assert.equal(path.dirname(disposable),parent)
 assert.equal(path.dirname(relocated),parent)
 await rename(disposable,relocated)
 const secondConfig=path.join(base,'config-export')
 await mkdir(secondConfig)
 await start(exported.output,secondConfig)
 await setup()
 await openNote()
 await waitForText(saved)
 await editor().locator('a[href*="le1-"]').first().click()
 await page.locator('.workbook-cell.selected[data-row="8"][data-column="3"]').first().waitFor()
 assert.equal((await cell().innerText()).trim(),'135')
 assert.deepEqual(errors,[])
 console.log('OK exported independent project resolves D9 after original library moved')
 }
} catch(error){
 if(page&&!page.isClosed()){
  console.error('Diagnostics:',await page.evaluate(()=>({url:location.href,library:window.testStore?.activeLibraryPath,labels:document.body.innerText.slice(-220)})).catch(()=>null),errors)
  await page.screenshot({path:path.join(base,'failure.png'),scale:'css',timeout:4000}).catch(()=>{})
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
