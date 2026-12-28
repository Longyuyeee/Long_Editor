<template>
  <n-modal :show="true" preset="card" class="project-bundle-dialog" title="打包项目" :style="{width:'min(640px,94vw)'}" :mask-closable="!busy" :closable="!busy" :close-on-esc="!busy" @update:show="v=>{if(!v)emit('close')}">
    <div class="bundle">
      <div v-if="output" role="status">已生成独立项目目录<p class="bundle-output">{{ locationText('copy-full-path',[output],props.root) }}</p>
        <p v-if="sharedCount">已附上 {{ sharedCount }} 个文件的阅读位置。将此目录作为资料库打开后，从「工作台 → 管理现场 → 导入项目现场」接续。</p>
      </div>
      <template v-else>
        <div v-if="plan">
          <strong>{{ selected.length }} 个文件 · {{ size(total) }} · {{ relations.length }} 条手动关系</strong>
          <div v-if="plan.files.length > 12 || automaticCount" class="filter-row">
            <n-select v-model:value="scope" class="scope" size="small" aria-label="按来源或勾选状态筛选" :disabled="busy" :options="scopes" />
            <n-input v-if="plan.files.length > 12" v-model:value="query" clearable size="small" placeholder="查找文件名或目录" :disabled="busy" />
            <n-pagination v-if="matches.length>pageSize" v-model:page="page" simple :page-size="pageSize" :item-count="matches.length" :disabled="busy" />
          </div>
          <div v-if="detached.size" class="detached">
            <small>来源已取消，仍勾选 {{ detached.size }} 个关联文件</small>
            <n-button v-if="scope!=='detached'||query" size="tiny" :disabled="busy" @click="query='';scope='detached'">查看</n-button>
            <n-button v-else size="tiny" :disabled="busy" @click="selected=selected.filter(path=>!detached.has(path))">取消勾选这 {{ detached.size }} 项</n-button>
          </div>
          <div class="files" :key="scope+'-'+page+'-'+query">
            <small v-if="!matches.length">没有匹配的文件</small>
            <div v-for="item in visible" :key="item.path" class="file-row">
              <label>
                <input v-model="selected" type="checkbox" :value="item.path" :disabled="busy||item.blocked"/>
                <span>{{ item.path }}<small v-if="dirty(item.path)"> · 仅含已保存版本</small></span>
                <small>{{ size(item.bytes) }}</small>
              </label>
              <n-popover v-if="!item.picked && sources.has(item.path)" trigger="click" placement="bottom-end">
                <template #trigger>
                  <n-button size="tiny" quaternary type="primary" :aria-label="'查看关联来源 '+item.path">关联来源</n-button>
                </template>
                <div class="origin-list">
                  <strong>{{ item.path }}</strong>
                  <p v-for="(reason, idx) in sources.get(item.path)" :key="idx">{{ reason }}</p>
                </div>
              </n-popover>
            </div>
          </div>
          <label v-if="sessionTabs.length" class="bundle-session">
            <input v-model="carrySession" type="checkbox" :disabled="busy || sessionTabs.length > MAX_SESSION_FILES" />
            <span>携带阅读位置 <small>· 已选且已保存的 {{ sessionTabs.length }} 个打开文件</small></span>
            <small v-if="sessionTabs.length > MAX_SESSION_FILES">最多 {{ MAX_SESSION_FILES }} 个</small>
          </label>
          <details v-if="plan.relations.length"><summary>随文件携带的关系</summary>
            <p v-for="r in plan.relations.slice(0,relationLimit)" :key="r.id">{{ r.sourcePath }} → {{ r.targetPath }} · {{ includedRelations.has(r.id)?'包含':'已排除' }}</p>
            <n-button v-if="relationLimit<plan.relations.length" size="tiny" @click="relationLimit+=pageSize">查看更多关系</n-button>
          </details>
          <details v-if="warnings.length" open><summary>{{ warnings.length }} 项需要留意</summary><p v-for="(warning,i) in warnings.slice(0,warningLimit)" :key="i">{{ warning }}</p>
            <n-button v-if="warningLimit<warnings.length" size="tiny" @click="warningLimit+=pageSize">查看更多提醒</n-button>
          </details>
        </div>
        <small>仅复制已保存内容。自动列出的关联资料可以取消勾选。</small>
      </template>
      <p v-if="error" role="alert">{{error}}</p>
      <div class="actions">
        <div v-if="busy && !output" class="status" role="status">
          <template v-if="progress">
            正在复制 {{ progress[0] }} / {{ selected.length }} · {{ size(progress[1]) }}
            <progress :max="total||1" :value="progress[1]"/>
          </template>
          <template v-else>{{ plan ? '核对文件中…' : '正在查找关联文件…' }}</template>
        </div>
        <n-button v-if="!output" :disabled="busy" @click="load">重新预览</n-button>
        <n-button v-if="!output" type="primary" :loading="busy" :disabled="!plan||!selected.length" @click="run">选择输出目录…</n-button>
        <template v-else>
          <n-button :loading="busy" @click="reveal">在文件夹中显示</n-button>
          <n-button type="primary" @click="emit('close')">完成</n-button>
        </template>
      </div>
    </div>
  </n-modal>
</template>
<script setup lang="ts">
import {computed,onMounted,ref,watch} from 'vue'
import {MAX_SESSION_FILES,projectReadingSession,projectReadingTabs} from '../utils/portableWorkSession'
import {captureWorkspaceViewStates} from '../services/workspaceViewState'
import {NButton,NInput,NModal,NPagination,NPopover,NSelect} from 'naive-ui'
import {detachedProjectFiles} from '../utils/projectSelection'
import {Channel} from '@tauri-apps/api/core'
import {open} from '@tauri-apps/plugin-dialog'
import {locationText} from '../utils/fileLocation'
import {invoke} from '../services/tauriRuntime'
import {useAppStore} from '../store/app'
import {dirtyDocumentPaths,snapshotWindowDrafts,beginWindowSave} from '../services/windowDrafts'
import {sameWorkspacePath} from '../utils/savedCollections'
import type {FileRelation} from '../services/fileRelations'
type Plan={files:{picked:boolean;path:string;bytes:number;links:string[];blocked:boolean}[];warnings:string[];relations:FileRelation[];fingerprint:string}
const props=defineProps<{root:string;paths:string[]}>()
const emit=defineEmits<{close:[]}>()
const store=useAppStore()
const plan=ref<Plan>(),selected=ref<string[]>([]),busy=ref(false),error=ref(''),output=ref('')
const query=ref(''),page=ref(1),pageSize=50
const warningLimit=ref(pageSize),relationLimit=ref(pageSize)
const progress=ref<[number,number]>()
const scope=ref<'all'|'picked'|'automatic'|'unchecked'|'detached'>('all')
const chosen=computed(()=>new Set(selected.value))
const detached=computed(()=>detachedProjectFiles(plan.value?.files||[],plan.value?.relations||[],chosen.value))
watch(()=>detached.value.size,size=>{if(!size&&scope.value==='detached')scope.value='all'})
const automaticCount=computed(()=>plan.value?.files.filter(f=>!f.picked).length||0)
const scopes=computed(()=>{
  const count=plan.value?.files.length||0
  return [
    {label:'全部文件 · '+count,value:'all'},
    {label:'手动选择 · '+(count-automaticCount.value),value:'picked'},
    {label:'自动关联 · '+automaticCount.value,value:'automatic'},
    {label:'未勾选 · '+(count-selected.value.length),value:'unchecked'},
    ...(detached.value.size?[{label:'来源已取消 · '+detached.value.size,value:'detached'}]:[]),
  ]
})
// File paths here come from the same canonical plan, including subdirectories.
const sources=computed(()=>{
  const result=new Map<string,string[]>()
  const reasons=(path:string,why:string)=>{
    if(!result.has(path))result.set(path,[])
    result.get(path)!.push(why)
  }
  const data=plan.value
  if(!data)return result
  const picked=new Set(data.files.filter(f=>f.picked).map(f=>f.path))
  for(const file of data.files){
    for(const target of file.links){
      if(!picked.has(target))reasons(target,'引用自 '+file.path)
    }
  }
  for(const r of data.relations){
    if(picked.has(r.sourcePath))reasons(r.targetPath,'手动关系 · '+r.sourcePath)
    if(picked.has(r.targetPath))reasons(r.sourcePath,'手动关系 · '+r.targetPath)
  }
  return result
})
const matches=computed(()=>{
  const files=plan.value?.files||[]
  const q=query.value.trim().toLowerCase()
  return files.filter(f=>{
    if(scope.value==='picked'&&!f.picked)return false
    if(scope.value==='automatic'&&f.picked)return false
    if(scope.value==='unchecked'&&chosen.value.has(f.path))return false
    if(scope.value==='detached'&&!detached.value.has(f.path))return false
    return !q||f.path.toLowerCase().includes(q)
  })
})
const visible=computed(()=>matches.value.slice((page.value-1)*pageSize,page.value*pageSize))
watch([query,scope],()=>{page.value=1})
watch(()=>matches.value.length,n=>{page.value=Math.min(page.value,Math.max(1,Math.ceil(n/pageSize)))})
const included=computed(()=>plan.value?.files.filter(f=>chosen.value.has(f.path))||[])
const total=computed(()=>included.value.reduce((n,item)=>n+item.bytes,0))
const relations=computed(()=>plan.value?.relations.filter(r=>chosen.value.has(r.sourcePath)&&chosen.value.has(r.targetPath))||[])
const includedRelations=computed(()=>new Set(relations.value.map(r=>r.id)))
const warnings=computed(()=>[...plan.value?.warnings||[],...included.value.flatMap(f=>f.links.filter(link=>!chosen.value.has(link)).map(link=>f.path+' 引用的 '+link+' 未包含'))])
const size=(n:number)=>n<1024?n+' B':n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB'
const unsaved=ref<string[]>([])
const dirty=(path:string)=>unsaved.value.some(p=>sameWorkspacePath(p,props.root+'/'+path))
const carrySession=ref(false),sharedCount=ref(0)
const sessionTabs=computed(()=>projectReadingTabs(props.root,selected.value,store.tabs).filter(tab=>!dirty(tab.relativePath)))
watch(sessionTabs, tabs=>{ if(!tabs.length || tabs.length>MAX_SESSION_FILES) carrySession.value=false })
function captureDirty(){
  snapshotWindowDrafts()
  unsaved.value=[...dirtyDocumentPaths(),...store.tabs.filter(t=>t.isDirty).map(t=>t.path)]
}
// After a successful preview, retries can narrow the selection, never expand it.
let hasPreviewed=false
async function load(){
  if(busy.value)return
  busy.value=true;error.value='';plan.value=undefined
  try{
    captureDirty()
    const data=await invoke<Plan>('preview_project_bundle',{libraryRoot:props.root,paths:props.paths})
    selected.value=data.files.filter(f=>!f.blocked&&(!hasPreviewed||chosen.value.has(f.path))).map(f=>f.path)
    hasPreviewed=true
    query.value='';scope.value='all';page.value=1
    warningLimit.value=relationLimit.value=pageSize
    plan.value=data
  }catch(e){error.value=String(e)}finally{busy.value=false}
}
async function run(){
  if(!plan.value||busy.value)return
  busy.value=true;error.value=''
  const done=beginWindowSave('save')
  try{
    const dir=await open({directory:true,multiple:false,title:'选择交接项目的存放目录'})
    if(!dir||store.libraryPath!==props.root)return
    captureDirty()
    const tabs=sessionTabs.value
    const active=store.tabs.find(tab=>tab.id===store.activeTabId)?.path
    const session=carrySession.value && tabs.length
      ?projectReadingSession(tabs,active,captureWorkspaceViewStates(tabs.map(tab=>tab.path)))
      :undefined
    const onProgress=new Channel<[number,number]>()
    onProgress.onmessage=value=>{progress.value=value}
    output.value=await invoke<string>('export_project_bundle',{onProgress,libraryRoot:props.root,paths:props.paths,selected:selected.value,fingerprint:plan.value.fingerprint,destination:dir,session})
    sharedCount.value=session?.files.length||0
  }catch(e){error.value=String(e)}finally{progress.value=undefined;done();busy.value=false}
}
async function reveal(){
  if(!output.value || busy.value)return
  busy.value=true;error.value=''
  try{
    const {revealItemInDir}=await import('@tauri-apps/plugin-opener')
    await revealItemInDir(output.value)
  }catch{
    error.value='项目已保存。无法打开文件夹，请复制上方路径前往。'
  }finally{busy.value=false}
}
onMounted(load)
</script>
<style scoped>
.bundle{display:grid;gap:12px;overflow-wrap:anywhere;max-height:72vh;overflow:auto}
.bundle-output{user-select:all}
.files{max-height:36vh;overflow:auto;margin:8px 0}
label,.actions{display:flex;align-items:center;gap:10px;padding:6px}
label:hover{background:rgba(var(--theme-primary-rgb),.08)}
span{flex:1}small{color:var(--theme-text-secondary)}
p{margin:4px;font-size:13px}details{margin:6px 0}summary{cursor:pointer}
.detached{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;padding:6px 0}
.detached small{color:inherit}
.filter-row{display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap}
.file-row{display:flex;align-items:center;gap:4px}
.file-row label{flex:1;min-width:0}
.origin-list{width:min(330px,72vw);overflow-wrap:anywhere;max-height:34vh;overflow:auto}
.filter-row .scope{width:152px;max-width:100%}
.filter-row .n-input{flex:1;min-width:160px}
.status{flex:1 0 160px;min-width:0;font-size:12px}
.status progress{display:block;width:100%;height:6px;accent-color:var(--theme-primary)}
.actions{flex-wrap:wrap;justify-content:flex-end;position:sticky;bottom:0;background:var(--theme-card)}
</style>
