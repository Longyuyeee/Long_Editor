// Only loaded by the isolated component runner. No filesystem or desktop bridge.
import { createApp, h, ref, shallowRef, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { NConfigProvider, NDialogProvider, NMessageProvider, darkTheme } from 'naive-ui'
import { getThemeTone } from '../../src/config/themePresets'
import { normalizeDisplayPreferences } from '../../src/config/displayPreferences'
import { useAppStore } from '../../src/store/app'
import { registerNaiveComponents } from '../../src/services/naiveComponents'
import { Text } from '@codemirror/state'
import 'vfonts/Inter.css'
import '../../src/styles/tokens.scss'
import '../../src/styles/themes.scss'
import '../../src/styles/motion.scss'
import '../../src/styles/display-preferences.scss'
import '../../src/styles/workflow-surfaces.scss'
import '../../src/styles/workspace-design.scss'

const components=import.meta.glob('../../src/components/*.vue')
const root='D:/北境探索'
const names=['场景说明.md','灯塔与港口.md','航行记录.xlsx','世界设定.json','美术参考.png','关卡目标.md','第二章.md','地形图.png','旧驿道.md','区域地图.drawio','镜头设计.md','人物小传.md']
const paths=names.map(name=>root+'/第一章/'+name)
const path=paths[0]
const content=Array.from({length:58},(_,i)=>i%7===1?'第 '+(i+1)+' 段　沿水岸进入港口。':'插图 '+i+' · 记录港区的昼夜变化。').join('\n')
const draft=content.replaceAll('沿水岸进入港口。','沿灯塔旁的石阶向上，穿过集市。')
const time=Date.now()
const templates=['场景记录','会议纪要','每周计划'].map((name,index)=>({id:'record-'+index,name,content:'# '+name+'\n\n## 目标\n\n- [ ] 明确本次任务\n\n## 要点\n\n## 后续安排'}))
const files=names.map((name,i)=>({id:String(i),time:time-i*90000,action:'move',status:'completed',oldPath:paths[i],newPath:root+'/设定/'+name}))
const issues=names.slice(0,4).map((name,i)=>({address:'D'+(i+2),rowId:String(i),columnId:'price',row:i,column:0,ruleIndex:1,ranges:'D2:D200',status:'invalid',blocking:true,input:'待定',value:'待定',rule:'数值',reason:'需要输入数字'}))
const noop=()=>{}
const tasks={beforeOperate:async()=>false, afterOperate:noop,libraryRoot:root}
const ranges=[...content.matchAll(/港口/g)].map(m=>({from:m.index,to:m.index+2}))
const plan={doc:Text.of(content.split('\n')),query:{search:'港口',replace:'渡口'},ranges,
  edits:ranges.map(r=>({...r,insert:'渡口'})),matches:ranges.length,unchanged:0}
const search={matchList:shallowRef({plan,scope:'全文'}),preview:shallowRef({plan,scope:'全文',excluded:new Set()}),closeMatches:noop,closePreview:noop,finishMatches:noop,finishPreview:noop}
const groups={
  retry:['WorkspaceErrorBoundary',{resetKey:'demo',initialError:'目录已移动，请重新选择资料库。'}],
  versions:['TextHistoryDialog',{path,libraryRoot:root,draft,maxCount:30}],
  tags:['TagEditDialog',{tag:'场景',paths:paths.filter(p=>p.endsWith('.md')),choosePaths:true}],
  delivery:['WritingDeliveryDialog',{root,path,title:'港口',markdown:draft,html:'<h1>港口</h1><p>沿灯塔旁的石阶向上，穿过集市。</p><h2>行动路线</h2><ul><li>港口</li><li>集市</li></ul>',preferences:normalizeDisplayPreferences({})}],
  session:['WorkSessionTransferDialog',{root,mode:'export',bundle:{kind:'longedit-work-session',schemaVersion:1,name:'北境探索',savedAt:time,files:names.map(relativePath=>({relativePath}))}}],
  matches:['StructuredSearchMatchesDialog',{search}],
  replace:['StructuredReplacementDialog',{search}],
  external:['ExternalImportDialog',{libraryRoot:root,afterImport:noop},vm=>vm.open(paths.slice(0,3),root)],
  rename:['BatchRenameDialog',tasks,vm=>vm.open(paths)],
  transfer:['LibraryFileOperations',{...tasks,libraries:[{path:root,name:'北境探索'},{path:'D:/归档',name:'归档'}]},vm=>vm.openTransfer(paths,'copy',root)],
  trash:['LibraryFileOperations',tasks,vm=>vm.openTrash()],
  operations:['FileOperationHistoryDialog',tasks,vm=>vm.open()],
  recovery:['FileMoveRecoveryDialog',{libraryRoot:root,recoveryId:'test'}],
  archive:['ArchiveDialog',{libraryRoot:root,paths:paths.slice(0,3),show:true}],
  archived:['ArchiveResultDialog',{targetDirectory:'设定',show:true,items:files.slice(0,3).map((f,i)=>({sourcePath:f.oldPath,targetPath:f.newPath,status:i?'completed':'not_executed',message:i?'文件已移到目标目录':'同名文件已存在'}))}],
  history:['HistoryDiffDialog',{draft,path,error:'',busy:false,disk:content,historical:content,timestamp:time/1000}],
  conflict:['TextConflictDialog',{path,draft,libraryRoot:root,formatId:'markdown',isCurrent:()=>true}],
  backup:['ContentBackupDialog',{mode:'export',addLibrary:noop}],
  restore:['ContentBackupDialog',{mode:'restore',addLibrary:noop}],
  templates:['NoteTemplateManager',{libraryRoot:root}],
  create:['NoteTemplateCreateDialog',{root,target:root,templates,initialId:templates[0].id}],
  import:['NoteTemplateImportDialog',{entries:templates}],
  collections:['CollectionTransferDialog',{mode:'export',entries:names.slice(0,3).map((name,i)=>({name:name.split('.')[0],query:'港口',id:String(i),objectTypes:[],filters:{tags:['场景']}})),formats:[]}],
  bundle:['ProjectBundle',{root,paths:paths.slice(0,2)}],
  structured:['StructuredChangeDialog',{current:draft,target:content,title:'检查修改'}],
  rule:['TableRuleDialog',{columnName:'单价',temporary:true,rule:{kind:'number',required:true,min:'1',max:'100'}}],
  fill:['TableFillDialog',{rows:25,columns:2,empty:12,applyFill:noop}],
  issues:['TableIssuesDialog',{issues,columns:['单价'],columnIds:['price'],scopeLabel:'当前视图',hasRules:true,busy:false,failure:'',truncated:false,canLocate:true,plan:noop,applyEdit:noop}],
  check:['WorkbookEntryCheckDialog',{issues,scope:'工作表 · 物料',checked:100,busy:false,failure:'',editable:true,plan:noop,apply:noop}]
}
window.__TAURI_INTERNALS__={invoke:async(command,args)=>{
  switch(command) {
    case 'list_history':return names.map((name,i)=>[Math.floor(time/1000)-i*3600,name+' · 记录港区的昼夜变化。'])
    case 'prepare_writing_delivery':return {images:[],warnings:[]}
    case 'read_text_document':return {path,content}
    case 'import_library_files':return {items:[],errors:paths.slice(0,3).map(path=>({path,message:'目标文件夹已存在同名文件'}))}
    case 'preview_library_renames':return paths.map((path,i)=>({path,newName:args.rule.prefix+names[i],status:args.rule.prefix?'ready':'unchanged',message:''}))
    case 'list_library_trash':return paths.map((originalPath,i)=>({id:String(i),name:names[i],originalPath,deletedAt:time/1000}))
    case 'list_library_file_operations':return files
    case 'review_library_move':return {...files[0],summary:'已找到移动后的文件，请核对位置。',canFinish:true,canRestore:true,canExport:true}
    case 'preview_project_bundle':return {files:names.map((name,i)=>({path:name,bytes:5120*(1+i),links:[],blocked:false})),relations:[],warnings:[],fingerprint:'test'}
    default:throw Error('Unexpected invoke '+command)
  }
}}
const child=shallowRef(),instance=ref(),theme=ref('blue')
const pinia=createPinia()
const app=createApp({setup:()=>()=> {
  const ui=getThemeTone(theme.value,false).ui
  const common={primaryColor:ui.primary,primaryColorHover:ui.primary,primaryColorPressed:ui.primary,
    textColor1:ui.text,textColor2:ui.text,cardColor:ui.surface,modalColor:ui.surface}
  return h(NConfigProvider,{theme:theme.value==='dark'?darkTheme:null,themeOverrides:{common}},
    ()=>h(NDialogProvider,null,()=>h(NMessageProvider,null,()=>child.value?.())))
}})
app.use(pinia).use(createRouter({history:createMemoryHistory(),routes:[{path:'/',component:{render:()=>null}}]}))
registerNaiveComponents(app)
const store=useAppStore()
store.$patch({libraries:[{name:'北境探索',path:root}],activeLibraryPath:root,noteTemplates:templates})
app.mount('#app')
window.cases=Object.keys(groups)
window.design=async(layout)=>{
  const [color,style]={studio:['dark','sharp'],island:['blue','soft'],folio:['cream','airy'],classic:['blue','soft']}[layout]
  theme.value=color
  Object.assign(document.body.dataset,{workspaceLayout:layout,theme:color,style,motion:'swift'})
  await nextTick()
}
window.openSurface=async key=>{
  child.value=null
  await nextTick()
  const [name,props,open]=groups[key]
  const component=(await components['../../src/components/'+name+'.vue']()).default
  child.value=()=>h(component,{...props,ref:instance})
  await nextTick()
  await open?.(instance.value)
}
