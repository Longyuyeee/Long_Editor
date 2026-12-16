import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import {folderLabel,folderName,folderPatch,librarySwitchGuard} from '../src/utils/libraryFolder.ts'
import {sameWorkspacePath} from '../src/utils/savedCollections.ts'

const original={name:'项目',path:'C:/工作/项目',inboxDirectory:'资料',gitEnabled:true}
const next='D:/其他/项目'
test('folder identity preserves settings, distinguishes names and supports UNC roots',()=>{
 assert.deepEqual(folderPatch([original],'\\\\?\\c:\\工作\\项目\\'),{activeLibraryPath:original.path})
 const patch=folderPatch([original],next)
 assert.equal(patch.libraries[0],original)
 assert.equal(patch.libraries[1].name,'项目')
 assert.equal(folderName('D:\\'),'D:')
 for(const item of patch.libraries)assert.ok(folderLabel(patch.libraries,item).includes(item.path))
 assert.equal(folderLabel([original],original),'项目')
 assert.equal(folderPatch([{path:'//server/share',name:'网络'}],'\\\\?\\UNC\\server\\share\\').activeLibraryPath,'//server/share')
})

// Exercise the Vue handler and the real Pinia config queue with only disk and
// picker calls simulated. A delayed save must never erase newer input.
const slice=(file,from,to)=>{
 const source=readFileSync(file,'utf8').replace(/\r\n/g,'\n'),start=source.indexOf(from),end=source.indexOf(to,start)
 assert.ok(start>=0&&end>start)
 return source.slice(start,end)
}
const script=ts.transpile([
 'let configWritePromise=Promise.resolve(), librarySwitchRevision=0',
 'store.updateConfig=({'+slice('src/store/app.ts','    async updateConfig(patch:','\n    },')+'\n}}).updateConfig',
 slice('src/views/LibraryMode.vue','const selectLibrary = async','useWindowDraftSnapshot(() =>'),
 'globalThis.select=selectLibrary'
].join('\n'),{target:ts.ScriptTarget.ES2022})
function fixture(){
 const tab={path:'C:/工作/项目/原文.md',content:'原文',isDirty:false}
 const state={activeLibraryPath:original.path,libraries:[original],savedSearches:[],tabs:[tab],
  get libraryPath(){return this.activeLibraryPath},get $state(){return this},
  $patch(patch){Object.assign(this,patch)},saveTabsState(){},restoreTabsState(){}}
 const input={selected:next,externalDraft:false},calls=[],warnings=[]
 let disk
 const sidebar={showInbox:{value:true},activeSidebarTab:{value:'collections'},isSidebarCollapsed:{value:true}}
 const ctx={...sidebar,Error,store:state,folderPatch,librarySwitchGuard,sameWorkspacePath,librarySwitchBusy:{value:false},
  windowDraftCount:{get value(){return Number(input.externalDraft)}},
  snapshotWindowDrafts(){input.snapshot?.(tab)},normalizeDisplayPreferences:v=>v,isTauriRuntime:()=>true,
  pickDirectory:async()=>{calls.push('picker');return input.selected},
  message:{warning:msg=>warnings.push(msg),error:()=>{warnings.push('error');return {destroy(){}}}},
  invoke:async(cmd,args)=>{
   calls.push(cmd)
   if(cmd==='prepare_library_path'){
    assert.equal(args.existingOnly,true)
    if(input.unreadable)throw '目录不可读'
    return args.path
   }
   if(cmd==='get_config')return disk
   assert.equal(cmd,'save_config')
   if(input.failWrite)throw '配置保存失败'
   disk=structuredClone(args.config)
   input.saving?.(tab)
  }}
 vm.runInNewContext(script,ctx)
 return {state,input,calls,warnings,tab,sidebar:()=>Object.values(sidebar).map(ref=>ref.value),select:()=>ctx.select('open-folder'),disk:()=>disk}
}
test('opens and persists a selected folder once even on double click',async()=>{
 const f=fixture()
 await Promise.all([f.select(),f.select()])
 assert.deepEqual(f.calls,['picker','prepare_library_path','save_config'])
 assert.equal(f.disk().activeLibraryPath,next)
 assert.equal(f.state.libraries.length,2)
 assert.equal(f.state.tabs.length,0)
 assert.deepEqual(f.sidebar(),[false,'files',false])
 f.input.selected=original.path
 await f.select()
 assert.equal(f.state.libraries.length,2)
 assert.equal(f.disk().activeLibraryPath,original.path)
})
test('cancel, same directory, unreadable directory and failed config write preserve the original tab and library',async()=>{
 for(const changes of [{selected:null},{selected:'c:\\工作\\项目\\'},{unreadable:true},{failWrite:true}]){
  const f=fixture();Object.assign(f.input,changes);await f.select()
  assert.equal(f.state.activeLibraryPath,original.path)
  assert.equal(f.state.libraries.length,1)
  assert.equal(f.state.tabs[0],f.tab)
  assert.equal(f.disk(),undefined)
  assert.deepEqual(f.sidebar(),[true,'collections',true])
  if('selected' in changes)assert.deepEqual(f.calls,['picker'])
  else assert.equal(f.warnings.length,1)
 }
})
test('pending input or another editor draft blocks switching, including during the config write',async()=>{
 const edit=tab=>{tab.content='最后输入';tab.isDirty=true}
 for(const changes of [{snapshot:edit},{externalDraft:true},{saving:edit}]){
  const f=fixture();Object.assign(f.input,changes);await f.select()
  assert.equal(f.state.tabs[0],f.tab)
  assert.equal(f.state.libraryPath,original.path)
  assert.match(f.warnings[0],/未保存/)
  if(!changes.externalDraft)assert.equal(f.tab.content,'最后输入')
  if(changes.saving){
   assert.equal(f.disk().activeLibraryPath,original.path)
   assert.deepEqual(f.disk().libraries,[original])
  }else assert.ok(!f.calls.includes('save_config'))
 }
})
test('old chooser result cannot take over another active library',async()=>{
 const f=fixture(),request=f.select()
 f.state.activeLibraryPath='E:/new'
 await request
 assert.equal(f.state.libraryPath,'E:/new')
 assert.equal(f.disk(),undefined)
})
test('changing the active tab while a folder is being picked keeps that tab open',async()=>{
 const f=fixture(),request=f.select()
 f.state.activeTabId='C:/工作/项目/新任务.md'
 await request
 assert.equal(f.state.libraryPath,original.path)
 assert.equal(f.disk(),undefined)
})
