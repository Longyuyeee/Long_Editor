// Two disposable machines. Transfer only a synthetic, independently checked directory.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {connect} from './installed-continuity.mjs'
import {readingPdfFixture} from './pdf-reading-fixture.mjs'

const env = process.env
assert.equal(env.GITHUB_ACTIONS,'true')
assert.equal(env.RUNNER_ENVIRONMENT,'github-hosted')
assert.equal(env.RUNNER_OS,'Windows')
assert.ok(!env.GITHUB_TOKEN && !env.GH_TOKEN)
const sending = env.SCENARIO==='handoff-send'
assert.ok(sending || env.SCENARIO==='handoff-receive')
const root = env.HANDOFF_ROOT
const folder = path.resolve('continuity-proof')
const data = path.resolve('handoff-transport')
const note = '出差计划.md', board = '资料索引.canvas', pdf = '行程资料.pdf', book = '费用清单.xlsx'
const attachment = '.assets/地图 1.png'
const text = '# 行程核对\n\n![地图](.assets/地图%201.png)\n\n[行程][pdf]\n\n[pdf]: 行程资料.pdf\n'
const files = [note,book,pdf,board]
const canvas = JSON.stringify({nodes:[{id:'source',type:'file',x:0,y:0,width:300,height:190,file:note}],edges:[]})
const relation = {id:'a'.repeat(32),sourcePath:board,targetPath:book,relationType:'related',note:'预算'}
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const workbook = await fs.readFile('src-tauri/tests/fixtures/workbook/compatibility-baseline.xlsx')
const expected = new Map([[note,text],[pdf,readingPdfFixture(5)],[board,canvas],[attachment,image],[book,workbook]])
const sessionFile = '项目现场.longedit-session.json'
const relFile = '.longedit/file-relations.json'
const hash = b=>createHash('sha256').update(b).digest('hex')
const digest = async dir => {
  const values = {}
  for (const [name,bytes] of expected) {
    const actual = await fs.readFile(path.join(dir,name))
    assert.equal(hash(actual),hash(bytes),name)
    values[name]=hash(actual)
  }
  for (const name of [sessionFile,relFile]) values[name]=hash(await fs.readFile(path.join(dir,name)))
  const relations=JSON.parse(await fs.readFile(path.join(dir,relFile),'utf8'))
  assert.equal(relations.relations.length,1)
  assert.equal(relations.relations[0].targetPath,book)
  const session=JSON.parse(await fs.readFile(path.join(dir,sessionFile),'utf8'))
  assert.deepEqual(session.files.map(f=>f.relativePath),files)
  assert.equal(session.activePath,note)
  assert.deepEqual(session.files.find(f=>f.relativePath===book).view,{
    scrollTop:0,scrollLeft:0,section:'Details',mode:'xlsx-cell-R2C2',
  })
  assert.doesNotMatch(JSON.stringify(session),/private|sender|search|reference|pinned|:[\\/]/i)
  return values
}
const catalog='交接清单.md'
const samplePaths=Array.from({length:60},(_,i)=>'资料/'+String(i).padStart(2,'0')+'/同名.txt')
async function prepare(){
  if (!sending) {
    await digest(data)
    await fs.cp(data,root,{recursive:true,force:false,errorOnExist:true})
    await fs.writeFile(path.join(root,'出差安排.markdown'),'# Local test\n',{flag:'wx'})
    return
  }
  for (const name of samplePaths) {
    await fs.mkdir(path.dirname(path.join(root,name)),{recursive:true})
    await fs.writeFile(path.join(root,name),name,{flag:'wx'})
  }
  await fs.writeFile(path.join(root,catalog),samplePaths.map(name=>'[资料]('+name+')').join('\n\n'),{flag:'wx'})
  await fs.mkdir(path.join(root,'.assets'))
  await fs.mkdir(path.join(root,'.longedit'))
  for (const [name,bytes] of expected) await fs.writeFile(path.join(root,name),bytes,{flag:'wx'})
  await fs.writeFile(path.join(root,relFile),JSON.stringify({version:1,relations:[relation]}),{flag:'wx'})
  await fs.writeFile(path.join(root,'.assets/private.png'),image,{flag:'wx'})
}
async function verify(main){
  const invoke = (cmd,args)=>main.evaluate('window.__TAURI_INTERNALS__.invoke('+JSON.stringify(cmd)+','+JSON.stringify(args)+')')
  await main.waitFor('!!document.querySelector(".app-navigation")','navigation')
  const libraryRoot=root
  const preview = await invoke('preview_project_bundle',{libraryRoot,paths:[board]})
  assert.deepEqual(preview.files.map(f=>f.path).sort(),[...expected.keys()].sort())
  assert.equal(preview.relations.length,1)
  if (sending) {
    if (!await main.evaluate('!!document.querySelector(".library-file-tree")')) {
      await main.click('.app-navigation [aria-label="资料库"]')
    }
    const row=name=>'document.querySelector('+JSON.stringify('[data-drop-path$="'+name+'"]')+')'
    const menu=label=>'[...document.querySelectorAll(".n-dropdown-option-body__label")].find(e=>e.textContent.trim()==='+JSON.stringify(label)+')'
    await main.waitFor('!!'+row(note),'sender library')
    await main.clickTarget(row(note))
    await main.waitFor('document.querySelector("#vditor-lib .vditor-wysiwyg")?.textContent.includes("行程核对")','open source note')
    await main.clickTarget(row(catalog),'right')
    await main.hoverTarget(menu('更多操作'))
    await main.clickTarget(menu('打包项目…'))
    const list='.project-bundle-dialog .files'
    const rows='document.querySelectorAll("'+list+' label").length'
    await main.waitFor(rows+'===50','first page of 61 items')
    const filter='.project-bundle-dialog .filter-row input[placeholder="查找文件名或目录"]'
    await main.fill(filter,'59/')
    await main.waitFor(rows+'===1 && document.querySelector("'+list+'").textContent.includes("资料/59/同名.txt")','exact folder')
    await main.click(list+' label input')
    await main.waitFor('document.querySelector(".selection-summary")?.textContent.includes("60 个")','60 remaining outside filter')
    await main.send('Emulation.setDeviceMetricsOverride',{width:680,height:560,deviceScaleFactor:1,mobile:false})
    try{
      await main.waitFor('innerWidth===680 && document.querySelector(".project-bundle-dialog")?.getBoundingClientRect().bottom<=innerHeight+1','small height')
      assert.equal(await main.evaluate('document.querySelector(".bundle").scrollWidth<=document.querySelector(".bundle").clientWidth+1'),true)
      await main.capture(path.join(folder,'outside.png'))
      await main.clickText('.selection-summary button','查看已选')
      await main.waitFor(rows+'===50 && document.querySelector(".scope")?.textContent.includes("已勾选")','selected list')
    }finally{await main.send('Emulation.clearDeviceMetricsOverride')}
    await main.key('Escape','Escape',27)
    await main.waitFor('!document.querySelector(".project-bundle-dialog")','close long preview')
    await main.clickTarget(row(board),'right')
    await main.hoverTarget(menu('更多操作'))
    await main.clickTarget(menu('打包项目…'))
    await main.waitFor('document.querySelectorAll(".project-bundle-dialog .files label").length===5','preview with dependencies')
    const option='.project-bundle-dialog .bundle-session input'
    await main.waitFor('document.querySelector("'+option+'")?.checked===false','opt-in by default')
    await main.click(option)
    await main.waitFor('document.querySelector("'+option+'")?.checked===true','include position')
    await main.capture(path.join(folder,'package.png'))
    const selected=await main.evaluate('[...document.querySelectorAll(".files label input:checked")].map(el=>el.closest("label").querySelector("span").firstChild.textContent.trim())')
    assert.deepEqual([...selected].sort(),[...expected.keys()].sort())
    const noteCheck='[...document.querySelectorAll(".file-row label")].find(el=>el.textContent.includes("出差计划.md")).querySelector("input")'
    await main.clickTarget(noteCheck)
    await main.waitFor('document.querySelector(".detached")?.textContent.includes("2 个")','detached PDF and image')
    await main.capture(path.join(folder,'detached.png'))
    await main.clickText('.detached button','查看')
    await main.waitFor(rows+'===2','detached scope')
    await main.clickText('.detached button','取消勾选这 2 项')
    await main.waitFor('document.querySelectorAll(".files label input:checked").length===2','keep board and manually related workbook')
    const subset=await main.evaluate('[...document.querySelectorAll(".files label input:checked")].map(el=>el.closest("label").querySelector("span").firstChild.textContent.trim())')
    assert.deepEqual([...subset].sort(),[board,book].sort())
    const subsetDir=await fs.mkdtemp(path.join(env.RUNNER_TEMP,'OnlySelected-'))
    const subsetCopy=await invoke('export_project_bundle',{libraryRoot,paths:[board],selected:subset,fingerprint:preview.fingerprint,destination:subsetDir})
    const copied=await fs.readdir(subsetCopy,{recursive:true,withFileTypes:true})
    assert.deepEqual(copied.filter(f=>f.isFile()).map(f=>f.name).sort(),[board,book,'file-relations.json'].sort())
    await main.key('Escape','Escape',27)
    // A deterministic set of positions allows the receiving WebView to prove
    // page and worksheet restoration without automating a system folder picker.
    const session = {kind:'longedit-work-session',schemaVersion:1,name:'private',savedAt:Date.now(),
      activePath:note,files:files.map((relativePath,i)=>({relativePath,pinned:true,view:{
        scrollTop:0,scrollLeft:0,...(i===1?{section:'Details',mode:'xlsx-cell-R2C2'}:i===2?{section:'3',zoom:1}:{})}})),
      search:{query:'private',types:[],scroll:0}}
    const destination=await fs.mkdtemp(path.join(env.RUNNER_TEMP,'Sender-'))
    const result = await invoke('export_project_bundle',{libraryRoot,paths:[board],selected,fingerprint:preview.fingerprint,destination,session})
    const bundleFiles = await fs.readdir(result,{recursive:true,withFileTypes:true})
    assert.equal(bundleFiles.filter(f=>f.isFile()).length,7)
    const hashes = await digest(result)
    await fs.cp(result,data,{recursive:true,force:false,errorOnExist:true})
    return {hashes,drive:path.parse(root).root,excludedPrivate:true,filteredTotal:61,smallWindow:true,detachedRemoved:2,selectedPathsVerified:true}
  }
  const hashes=await digest(root)
  const bundle=await invoke('read_project_session',{libraryRoot})
  assert.equal(bundle.files.length,4)
  const bar="document.querySelector('.work-session-bar')"
  if (!await main.evaluate('!!'+bar)) await main.click('.app-navigation [aria-label="工作台"]')
  await main.waitFor('!!'+bar,'work session controls')
  await main.clickText('.work-session-bar button','管理现场')
  await main.clickText('.n-dropdown-option-body__label','导入项目现场…')
  await main.waitFor('document.querySelectorAll(".session-transfer-dialog .session-file-state.ready").length===4','four available documents')
  await main.capture(path.join(folder,'import-project.png'))
  await main.clickText('.session-transfer-dialog button','导入并保存记录')
  await main.waitFor('!document.querySelector(".session-transfer-dialog") && !!document.querySelector("#work-session-choice")?.value','saved handoff')
  await main.clickText('.work-session-bar button','继续工作')
  await main.waitFor('document.querySelector("#vditor-lib .vditor-wysiwyg")?.textContent.includes("行程核对")','Markdown reopened')
  const tab = async name=>main.clickTarget('[...document.querySelectorAll(".workspace-tab")].find(e=>e.getAttribute("aria-label")?.includes('+JSON.stringify(name.split('.')[0])+'))')
  await tab(book)
  await main.waitFor('document.querySelector(".sheet-tabs .active")?.textContent.trim()==="Details"','non-default worksheet')
  await main.waitFor('document.querySelector(".formula-bar output")?.textContent.trim()==="B2" && document.querySelector(".workbook-cell.selected")?.dataset.row==="1" && document.querySelector(".workbook-cell.selected")?.dataset.column==="1"','restored Details!B2')
  await main.capture(path.join(folder,'sheet.png'))
  await tab(pdf)
  await main.waitFor('document.querySelector(".page-jump input")?.value==="3" && !!document.querySelector(".pdf-view canvas")','PDF page 3')
  await main.capture(path.join(folder,'page.png'))
  await tab(board)
  await main.waitFor('!!document.querySelector(".canvas-page")','canvas opened')
  await main.capture(path.join(folder,'board.png'))
  assert.deepEqual(await digest(root),hashes)
  return {hashes,drive:path.parse(root).root,restoredTabs:4,sheet:'Details',cell:'B2',pdfPage:3,canvas:true,markdown:true,unchanged:true}
}
if(process.argv[2]==='prepare') await prepare()
else {
  const errors=[]
  const main=await connect('http://127.0.0.1:9343',false,errors,'http://tauri.localhost')
  try{
    const checks=await verify(main)
    assert.deepEqual(errors,[])
    await fs.writeFile(path.join(folder,env.SCENARIO+'.json'),JSON.stringify({
      commit:env.CANDIDATE_COMMIT,buildRun:env.BUILD_RUN,harness:env.GITHUB_SHA,run:env.GITHUB_RUN_ID,
      installer:env.INSTALLER_HASH,payload:env.PAYLOAD_HASH,sourceUserContentIncluded:false,checks,
    },null,2)+'\n',{flag:'wx'})
  }catch(error){
    await main.capture(path.join(folder,'failure.png')).catch(()=>{})
    throw error
  }finally{main.disconnect()}
}
