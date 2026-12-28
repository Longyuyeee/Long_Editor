import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { webcrypto } from 'node:crypto'
import { test } from 'node:test'
function load(file){const exports={};vm.runInNewContext(ts.transpile(fs.readFileSync(file,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports,crypto:webcrypto,TextEncoder});return exports}
const p=load('src/utils/portableWorkSession.ts'),w=load('src/utils/workSessions.ts')
const plain=value=>JSON.parse(JSON.stringify(value))
function session(){return {version:1,id:'sample',name:'周五交付',libraryRoot:'C:/private-old-root',savedAt:100,tabs:[{id:'C:/private-old-root/项目/纪要.md',path:'C:/private-old-root/项目/纪要.md',title:'SECRET TITLE',isDirty:true,content:'PRIVATE BODY',pinned:true},{id:'C:/private-old-root/报告.pdf',path:'C:/private-old-root/报告.pdf',title:'报告',isDirty:false}],activeTabId:'C:/private-old-root/项目/纪要.md',search:{query:'交付 -旧版',types:['markdown','pdf'],selected:JSON.stringify(['C:/private-old-root/报告.pdf','PRIVATE EXCERPT']),scroll:123,loadedFiles:80,sort:'modified'},views:{'C:/private-old-root/报告.pdf':{scrollTop:500,scrollLeft:0,section:'7',zoom:1.2,draft:'PRIVATE BODY',selection:'PRIVATE EXCERPT',externalApplication:'C:/private-tool.exe'}},reference:{path:'C:/private-old-root/报告.pdf',title:'PRIVATE TITLE',query:'交付',page:7,content:'PRIVATE REFERENCE'}}}

test('legacy local scenes beyond 128 tabs still continue completely; the migration envelope alone is limited',()=>{
 const scene=session();scene.tabs=Array.from({length:160},(_,n)=>({id:`C:/private-old-root/${n}.md`,path:`C:/private-old-root/${n}.md`,title:`${n}.md`,isDirty:false}));scene.activeTabId=scene.tabs[159].id
 const paths=p.localSessionPaths(scene);assert.equal(paths.length,161)
 const frame={libraryRoot:scene.libraryRoot,files:paths.map(relativePath=>({relativePath,state:'ready',path:scene.libraryRoot+'/'+relativePath}))}
 const result=p.availableWorkSession(scene,frame);assert.equal(result.session.tabs.length,160);assert.equal(result.session.activeTabId,scene.tabs[159].id);assert.equal(result.session.reference.path,scene.reference.path)
 assert.throws(()=>p.exportableWorkSession(scene),/128/)
})
test('portable whitelist keeps order, view, pin and search depth without old paths, body, snippets, tools or secrets',()=>{
 const bundle=p.exportableWorkSession(session()),raw=JSON.stringify(bundle)
 for(const secret of ['private-old-root','PRIVATE','SECRET','content','selected','externalApplication','libraryRoot'])assert.equal(raw.includes(secret),false,secret)
 assert.deepEqual(plain(bundle.files.map(f=>f.relativePath)),['项目/纪要.md','报告.pdf']);assert.equal(bundle.files[0].pinned,true);assert.equal(bundle.search.scroll,123);assert.equal(bundle.search.loadedFiles,80);assert.equal(bundle.files[1].view.section,'7')
 const restored=p.materializeWorkSession(bundle,'E:/新资料','new-id')
 assert.equal(restored.tabs[0].path,'E:/新资料/项目/纪要.md');assert.equal(restored.activeTabId,restored.tabs[0].path);assert.equal(restored.reference.path,'E:/新资料/报告.pdf');assert.equal(restored.search.selected,'')
 assert.equal(p.exportableWorkSession(session(),false).search,undefined)
})
test('relative paths reject Windows traversal, aliases, private metadata and device names',()=>{
 for(const value of ['../secret.md','C:/note.md','/note.md','a\\b.md','a//b.md','a/./b.md','a/../b.md','a/.longedit/config.json','.git/index','con.md','NUL.txt','a/COM1.json','a/file.','a /b.md','a/b:stream','http://site','%bad\u0000'])assert.throws(()=>p.sessionRelativePath(value),undefined,value)
 assert.equal(p.relativeSessionPath('C:/notes','\\\\?\\C:\\notes\\中文 & #.md'),'中文 & #.md')
 assert.equal(p.relativeSessionPath('\\\\server\\share\\notes','\\\\?\\UNC\\server\\share\\notes\\文档.md'),'文档.md')
 assert.throws(()=>p.relativeSessionPath('C:/notes','C:/notes2/a.md'))
})
test('strict import rejects unknown fields, invalid schemas, duplicate paths and invalid ranges, never normalizing away hostile input',()=>{
 const good=p.exportableWorkSession(session())
 for(const change of [x=>x.content='PRIVATE',x=>x.libraryRoot='C:/private',x=>x.schemaVersion=2,x=>x.files=[],x=>x.files[0].relativePath='../escape',x=>x.files.push({...x.files[0]}),x=>x.activePath='other.md',x=>x.files[0].view={scrollTop:0,scrollLeft:0,draft:'secret'},x=>x.search.selected='private',x=>x.search.scroll=-1,x=>x.search.loadedFiles=1.5,x=>x.reference.page=0,x=>x.files[1].view.section='C:/private']){const input=structuredClone(plain(good));change(input);assert.throws(()=>p.validatePortableWorkSession(input));}
})
test('relocation preserves active file, pin and reference without silently merging two existing targets',()=>{
 const bundle=p.exportableWorkSession(session()),moved=p.remapPortableFile(bundle,'报告.pdf','调研/报告.pdf')
 assert.equal(moved.reference.relativePath,'调研/报告.pdf');assert.equal(moved.files[1].view.section,'7');assert.equal(bundle.reference.relativePath,'报告.pdf')
 assert.throws(()=>p.remapPortableFile(bundle,'报告.pdf','项目/纪要.md'),/重复/)
})
test('preflight partitions real available files and missing reference without losing the original repairable record',()=>{
 const original=session(),ready=p.availableWorkSession(original,{libraryRoot:'C:/private-old-root',files:[{relativePath:'项目/纪要.md',state:'ready',path:'\\\\?\\C:\\private-old-root\\项目\\纪要.md'},{relativePath:'报告.pdf',state:'missing',reason:'未找到'}]})
 assert.equal(ready.session.tabs.length,1);assert.equal(ready.missing.length,1);assert.equal(ready.session.reference,undefined);assert.equal(original.tabs.length,2)
 assert.throws(()=>p.availableWorkSession(original,{libraryRoot:'E:/other',files:[]}))
 assert.throws(()=>p.availableWorkSession(original,{libraryRoot:original.libraryRoot,files:[]}))
})
test('canonical alias merging preserves the exact dirty model and the existing storage namespace',()=>{
 const dirty={id:'C:/notes/a.md',path:'C:/notes/a.md',isDirty:true,content:'PRIVATE'}
 const result=w.mergeSessionTabs([dirty],[{id:'canonical',path:'\\\\?\\C:\\notes\\a.md',isDirty:false}])
 assert.equal(result.length,1);assert.equal(result[0],dirty);assert.equal(w.workSessionKey('C:/notes'),'longedit.work-sessions.v1:c%3A%2Fnotes')
})

test('preflight rejects substituted reference identities and unexpected or incomplete checks',()=>{
 const original=session();original.reference.path='C:/private-old-root/参考.md'
 const files=[{relativePath:'项目/纪要.md',state:'ready',path:original.tabs[0].path},{relativePath:'报告.pdf',state:'missing'},{relativePath:'参考.md',state:'ready',path:'C:/private-old-root/另一个.md'}]
 assert.throws(()=>p.availableWorkSession(original,{libraryRoot:original.libraryRoot,files}),/身份/)
 files[2].path='C:/private-old-root/参考.md'
 assert.equal(p.availableWorkSession(original,{libraryRoot:original.libraryRoot,files}).session.reference.path,files[2].path)
 delete files[2].path
 assert.throws(()=>p.availableWorkSession(original,{libraryRoot:original.libraryRoot,files}),/位置/)
 files[2].path='C:/private-old-root/参考.md'
 assert.throws(()=>p.availableWorkSession(original,{libraryRoot:original.libraryRoot,files:[...files,{relativePath:'多余.md',state:'missing'}]}),/清单/)
})

test('internal page identifiers may contain separators without being mistaken for an absolute disk path',()=>{
 const original=session();original.views[original.tabs[1].path].section='diagram/page:review'
 const bundle=p.exportableWorkSession(original)
 assert.equal(bundle.files[1].view.section,'diagram/page:review')
 assert.equal(p.materializeWorkSession(bundle,'E:/new','scene').views['E:/new/报告.pdf'].section,'diagram/page:review')
 for(const section of ['C:/private','C:private','/home/private','\\\\server\\private','file:///C:/private','../private'])assert.throws(()=>p.validatePortableView({scrollTop:0,scrollLeft:0,section}),undefined,section)
})

test('project handoff includes selected clean tabs only and reopens relative to a different root', () => {
  const root = 'C:/private-old-root'
  const path = root + '/项目/报告.pdf'
  const rows = p.projectReadingTabs(root, ['项目/报告.pdf','纪要.md','外部.md','别处.md'], [
    {path:root+'/纪要.md', isDirty:true},
    {path:root+'/外部.md', external:true, isDirty:false},
    {path:'D:/other/别处.md', isDirty:false},
    {path:root+'/未选择.md', isDirty:false},
    {path, isDirty:false, pinned:true, content:'SECRET'},
    {path, isDirty:false},
  ])
  assert.equal(rows.length,1)
  const view = {scrollTop:1380,scrollLeft:0,section:'12',zoom:1.2}
  const exported = p.projectReadingSession(rows, root+'/纪要.md', {
    [path]:{...view, pdfAnnotations:{query:'private'}, sidebarTab:'private', draft:'SECRET', selection:'private'},
  }, 100)
  assert.deepEqual(plain(exported.files),[{relativePath:'项目/报告.pdf',view}])
  assert.doesNotMatch(JSON.stringify(exported),/SECRET|private|pinned|search|reference/)
  const copy = p.materializeWorkSession(exported, 'E:/new', 'received')
  assert.equal(copy.activeTabId,'E:/new/项目/报告.pdf')
  assert.deepEqual(plain(copy.views[copy.activeTabId]),view)
})

test('XLSX carries a cell in schema 1 while old readers still get worksheet and scroll offsets', () => {
  const root = 'D:/source', relativePath = '报价/年度.XLSX', path = root + '/' + relativePath
  const location = { scrollTop: 50000, scrollLeft: 120, section: '明细' }
  const workbookCell = { row: 2000, column: 2 }
  const input = { ...location, workbookCell: { ...workbookCell, value:'SECRET', formula:'=SUM()' }, mode:'private', draft:'private' }
  const tabs = [{ path, relativePath }]
  const project = p.projectReadingSession(tabs, path, { [path]:input }, 100)
  assert.equal(project.schemaVersion, 1)
  assert.deepEqual(plain(project.files[0].view), { ...location, mode: 'xlsx-cell-R2001C3' })
  const copy = p.materializeWorkSession(project, 'E:/received', 'workbook')
  assert.deepEqual(plain(copy.views[copy.activeTabId]), { ...location, workbookCell })
  const named = p.exportableWorkSession(copy)
  assert.deepEqual(plain(named.files), plain(project.files))
  delete named.files[0].view.mode
  const legacy = p.materializeWorkSession(named, 'C:/old', 'old')
  assert.deepEqual(plain(legacy.views[legacy.activeTabId]), location)
  assert.doesNotMatch(JSON.stringify(project), /SECRET|SUM|private|source/)
})

test('malformed, unbound and out-of-range workbook positions never become selections', () => {
  const location = { scrollTop: 0, scrollLeft: 0, section: 'Sheet1' }
  const transfer = (view, path = 'a.xlsx') => p.projectReadingSession([{ path, relativePath:path }], path, { [path]:view }, 100)
  for (const cell of [{row:-1,column:2},{row:1.5,column:0},{row:1048576,column:0},{row:0,column:16384},{row:0,column:'2'}]) {
    assert.deepEqual(plain(transfer({ ...location, workbookCell:cell }).files[0].view), location)
  }
  const view = { ...location, workbookCell: { row:0,column:0 } }
  assert.equal(transfer({ ...view, section:undefined }).files[0].view.mode, undefined)
  assert.equal(transfer(view, 'a.pdf').files[0].view.mode, undefined)
  for (const mode of ['xlsx-cell-R0C1','xlsx-cell-R1C16385','xlsx-cell-R1C2=SUM(A1)','xlsx-cell-R01C3']) {
    const bundle = transfer(view)
    bundle.files[0].view.mode = mode
    const local = p.materializeWorkSession(bundle, 'D:/target', 'workbook')
    assert.deepEqual(plain(local.views[local.activeTabId]), location)
  }
})

const {detachedProjectFiles} = load('src/utils/projectSelection.ts')
test('an unchecked parent cannot keep a cycle selected by implication; shared images still have a route',()=>{
  const files=[
    {path:'项目.canvas',picked:true,links:['A.md','共享.png']},
    {path:'A.md',picked:false,links:['B.md','共享.png']},
    {path:'B.md',picked:false,links:['C.md']},
    {path:'C.md',picked:false,links:['B.md','私有.png']},
    {path:'共享.png',picked:false,links:[]},
    {path:'私有.png',picked:false,links:[]},
  ]
  const selected=new Set(files.map(f=>f.path))
  assert.equal(detachedProjectFiles(files,[],selected).size,0)
  selected.delete('A.md')
  assert.deepEqual([...detachedProjectFiles(files,[],selected)],['B.md','C.md','私有.png'])
  assert.equal(selected.size,5)
  assert.equal(detachedProjectFiles(files,[{sourcePath:'C.md',targetPath:'项目.canvas'}],selected).size,0)
  files[3].picked=true
  assert.equal(detachedProjectFiles(files,[],selected).size,0)
})
test('same basenames do not cross project directories and deselection never changes the source list',()=>{
  const files=['A','B'].flatMap(folder=>[
    {path:folder+'/x.md',picked:true,links:[folder+'/x.png']},
    {path:folder+'/x.png',picked:false,links:[]},
  ])
  const selected=new Set(['B/x.md','A/x.png','B/x.png'])
  assert.deepEqual([...detachedProjectFiles(files,[],selected)],['A/x.png'])
  assert.deepEqual([...selected],['B/x.md','A/x.png','B/x.png'])
})
