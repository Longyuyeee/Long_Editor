<template>
  <n-modal :show="true" preset="card" class="citation-review-dialog" title="核对来源" :style="{width:'min(540px,94vw)'}" :closable="!busy" :mask-closable="!busy" :close-on-esc="!busy" @update:show="on => {if(!on)emit('close')}">
    <section class="review">
      <strong>{{ location }}</strong>
      <span role="status">{{ status }}{{ current?.draft ? ' · 未保存草稿' : '' }}</span>
      <div class="compare">
        <div><small>引用时</small><p>{{ quote.citation.value || '（空值）' }}</p></div>
        <div><small>当前来源</small><p>{{ current ? current.value || '（空值）' : '—' }}</p></div>
      </div>
      <label v-if="relocating">请在来源中重新复制段落或值及来源，粘贴到这里
        <n-input v-model:value="replacement" placeholder="粘贴新引用" @update:value="change" />
      </label>
      <div class="actions">
        <n-button size="small" :disabled="busy" @click="emit('close')">保留原文</n-button>
        <n-button size="small" :disabled="busy" @click="relocating=true">重新定位</n-button>
        <n-button size="small" :disabled="busy" @click="check(false)">重新读取</n-button>
        <n-button size="small" type="primary" :loading="busy" :disabled="!canApply" @click="check(true)">仅更新此处</n-button>
      </div>
    </section>
  </n-modal>
</template>
<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {NModal,NButton,NInput} from 'naive-ui'
import {readCitation,compareCitation} from '../services/citationValues'
import {pastedCitation,quoteFromLink,sourceLabel,type Citation,type QuoteLink} from '../utils/projectCitation'
import {inlineFileLinks} from '../utils/inlineFileLinks'
import {useAppStore} from '../store/app'
import {toCollectionRelativePath,sameWorkspacePath} from '../utils/savedCollections'
const props=defineProps<{root:string;note:string;quote:QuoteLink;apply:(path:string,c:Citation)=>void}>()
const emit=defineEmits<{close:[]}>()
const store=useAppStore(), status=ref('正在核对…'),busy=ref(false),relocating=ref(false),replacement=ref('')
const target=ref(props.quote),current=ref<Awaited<ReturnType<typeof readCitation>>>()
const location=computed(()=>toCollectionRelativePath(props.root,target.value.path)+' / '+sourceLabel(target.value.citation.at))
const canApply=computed(()=>current.value && (!relocating.value || target.value.link.href!==props.quote.link.href) && (status.value==='值已变化'||relocating.value&&status.value==='内容一致'))
function change(text:string){
  ++seq
  busy.value=false
  target.value=props.quote
  current.value=undefined
  try{
    const md=pastedCitation(props.root,props.note,text)||text
    const links=inlineFileLinks(md), item=links.length===1&&quoteFromLink(props.note,links[0])
    if(!item)throw Error()
    toCollectionRelativePath(props.root,item.path)
    target.value=item
    void check(false)
  }catch{status.value='请粘贴从资料库复制的完整引用'}
}
let seq=0
async function check(commit:boolean){
  const ticket=++seq,item=target.value
  busy.value=true
  try{
    const result=await readCitation(props.root,item.path,item.citation,store.tabs.find(t=>sameWorkspacePath(t.path,item.path)))
    if(ticket!==seq||props.root!==store.libraryPath)return
    const same=JSON.stringify(current.value)===JSON.stringify(result)
    current.value=result
    status.value=compareCitation(item.citation,result)
    if(commit&&!same){status.value='来源再次变化，请重新读取后确认';return}
    if(commit&&canApply.value&&result){
      props.apply(item.path,{...item.citation,...result})
      emit('close')
    }
  }catch(e){
    if(ticket!==seq)return
    current.value=undefined
    status.value=String(e).match(/os error [23]\b|不存在|not found/i)?'来源文件缺失':e instanceof Error?e.message:'来源暂时不可读'
  }finally{if(ticket===seq)busy.value=false}
}
onMounted(()=>check(false))
</script>
<style scoped>
.review{display:grid;gap:12px;overflow-wrap:anywhere}
.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.compare>div{padding:12px;border:var(--theme-border);border-radius:var(--theme-radius);max-height:35vh;overflow:auto}
p{margin:4px 0;white-space:pre-wrap}
small{color:var(--theme-text-secondary)}
.actions{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}
</style>
