// Compare real persistence methods with the frozen public source. Run from a
// checkout containing the 1.3.16 release commit, never the user's WebView.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const previous='d5a832867a6252ed0be2888ff492114b0cb50a0b'
const readOld=file=>execFileSync('git',['show',previous+':'+file],{encoding:'utf8'})
const readNew=file=>readFileSync(file,'utf8')
const compile=source=>ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})
function sessionStore(read,localStorage,activeLibraryPath){
 const source=read('src/store/app.ts').replace(/\r\n/g,'\n')
 const start=source.indexOf('    saveTabsState() {'),end=source.lastIndexOf('\n  }\n})')
 assert.ok(start>0&&end>start)
 const context=vm.createContext({localStorage,exports:{},TABS_STORAGE_KEY:'longedit_tabs_state'})
 vm.runInContext(compile(read('src/utils/workSessions.ts')),context)
 Object.assign(context,context.exports)
 vm.runInContext(compile('globalThis.actions=({'+source.slice(start,end)+'})'),context)
 return {...context.actions,activeLibraryPath,tabs:[],recentFiles:[],starredFiles:[],activeTabId:null}
}
test('v1.3.16 tabs, active document, pins and favorites survive the 1.3.17 folder switch and restart',()=>{
 const entries=new Map()
 const storage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)}
 const roots=['C:/甲/工作区','D:/乙/工作区']
 const samples=roots.map(root=>{
  const old=sessionStore(readOld,storage,root)
  const make=(name,pinned=false)=>({title:name,id:root+'/'+name,path:root+'/'+name,pinned,content:'fixture body',isDirty:false})
  const a=make('方案.md',true),b=make('预算表.csv')
  old.tabs=[a,b,{...make('外部.md'),external:true}]
  old.activeTabId=b.id
  old.starredFiles=[a.path]
  old.recentFiles=[{path:b.path,title:b.title}]
  old.saveTabsState()
  return {root,a,b}
 })
 assert.equal(entries.size,2)
 for(const saved of entries.values())assert.doesNotMatch(saved,/fixture body|外部\.md/)
 for(const {root,a,b} of [...samples,samples[0]]){
  const next=sessionStore(readNew,storage,root)
  next.restoreTabsState()
  assert.deepEqual(Array.from(next.tabs,t=>t.id),[a.id,b.id])
  assert.equal(next.activeTabId,b.id)
  assert.equal(next.tabs[0].pinned,true)
  assert.deepEqual(Array.from(next.starredFiles),[a.path])
  assert.deepEqual(Array.from(next.recentFiles,f=>f.path),[b.path])
  next.saveTabsState()
 }
})
