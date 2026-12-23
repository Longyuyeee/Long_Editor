// Isolated Tauri debug instance with native filesystem access and a throwaway library.
import { spawn,execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, mkdir, writeFile, copyFile, access, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const {chromium}=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE||'playwright')
const executable=path.resolve('src-tauri/target/debug/tauri-app.exe')
const outDir=path.resolve(process.env.LONGEDIT_WEB_DIST||'.tmp/design-web')
await access(executable)
await access(path.join(outDir,'index.html'))
const base=await mkdtemp(path.join(tmpdir(),'longedit-design-'))
const root=path.join(base,'临时资料库'), config=path.join(base,'config')
await mkdir(root)
await mkdir(config)
await writeFile(path.join(root,'方案.md'),"# 北境探索 · 关卡设计\n\n从港口出发，沿旧驿道前往雪线。玩家可以在第一座灯塔前选择自己的路线。\n\n> 清晨的雾散开后，山谷里的钟声会把人引向渡口。\n\n## 第一章　抵达港口\n\n- [x] 确定主线与支线的交汇点\n- [ ] 整理 [角色属性](角色属性.xlsx) 与守卫配置\n- [ ] 记录可互动的地形和道具\n\n## 路线预览\n\n| 地点 | 探索目标 | 时间 |\n| --- | --- | --- |\n| 灯塔 | 点亮信标 | 06:30 |\n| 渡口 | 寻找船夫 | 08:00 |\n")
for(const dir of ['世界设定','美术参考','关卡脚本'])await mkdir(path.join(root,dir))
await writeFile(path.join(root,'配置.json'),'{"roles":[{"id":"knight","hp":120}]}')
await writeFile(path.join(root,'记录.csv'),'角色,血量\n战士,120\n')
await writeFile(path.join(root,'参考.md'),'# 参考\n\n[来源一](方案.md)\n\n[来源二](方案.md)\n')
const stress=process.env.LONGEDIT_TABS_STRESS==='1'
const pictures=Array.from({length:12},(_,i)=>'插图'+String(i+1).padStart(2,'0')+'.png')
if(stress)for(const name of pictures)await copyFile('public/icon.png', path.join(root,name))
const workbook=path.join(root,'角色属性.xlsx')
const xlsx=value=>execFileSync('python',['-c','from openpyxl import Workbook;import sys;w=Workbook();s=w.active;s.title="战士";s["A9"]="战士";s["D9"]=int(sys.argv[2]);w.create_sheet("法师");w.save(sys.argv[1])',workbook,String(value)])
xlsx(120)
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
  window.testStore.libraries.find(item=>item.path===window.testStore.activeLibraryPath).name='北境计划'
  if(!location.hash.startsWith('#/library'))location.hash='#/library'
 })
 await page.locator('.library-picker').waitFor({state:'visible'})
}

const output=path.resolve(process.env.LONGEDIT_DESIGN_OUTPUT||'.tmp/design-shots')
await mkdir(output,{recursive:true})
const presets=[
  ['island','blue','soft','#fbfdff'],
  ['folio','cream','airy','#fffdf7'],
  ['studio','dark','sharp','#191d23'],
]
const sizes=[[1440,900],[920,640]]
const file=name=>page.locator('.library-file-tree').getByText(name,{exact:true}).first()
const choose=async([layout,theme,style,bg],position='auto',labels='auto')=>{
 await page.evaluate(({layout,theme,style,bg,position,labels})=>{
   const s=window.testStore
   s.$patch({theme,visualStyle:style,editorBgColor:bg,motionSpeed:'swift',
    displayPreferences:{...s.displayPreferences,workspaceLayout:layout,navigationPosition:position,tabPosition:'auto',actionLabels:labels}})
 },{layout,theme,style,bg,position,labels})
 await delay(210)
}
const views=[]
let cdp
let viewport=sizes[0]
async function size(dim){
 viewport=dim
 await cdp.send('Emulation.setDeviceMetricsOverride',{width:dim[0],height:dim[1],deviceScaleFactor:1,mobile:false})
 await delay(200)
}
async function shot(name){
 await page.mouse.move(2,2)
 await delay(220)
 const capture=async (suffix,scale)=>{
   const {data}=await cdp.send('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:viewport[0],height:viewport[1],scale},captureBeyondViewport:false})
   await writeFile(path.join(output,name+suffix+'.png'),Buffer.from(data,'base64'))
 }
 await capture('',1)
 await capture('-small',.52)
}
async function probe(id){
 const info=await page.evaluate(id=>{
   const $=s=>document.querySelector(s)
   const rect=node=>node?.getBoundingClientRect()
   const active=$('.app-navigation a.active')
   const r=rect(active)
   const navLinks=[...document.querySelectorAll('.app-navigation a')]
   const overlay=$('.command-palette-overlay,.n-modal.n-card')
   const controls=overlay?[...overlay.querySelectorAll('.palette-close,.n-card-header .n-base-close,button:not(:disabled)')].filter(btn=>rect(btn).width):navLinks
   const hitTest=el=>{
      const box=rect(el)
      return box.width>0&&box.height>0&&el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
   }
   const reachable=overlay?controls.some(hitTest):navLinks.every(hitTest)
   const bad=[]
   for(const el of document.querySelectorAll('.command-palette-container,.n-modal.n-card,.palette-modes,.find-fields,.n-card-header,.analysis-pane .metric-grid,.file-pair,.attachment-layout,.design-choices')){
     const b=rect(el)
     if(!b.width)continue
     if(b.x< -2||b.right>innerWidth+2||el.scrollWidth>el.clientWidth+3)bad.push('clipped '+el.className)
   }
   if(id.startsWith('workbook-')){
     const sheet=$('.workbook-view .sheet-tabs button.active')
     const b=rect(sheet)
     if(!b?.height||!sheet.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))bad.push('sheet inaccessible')
   }
   if(id.startsWith('settings-')&&!$('.design-picker')?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))bad.push('invisible layout settings')
   if(id.startsWith('settings-')&&getComputedStyle($('.settings-navigation')).position==='sticky'
     &&rect($('.settings-navigation')).bottom>rect($('.settings-category-heading')).top+1)bad.push('overlapping settings header')
   if(id.startsWith('category-')&&!$('.settings-layout .animate-item')?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))bad.push('invisible settings')
   if(id.startsWith('tempmode-')&&!$('.temp-mode .vditor-wysiwyg h1')?.textContent.includes('北境探索'))bad.push('external editor empty')
   if(id.startsWith('find-')){
     const box=rect($('.find-context pre')), match=rect($('.find-context mark'))
     if(!match||match.top<box.top-1||match.bottom>box.bottom+1)bad.push('current match outside preview')
   }
   if(id.startsWith('relationdialog-')&&!$('.file-relation-dialog .workspace-help')?.checkVisibility({checkOpacity:true}))bad.push('missing help')
   if(id==='tempmode-folio-1440'&&rect($('.temp-mode .vditor-wysiwyg .vditor-reset'))?.width>1300)bad.push('paper too wide')
   for(const el of document.querySelectorAll('.design-picker,.customize,.design-choices,.design-picker .segments')){
     if(el.scrollWidth>el.clientWidth+2)bad.push('overflow '+el.className)
   }
   if(id.startsWith('library-')){
     const toolbar=$('.library-shell-toolbar'), tab=$('.workspace-tab.active')
     const mode=toolbar?.dataset.tabs
     if(mode!=='top'||!tab?.closest('.titlebar-tabs'))bad.push('tab placement '+mode)
     if(rect($('.shell-command-action')).y>rect($('.shell-navigation-action')).y+5)bad.push('command wrapped')
     if(rect($('.app-navigation')).right>rect($('.workspace-tabs')).left||rect($('.workspace-tabs')).right>rect($('.window-controls')).left)bad.push('titlebar overlap')
     const panel=getComputedStyle($('.app-navigation')).backgroundColor
     if(panel==='rgba(0, 0, 0, 0)'||panel===getComputedStyle($('.main-titlebar')).backgroundColor)bad.push('indistinguishable navigation and tab backgrounds')
     if(getComputedStyle(active).backgroundColor===getComputedStyle(tab).backgroundColor||getComputedStyle(tab,'::after').top!=='0px')bad.push('missing document selection cue')
     if(![...document.querySelectorAll('.window-controls .win-btn')].every(hitTest))bad.push('window controls inaccessible')
     const box=rect(tab)
     if(!box?.height||!tab.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)))bad.push('active tab not clickable')
   }
   for(const el of document.querySelectorAll('.app-route-content,.route-wrapper,.document-toolbar,.workspace-management-header,.workspace-document-header,.design-choices,.workspace-grid,.sidebar-tabs-header,.library-shell-toolbar,.document-status')){
     const box=rect(el)
     if(box.width&&(box.x< -2||box.right>window.innerWidth+2))bad.push(el.className)
   }
   const viewport=rect($('.app-route-content'))
   return {layout:document.body.dataset.workspaceLayout,position:document.body.dataset.navigationPosition,reachable,
    nav:navLinks.length,x:Math.round(r?.x??0),y:Math.round(r?.y??0),bad, width:Math.round(viewport.width), height:Math.round(viewport.height),
    overflow:document.body.scrollWidth-innerWidth}
 },id)
 views.push({id,...info})
 if(!info.reachable||info.bad.length||info.overflow>1)console.log('CHECK',id,info)
}
async function route(name,query={}){
 await page.evaluate(async ({name,query})=>{
   const router=document.querySelector('#app').__vue_app__.config.globalProperties.$router
   await router.push({name,query})
 },{name,query})
 await delay(360)
}
async function matrix(id,full=true){
 for(const dim of sizes){
  await size(dim)
  for(const preset of presets){
    if(id==='settings'){
      const theme={island:'forest-green',folio:'cream-airy',studio:'dark-neon'}[preset[0]]
      await page.locator('[data-theme-preset="'+theme+'"]').click()
      await page.locator('[data-layout-option="'+preset[0]+'"]').click()
      await page.evaluate(()=>document.querySelectorAll('.settings-panel,.settings-content').forEach(el=>el.scrollTo({top:0,behavior:'instant'})))
      await delay(730)
      await page.locator('.n-message').first().waitFor({state:'hidden',timeout:5500})
      assert.equal(await page.evaluate(()=>document.body.dataset.workspaceLayout),preset[0])
    } else await choose(preset)
    const key=id+'-'+preset[0]+'-'+dim[0]
    await probe(key)
    if(full)await shot(key)
  }
 }
 console.log('OK',id)
}
async function inspectDetails(){
 const palette=page.locator('.command-palette-overlay')
 const input=palette.getByLabel('搜索资料或命令')
 const panel=page.locator('.n-modal.n-card:visible').last()
 const closePanel=async()=>{
   await page.keyboard.press('Escape')
   await panel.waitFor({state:'hidden',timeout:4000})
 }
 const openCommands=async()=>{
   await page.locator('.shell-command-action').click()
   await input.waitFor()
   await palette.getByRole('button',{name:'操作',exact:true}).click()
   await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='搜索资料或命令')
 }
 await openCommands()
 await input.press('ArrowDown')
 assert.equal(await palette.locator('.result-item').nth(1).getAttribute('aria-selected'),'true')
 await matrix('commands')
 await palette.locator('.palette-close').click()
 await palette.waitFor({state:'hidden'})
 await openCommands()
 await input.fill('管理附件')
 await palette.locator('.result-item').filter({hasText:'管理附件'}).first().click()
 await page.locator('.attachment-manager').waitFor()
 await matrix('attachments')
 await closePanel()
 await page.locator('#vditor-lib .vditor-wysiwyg:visible h1').first().click()
 await page.keyboard.press('Control+h')
 await page.locator('.document-find-dialog').waitFor()
 await page.getByLabel('查找内容',{exact:true}).fill('灯塔')
 await page.locator('.find-context mark').first().waitFor()
 await matrix('find')
 await page.locator('.find-navigation').getByRole('button',{name:'下一处',exact:true}).click()
 await page.locator('.find-navigation [role=status]').filter({hasText:'2 / 2'}).waitFor({timeout:3500})
 const preview=page.locator('.find-context pre')
 const visibleHit=()=>preview.evaluate(el=>{
   const box=el.getBoundingClientRect(),hit=el.querySelector('mark').getBoundingClientRect()
   return hit.top>=box.top-1&&hit.bottom<=box.bottom+1
 })
 assert.equal(await visibleHit(),true)
 await page.getByLabel('查找内容',{exact:true}).fill('抵达港口')
 await page.locator('.find-context mark').filter({hasText:'抵达港口'}).waitFor({timeout:3500})
 assert.equal(await visibleHit(),true)
 assert.ok(await preview.evaluate(el=>el.scrollTop>0))
 await closePanel()
 await page.locator('[data-testid=library-add-relation]').click()
 await page.locator('.file-relation-dialog').waitFor()
 await matrix('relationdialog')
 assert.equal(await page.locator('.file-relation-dialog .dialog-actions').evaluate(el=>{
   const rect=el.getBoundingClientRect()
   return rect.bottom<=el.closest('form').getBoundingClientRect().bottom+1
 }),true)
 await closePanel()
 for(const id of ['quick','collections','tags','outline','links','history','files']){
   await page.locator('#tab-'+id).click()
   await page.locator('#panel-'+id).waitFor()
   if(id==='links'||id==='files')continue
   await matrix('sidebar-'+id)
 }
 await page.locator('#vditor-lib .vditor-wysiwyg:visible h1').filter({hasText:'北境探索'}).waitFor()
}

async function checkControlMotion(){
 await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]})
 const changeTab=async(speed,ordinal)=>page.evaluate(async({speed,ordinal})=>{
   window.testStore.motionSpeed=speed
   await Promise.resolve()
   const group=document.querySelector('.task-status')
   group.querySelectorAll('button')[ordinal].click()
   await Promise.resolve()
   const active=group.querySelector('button.active')
   const marker=getComputedStyle(active,'::after')
   const motions=group.getAnimations({subtree:true}).filter(a=>a.effect.pseudoElement==='::after'&&a.effect.getTiming().duration>1)
   return {speed,selected:active.getAttribute('aria-pressed'),marker:marker.content,width:marker.width,
     duration:motions[0]?.effect.getTiming().duration,support:'pseudoElement' in KeyframeEffect.prototype,animated:motions.length>0}
 },{speed,ordinal})
 const regular=await changeTab('expressive',1)
 console.log('Motion',regular)
 assert.equal(regular.selected,'true')
 assert.notEqual(regular.marker,'none')
 if(regular.support){
   assert.equal(regular.duration,210)
   await delay(65)
   const next=await changeTab('swift',2)
   assert.equal(next.duration,140)
   await delay(65)
   assert.equal((await changeTab('calm',0)).duration,240)
 }
 assert.equal((await changeTab('reduced',2)).animated,false)
 await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
 assert.equal((await changeTab('swift',0)).animated,false)
 await cdp.send('Emulation.setEmulatedMedia',{features:[]})
}
async function checkDocumentWidths(external=false){
 const host=external?'#vditor':'#vditor-lib'
 const picker=page.getByRole('button',{name:'调整正文宽度',exact:true})
 const preview=external?page.locator(host+' .vditor-toolbar [data-type=preview]'):page.getByTestId('library-document-preview')
 const editing=page.locator(host+' .vditor-wysiwyg > .vditor-reset')
 const reading=page.locator(host+' .vditor-preview > .vditor-reset')
 const pick=async(label,element,expected)=>{
   await picker.click()
   await page.locator('.n-dropdown-menu').getByText(label,{exact:true}).click()
   const {width,available}=await element.evaluate(el=>({width:el.offsetWidth,available:el.parentElement.clientWidth}))
   assert.ok(Math.abs(width-Math.min(expected,available))<=1,JSON.stringify({host,label,width,available,expected}))
 }
 await size(sizes[0])
 await choose(presets[1])
 await pick('窄栏 600px',editing,600)
 await preview.click()
 await reading.locator('h1').first().waitFor()
 assert.equal(await reading.evaluate(el=>el.offsetWidth),600)
 await pick('中栏 800px',reading,800)
 await page.locator(host+' .vditor-preview__action [data-type=mobile]').click()
 assert.equal(await reading.evaluate(el=>el.offsetWidth),360)
 await pick('中栏 800px',reading,800)
 await page.locator(host+' .vditor-preview__action [data-type=tablet]').click()
 assert.equal(await reading.evaluate(el=>el.offsetWidth),780)
 await pick('宽栏 全宽',reading,Infinity)
 await preview.click()
 await editing.waitFor()
 assert.ok(await editing.evaluate(el=>el.offsetWidth>800))
 await size(sizes[1])
 for(const preset of presets){
   await choose(preset)
   await pick('中栏 800px',editing,800)
   await preview.click()
   await reading.waitFor()
   await pick('窄栏 600px',reading,600)
   await preview.click()
   await editing.waitFor()
 }
 await size(sizes[0])
 await pick('中栏 800px',editing,800)
 console.log('OK document width',host)
}
async function checkCompactActions(external=false){
 const host=external?'.external-focus-actions':'.document-status'
 const bar=page.locator(host)
 const button=name=>page.getByRole('button',{name,exact:true})
 await size([480,640])
 if(!external){
   for(const [name,item] of [['切换编辑模式','源码编辑'],['导出文档','导出 PDF']]){
     const action=button(name)
     assert.ok(await action.locator('.n-button__icon').isVisible(),name)
     await action.click()
     await page.locator('.n-dropdown-menu').getByText(item,{exact:true}).waitFor()
     await page.keyboard.press('Escape')
     await page.locator('.n-dropdown-menu').waitFor({state:'hidden'})
   }
 }
 await page.evaluate(()=>window.testStore.toggleZen())
 await bar.getByRole('button',{name:'保存',exact:true}).click({trial:true})
 await bar.getByRole('button',{name:'调整正文宽度'}).click()
 await page.locator('.n-dropdown-menu').getByText('中栏 800px',{exact:true}).click()
 if(!external){
   await bar.getByText('预览',{exact:true}).click()
   await page.locator('#vditor-lib .vditor-preview:visible h1').first().waitFor()
   await bar.getByText('返回编辑',{exact:true}).click()
 }
 await button('退出专注').click()
 await size(sizes[1])
 if(!external){
   await page.getByTestId('library-focus-toggle').click()
   await button('查看历史与差异').click()
   await page.locator('#panel-history').waitFor()
   await page.locator('#tab-files').click()
 }
 await size(sizes[0])
 console.log('OK compact and focus controls',host)
}
async function inspectExternal(){
 const main=page,mainSession=cdp
 const filename=path.join(base,'外部笔记.md')
 await copyFile(path.join(root,'方案.md'),filename)
 const context=main.context()
 await context.addInitScript(()=>{
   if(location.hash.includes('external=1'))void window.__TAURI_INTERNALS__?.invoke('plugin:window|hide').catch(()=>{})
 })
 await main.evaluate(path=>window.__TAURI_INTERNALS__.invoke('open_external_file_window',{path}),filename)
 try{
   let external
   for(let i=0;i<80&&!external;i++){
     external=browser.contexts().flatMap(c=>c.pages()).find(p=>p!==main&&p.url().includes('external=1'))
     if(!external)await delay(125)
   }
   assert.ok(external,'External Markdown window was not created')
   page=external
   page.on('pageerror',e=>errors.push(e.message))
   await page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('plugin:window|hide'))
   cdp=await page.context().newCDPSession(page)
   await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true})
   await page.locator('.temp-mode .vditor-wysiwyg h1').filter({hasText:'北境探索'}).first().waitFor({timeout:12000})
   await page.evaluate(()=>{window.testStore=document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')})
   await matrix('tempmode')
   await checkDocumentWidths(true)
   await checkCompactActions(true)
   assert.match(await page.locator('.temp-mode .vditor-wysiwyg').textContent(),/第一章/)
 }finally{
   page=main
   cdp=mainSession
 }
}
async function inspectOtherViews(){
 const samples=path.join(root,'美术参考')
 const fixtures={
   '背景.png':'public/icon.png',
   '读本.docx':'fixtures/docx/producers/libreoffice-writer.docx',
   '演示.pptx':'fixtures/pptx/producers/libreoffice-impress.pptx',
   '档案.odt':'fixtures/odt/producers/libreoffice-writer.odt',
   '演示.odp':'src-tauri/tests/fixtures/odf-content/longedit-e1c-presentation.odp',
   '文档.doc':'src-tauri/tests/fixtures/legacy-doc/longedit-e2b-word-document.doc',
   '报告.wps':'src-tauri/tests/fixtures/wps-native/longedit-e3-document.wps',
   '路线.canvas':'src-tauri/tests/fixtures/canvas/valid.canvas',
   '草图.drawio':'src-tauri/tests/fixtures/formats/drawio-uncompressed.drawio',
   '人物.opml':'src-tauri/tests/fixtures/formats/mindmap.opml',
   '手册.pdf':'scripts/fixtures/v126-search/Paper.pdf',
 }
 for(const [name,source] of Object.entries(fixtures))await copyFile(source,path.join(samples,name))
 for(const [name,content] of Object.entries({
   '线索.txt':'沿着河岸前进，直到看见第一座灯塔。',
   '生成.log':'2026-12-01 10:24:00 INFO Building map\n2026-12-01 10:24:01 WARN Missing texture',
   '地点.yaml':'name: 灯塔\nlevel: 1\n','地点.toml':'[level]\nname = "灯塔"\n',
   '地图.xml':'<map><level id="1">灯塔</level></map>',
   '流程.mmd':'flowchart LR\n  A[港口] --> B[灯塔]\n  B --> C[渡口]\n',
 }))await writeFile(path.join(samples,name),content)
 for(const [name,selector,filename] of [
   ['Inbox','.inbox-view'],['ReleaseCapabilities','.release-capabilities'],
   ['TextEditor','.text-workspace','线索.txt'],
   ['JsonEditor','.json-workspace','../配置.json'],['YamlEditor','.yaml-workspace','地点.yaml'],
   ['TomlEditor','.toml-workspace','地点.toml'],['XmlEditor','.xml-workspace','地图.xml'],
   ['LogViewer','.log-workspace','生成.log'],['Table','.table-view','../记录.csv'],
   ['Canvas','.canvas-page','路线.canvas'],['DrawioEditor','.drawio-workspace','草图.drawio'],
   ['Diagram','.diagram-studio','流程.mmd'],['MindMap','.mindmap-page','人物.opml'],
   ['DocxEditor','.docx-workspace','读本.docx'],['OdtReader','.odt-workspace','档案.odt'],
   ['OdfReader','.odf-workspace','演示.odp'],['PptxReader','.pptx-workspace','演示.pptx'],
   ['ExternalOffice','.external-office','报告.wps'],['LegacyOffice','.legacy-office','文档.doc'],
   ['Pdf','.pdf-view','手册.pdf'],['MediaViewer','.media-workspace','背景.png'],
 ]){
   await route(name,filename?{path:path.join(samples,filename)}:{})
   const surface=page.locator(selector).first()
   await surface.waitFor({state:'visible',timeout:7000})
   const id=name.toLowerCase()
   for (const dim of sizes){
     await size(dim)
     for (const preset of presets){
       await choose(preset)
       const key=id+'-'+preset[0]+'-'+dim[0]
       await probe(key)
       if(!await surface.evaluate(el=>el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&el.clientHeight>120&&el.clientWidth>200))views.at(-1).bad.push('hidden surface')
       if((dim===sizes[1]&&preset===presets[2])||process.env.LONGEDIT_CAPTURE_ALL==='1')await shot(key)
     }
   }
   console.log('OK',id)
 }
}
// Keep the native file system, WebView and router. Delay just one startup promise
// to make leaving during initialization reproducible on fast machines.
async function checkLibraryLifetime(){
 await route('Settings')
 await page.evaluate(()=>{
   const s=window.testStore
   const load=s.loadConfig
   s.loadConfig=async()=>{
     s.loadConfig=load
     await new Promise(resolve=>{window.finishLateLoad=resolve})
   }
 })
 await route('LibraryMode')
 await page.waitForFunction(()=>typeof window.finishLateLoad==='function')
 await route('Settings')
 await page.evaluate(()=>{
   const start=window.setInterval
   window.lateTimers=0
   window.setInterval=(fn,ms,...args)=>{
     if(ms===window.testStore.autoSaveInterval*60000)window.lateTimers++
     return start(fn,ms,...args)
   }
   window.restoreTimer=()=>{window.setInterval=start}
   window.finishLateLoad()
 })
 await delay(1400)
 const late=await page.evaluate(()=>{window.restoreTimer();return {timers:window.lateTimers,page:document.querySelector('.settings-layout')!==null}})
 console.log('Left library during startup',late)
 assert.deepEqual(late,{timers:0,page:true})
 await route('LibraryMode')
}
async function checkCrowdedTabs(){
 await size([1280,672])
 const geometry=()=>page.evaluate(()=>['.titlebar-tabs','.files-pane','.editor-main'].map(selector=>{
   const box=document.querySelector(selector).getBoundingClientRect()
   return [box.top,box.height]
 }))
 await file(pictures[0]).click()
 await page.locator('.media-stage img').waitFor()
 // The last tab leaves no visible strip, but the library still owns Ctrl+Shift+T.
 await page.locator('.workspace-tab.active .close-tab').click()
 await page.locator('.workspace-tabs').waitFor({state:'detached'})
 await page.keyboard.press('Control+Shift+t')
 await page.locator('.media-stage img[alt="'+pictures[0]+'"]').waitFor()
 assert.equal(await page.evaluate(()=>window.testStore.closedTabs.length),0)
 const before=await geometry()
 for(const name of pictures.slice(1)){
   await file(name).click()
   await page.locator('.media-stage img[alt="'+name+'"]').waitFor()
 }
 await delay(450)
 assert.deepEqual(await geometry(),before)
 const strip=page.locator('.titlebar-tabs .workspace-tabs-scroll')
 assert.equal(await strip.locator('.workspace-tab').count(),pictures.length)
 for(const [width,height] of [[1280,672],[920,640],[600,560],[440,560]]){
   await size([width,height])
   for(const preset of [...presets,['classic','blue','soft','#fbfdff']]){
     await choose(preset)
     await page.waitForFunction(()=>{
       const tab=document.querySelector('.workspace-tab.active')
       const r=tab.getBoundingClientRect()
       const bar=document.querySelector('.workspace-tabs-scroll').getBoundingClientRect()
       return r.left>=bar.left-1&&r.right<=bar.right+1&&tab.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
     })
     assert.equal(await strip.evaluate(el=>el.scrollWidth>el.clientWidth&&el.scrollHeight<=el.clientHeight+1),true)
     assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth&&
       [...document.querySelectorAll('.app-navigation a,.window-controls .win-btn')].every(el=>{
         const r=el.getBoundingClientRect()
         return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
       })),true)
     if(preset[0]==='studio')await shot('crowded-'+width)
   }
 }
 await size([1280,672])
 await strip.hover()
 await page.mouse.wheel(0,-3600)
 await page.waitForFunction(()=>document.querySelector('.workspace-tabs-scroll').scrollLeft<3)
 await strip.locator('.workspace-tab').nth(1).click({button:'middle'})
 await page.waitForFunction(count=>window.testStore.tabs.length===count,pictures.length-1)
 await delay(420)
 assert.ok(await strip.evaluate(el=>el.scrollLeft<3),'closing a background tab moved the strip')
 await page.locator('.media-stage img[alt="'+pictures.at(-1)+'"]').waitFor()
 await page.keyboard.press('Control+Shift+t')
 await page.locator('.media-stage img[alt="'+pictures[1]+'"]').waitFor()
 assert.equal(await strip.locator('.workspace-tab').count(),pictures.length)
 await page.locator('.workspace-tab.active').press('ArrowLeft')
 await page.locator('.media-stage img[alt="'+pictures.at(-1)+'"]').waitFor()
 await strip.hover()
 await page.mouse.wheel(0,-3600)
 await page.waitForFunction(()=>document.querySelector('.workspace-tabs-scroll').scrollLeft<3)
 await strip.locator('.workspace-tab').first().click()
 await page.locator('.media-stage img[alt="'+pictures[0]+'"]').waitFor()
 await page.locator('.workspace-tab.active').press('ArrowLeft')
 await page.locator('.media-stage img[alt="'+pictures[1]+'"]').waitFor()
 const stage=page.locator('.media-stage')
 await stage.hover()
 await page.mouse.wheel(0,-1100)
 await page.waitForFunction(()=>{
   const el=document.querySelector('.media-stage')
   return el.scrollWidth>el.clientWidth
 })
 await page.mouse.down()
 await page.locator('.media-stage.panning').waitFor()
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await page.locator('.media-stage.panning').waitFor({state:'detached'})
 await page.mouse.up()
 await page.evaluate(()=>window.testStore.isZen=true)
 await page.locator('.titlebar-tabs').waitFor({state:'detached'})
 await page.evaluate(()=>window.testStore.isZen=false)
 await strip.locator('.workspace-tab.active').waitFor()
 assert.equal(await strip.locator('.workspace-tab').count(),pictures.length)
 await strip.locator('.workspace-tab.active').click({button:'right',position:{x:35,y:4}})
 const pin=page.getByText('固定标签',{exact:true})
 await pin.waitFor()
 await shot('tab-menu')
 await pin.click()
 await strip.locator('.workspace-tab.active.pinned').waitFor()
 await page.waitForFunction(()=>document.querySelector('.workspace-tabs-scroll').scrollLeft<3)
 const pinned=strip.locator('.workspace-tab.pinned')
 const other=strip.locator('.workspace-tab:not(.pinned)').first()
 await other.dispatchEvent('dragstart')
 await pinned.dispatchEvent('dragover')
 assert.equal(await strip.locator('.drop-target').count(),0)
 await strip.locator('.workspace-tab:not(.pinned)').nth(1).dispatchEvent('dragover')
 assert.equal(await strip.locator('.drop-target').count(),1)
 await other.dispatchEvent('dragend')
 assert.equal(await strip.locator('.drop-target').count(),0)
 await page.locator('.app-navigation [aria-label="设置"]').click()
 await page.locator('.settings-layout').waitFor()
 await page.locator('.app-navigation [aria-label="资料库"]').click()
 await page.locator('.media-stage img').waitFor()
 const status=await page.evaluate(async()=>{
   const libraryRoot=window.testStore.libraryPath
   const invoke=window.__TAURI_INTERNALS__.invoke
   const responses=[]
   for(let i=0;i<8;i++){
     const [index]=await Promise.all([
       invoke('get_knowledge_index_status',{libraryRoot}),
       invoke('plugin:window|is_maximized',{label:'main'}),
     ])
     responses.push(index.state)
   }
   return responses
 })
 assert.ok(status.every(value=>['ready','building','stale'].includes(value)),JSON.stringify(status))
 console.log('Concurrent index and window queries',status)
 assert.deepEqual(errors,[])
 console.log('OK 12 images, 16 layout/width combinations, wheel, keyboard, interrupted pan, focus mode, leave and return')
}
async function checkDesign(){
 if(process.env.LONGEDIT_DESIGN_ALL==='1')await inspectExternal()
 await size(sizes[0])
 await file('角色属性.xlsx').click()
 await page.locator('.workbook-cell').first().waitFor()
 await file('参考.md').click()
 await page.locator('#vditor-lib .vditor-wysiwyg:visible').waitFor()
 await file('方案.md').click()
 await page.locator('#vditor-lib .vditor-wysiwyg:visible h1').filter({hasText:'北境探索'}).waitFor()
 await matrix('library')
 await page.locator('.shell-navigation-action').click()
 await page.locator('.titlebar-tabs .workspace-tab.active').waitFor()
 await page.locator('.shell-navigation-action').click()
 await page.locator('.sidebar .library-shell-toolbar[data-tabs=top]').waitFor()
 await page.locator('.titlebar-tabs .workspace-tab.active').press('ArrowLeft')
 await page.locator('.workspace-tab.active').filter({hasText:'参考'}).waitFor()
 await page.locator('.workspace-tab.active').press('ArrowRight')
 await page.locator('.workspace-tab.active').filter({hasText:'方案'}).waitFor()
 await page.evaluate(()=>window.testStore.displayPreferences.tabPosition='side')
 await page.locator('.sidebar .library-shell-toolbar[data-tabs=side] .workspace-tab.active').waitFor()
 await page.locator('.workspace-tab.active').press('ArrowUp')
 await page.locator('.workspace-tab.active').filter({hasText:'参考'}).waitFor()
 await page.locator('.workspace-tab.active').press('ArrowDown')
 await page.locator('#vditor-lib .vditor-wysiwyg:visible h1').filter({hasText:'北境探索'}).waitFor()
 await size(sizes[0])
 for(const [layout] of presets){
   await choose([layout,'blue','soft','#fbfdff'])
   await shot('same-'+layout)
 }
 const doc=page.locator('#vditor-lib .vditor-wysiwyg:visible h1').first()
 await doc.click()
 await page.keyboard.press('End')
 await page.keyboard.insertText('临时输入')
 await page.evaluate(()=>window.testEditor=document.querySelector('#vditor-lib .vditor-wysiwyg'))
 await checkDocumentWidths()
 await checkCompactActions()
 assert.match(await page.locator('.document-save-state').innerText(),/未保存/)
 for(const preset of [['classic','blue','soft','#fbfdff'],...presets]){
   await choose(preset)
   assert.equal(await page.evaluate(()=>window.testEditor===document.querySelector('#vditor-lib .vditor-wysiwyg')),true)
   assert.match(await doc.textContent(),/临时输入/)
 }
 await doc.click()
 await page.keyboard.press('Control+z')
 await page.waitForFunction(()=>!document.querySelector('#vditor-lib .vditor-wysiwyg h1')?.textContent.includes('临时输入'))
 if(process.env.LONGEDIT_DESIGN_DETAILS==='1')await inspectDetails()
 if(process.env.LONGEDIT_DESIGN_SUBVIEWS==='1'){
   const {inspectWorkspaceSubviews}=await import('./workspace-subviews-native.mjs')
   await inspectWorkspaceSubviews({page,route,file,matrix,size,sizes,choose,presets})
 }
 await route('Settings',{category:'appearance'})
 await page.locator('.design-picker').waitFor()
 await page.evaluate(()=>window.testStore.toggleZen())
 await page.locator('.workspace-focus-exit button').click()
 await page.locator('.app-navigation').waitFor()
 await matrix('settings')
 await page.locator('[data-layout-option=folio]').click()
 await page.waitForSelector('body[data-workspace-layout=folio][data-navigation-position=top]')
 await page.getByRole('group',{name:'主导航',exact:true}).getByText('左侧',{exact:true}).click()
 await page.waitForSelector('body[data-workspace-layout=folio][data-navigation-position=side]')
 await page.getByRole('group',{name:'文档操作',exact:true}).getByText('图文',{exact:true}).click()
 await page.waitForSelector('body[data-action-labels=text]')
 await page.getByRole('group',{name:'资料库标签',exact:true}).getByText('底部',{exact:true}).click()
 await delay(750)
 assert.equal(await page.evaluate(()=>window.testStore.displayPreferences.tabPosition),'bottom')
 await page.getByText('跟随主题',{exact:true}).first().click()
 await delay(750)
 assert.equal(await page.evaluate(()=>window.testStore.displayPreferences.workspaceLayout),'auto')
 await page.locator('.motion-option').last().click()
 await page.locator('[data-theme-preset=forest-green]').click()
 await delay(750)
 assert.equal(await page.evaluate(()=>window.testStore.motionSpeed),'reduced')
 await page.evaluate(()=>window.testStore.applyThemePreset('professional-dark'))
 assert.equal(await page.evaluate(()=>window.testStore.motionSpeed),'reduced')
 await page.locator('.n-message').first().waitFor({state:'hidden',timeout:5500})
 if(process.env.LONGEDIT_DESIGN_ALL==='1'){
   const categories=page.locator('.settings-navigation button')
   for(let index=0;index<await categories.count();index++){
     if(await categories.nth(index).textContent().then(t=>t.trim()==='外观'))continue
     await categories.nth(index).click()
     await delay(250)
     await matrix('category-'+index,false)
   }
 }
 await route('WorkspaceHome')
 await page.locator('.workspace-home').waitFor()
 await matrix('home')
 if(process.env.LONGEDIT_DESIGN_DETAILS==='1')await checkControlMotion()
 await route('Graph')
 await page.locator('.graph-container').waitFor()
 await matrix('graph')
 await route('LibraryMode')
 await page.locator('.sidebar').first().waitFor()
 await file('角色属性.xlsx').click()
 await page.locator('.workbook-cell').first().waitFor()
 await matrix('workbook')
 await choose(presets[0])
 await file('方案.md').click()
 await page.locator('#vditor-lib .vditor-wysiwyg:visible h1').first().waitFor()
 await page.locator('#tab-links').click()
 await page.locator('.document-relations').waitFor()
 await matrix('links',process.env.LONGEDIT_DESIGN_DETAILS==='1')
 await page.locator('#tab-files').click()
 await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
 await page.locator('#tab-links').click()
 assert.equal(await page.evaluate(()=>document.querySelector('#tab-links').getAnimations({subtree:true}).filter(a=>a.effect.getComputedTiming().duration>1).length),0)
 await cdp.send('Emulation.setEmulatedMedia',{features:[]})
 if(process.env.LONGEDIT_DESIGN_ALL==='1')await inspectOtherViews()
 await route('QuickNote')
 await page.locator('.quick-note-window').waitFor()
 await matrix('quick')
 assert.deepEqual(errors,[])
 assert.deepEqual(views.filter(v=>!v.reachable||v.bad.length||v.overflow>1),[])
 if(['LONGEDIT_DESIGN_ALL','LONGEDIT_DESIGN_DETAILS','LONGEDIT_CAPTURE_ALL'].every(key=>process.env[key]==='1')){
   const {createDesignGallery}=await import('./workspace-design-gallery.mjs')
   await createDesignGallery(output)
 }
 console.log('Passed',views.length,'full window checks')
}
try{
 await start()
 cdp=await page.context().newCDPSession(page)
 if(stress){
   await checkLibraryLifetime()
   await checkCrowdedTabs()
 }else await checkDesign()
} catch(error){
 if(page&&!page.isClosed()) { await shot('failure').catch(()=>{});console.error('page errors',errors,await page.evaluate(()=>document.body.innerText.slice(-300)).catch(()=>'')) }
 throw error
} finally{
 await writeFile(path.join(output,'results.json'),JSON.stringify(views,null,2))
 await stop()
 await new Promise(done=>server.httpServer.close(done))
 const profile=path.join(base,'webview')
 const resolved=await realpath(profile).catch(()=>null)
 if(resolved&&resolved===path.join(await realpath(base),'webview')){
   await rm(resolved,{recursive:true,maxRetries:5,retryDelay:300}).catch(()=>{})
 }
}
