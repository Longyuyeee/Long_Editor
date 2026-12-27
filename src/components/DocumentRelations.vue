<template>
  <section class="document-relations">
    <div v-for="group in groups" :key="group.label" class="direction">
      <div class="heading">{{ group.label }}<small>{{ group.items.length }}</small></div>
      <div v-for="item in group.items" :key="item.path" class="entry">
        <button class="peer" @click="emit('open',item.path)">
          <FileText :size="15"/><span>{{ leaf(item.path) }}<small>{{ parent(item.path) }}</small></span>
        </button>
        <button class="count" :aria-expanded="expanded===item" @click="expanded=expanded===item?null:item">{{ item.hits.length }} 处 <ChevronDown :size="12"/></button>
        <template v-if="expanded===item">
          <div class="location" v-for="(hit,i) in item.hits" :key="i">
            <button @click="emit('locate',hit.source,hit.target,i,false)">第 {{ hit.line }} 行 · {{ hit.text }}</button>
            <button v-if="hit.quote&&hit.source===path" @click="emit('locate',hit.source,hit.target,i,true)">核对来源</button>
          </div>
        </template>
      </div>
    </div>
    <button v-if="failed" @click="refresh">反向引用读取失败，重试</button>
    <small v-else-if="loading" role="status">正在查找引用…</small>
  </section>
</template>
<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue'
import {FileText,ChevronDown} from 'lucide-vue-next'
import {invoke} from '../services/tauriRuntime'
import {useAppStore} from '../store/app'
import {inlineFileLinks} from '../utils/inlineFileLinks'
import {localMarkdownLink} from '../utils/localMarkdownLinks'
import {sameWorkspacePath,toCollectionRelativePath} from '../utils/savedCollections'
import {belongsToLibrary} from '../utils/workSessions'
import {fileStylePathKey} from '../utils/fileDisplayStyles'
import {onFileRelationsChanged} from '../services/fileRelations'
type Hit={source:string;target:string;line:number;text:string;quote?:boolean}
type Group={path:string;hits:Hit[]}
const props=defineProps<{path:string;root:string;note?:string}>()
const emit=defineEmits<{open:[path:string];locate:[source:string,target:string,index:number,review:boolean]}>()
const store=useAppStore()
const incoming=shallowRef<Hit[]>([]),outgoing=shallowRef<Hit[]>([]),expanded=shallowRef<Group|null>(null)
const failed=ref(false),loading=ref(false)
const leaf=(path:string)=>path.split(/[\\/]/).pop()
const parent=(path:string)=>toCollectionRelativePath(props.root,path).split('/').slice(0,-1).join(' / ')||'资料库根目录'
function collect(hits:Hit[],key:'source'|'target'){
  const items=new Map<string,Group>()
  for(const hit of hits){
    const path=hit[key],id=fileStylePathKey(path)
    if(!items.has(id))items.set(id,{path,hits:[]})
    items.get(id)!.hits.push(hit)
  }
  return [...items.values()]
}
const groups=computed(()=>[{label:'相关资料',items:collect(outgoing.value,'target')},{label:'被哪些文件引用',items:collect(incoming.value,'source')}])
function links(source:string,content:string){
  const hits:Hit[]=[]
  let cursor=0,line=1
  for(const link of inlineFileLinks(content)){
    const local=localMarkdownLink(source,link.href)
    if(!local?.path||link.start<0||!belongsToLibrary(props.root,local.path)||sameWorkspacePath(source,local.path))continue
    line+=content.slice(cursor,link.start).split('\n').length-1;cursor=link.start
    hits.push({source,target:local.path,line,text:content.slice(link.start,link.end).split('](')[0].slice(1,95),quote:local.fragment.startsWith('le1-')})
  }
  return hits
}
let generation=0
async function refresh(){
  const ticket=++generation,{path,root}=props
  failed.value=false;loading.value=true;incoming.value=[]
  try{
    const graph=await invoke<{relations:{direction:string;source:{path:string};evidence:{line:number;context:string;syntax:string}[]}[]}>('get_graph_relation_context',{libraryRoot:root,path})
    if(ticket!==generation)return
    const drafts=store.tabs.filter(t=>t.isDirty&&t.content!==undefined&&/\.(?:md|markdown)$/i.test(t.path)&&belongsToLibrary(root,t.path))
    const hits=drafts.flatMap(t=>links(t.path,t.content!).filter(h=>sameWorkspacePath(h.target,path)))
    for(const rel of graph.relations){
      if(rel.direction!=='incoming'||drafts.some(t=>sameWorkspacePath(t.path,rel.source.path)))continue
      for(const item of rel.evidence)if(item.syntax==='Markdown')hits.push({source:rel.source.path,target:path,line:item.line,text:item.context.split('](')[0]})
    }
    incoming.value=hits
  }catch{if(ticket===generation)failed.value=true}
  finally{if(ticket===generation)loading.value=false}
}
watch(()=>[props.path,props.root],refresh,{immediate:true})
watch(()=>[props.path,props.note],(_,old,cleanup)=>{
  const update=()=>{outgoing.value=links(props.path,props.note||'');expanded.value=null}
  if(!old||old[0]!==props.path)update()
  else{const timer=setTimeout(update,220);cleanup(()=>clearTimeout(timer))}
},{immediate:true})
const stop=onFileRelationsChanged(root=>{if(sameWorkspacePath(root,props.root))void refresh()})
onBeforeUnmount(()=>{++generation;stop()})
defineExpose({refresh})
</script>
<style scoped>
.document-relations,.direction{display:grid;min-width:0;gap:6px;grid-template-columns:minmax(0,1fr)}
.heading,.entry,.peer,.count,.location{display:flex;align-items:center;gap:6px}
.heading{font-size:13px;font-weight:600;justify-content:space-between}
.entry{flex-wrap:wrap}
button{cursor:pointer;border:0;background:none;color:inherit;font:inherit;text-align:left;min-width:0;padding:5px;border-radius:var(--theme-radius-sm)}
button:hover{background:rgba(var(--theme-primary-rgb),.10)}
.peer,.peer span,.location button:first-child{min-width:0;flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
small,.count,.location{display:block;font-size:12px;color:var(--theme-text-secondary)}
.location{display:flex;width:100%;padding-left:12px}
.count,.location button+button,svg{color:var(--theme-primary)}
</style>
