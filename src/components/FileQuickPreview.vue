<template>
  <n-modal :show="true" :auto-focus="false" @update:show="show => { if (!show) emit('close',path) }">
    <!-- vueuc FocusTrap looks for a DIV immediately inside the modal. -->
    <div ref="panel" class="quick-preview" :data-swipe="swipe" role="dialog" aria-modal="true" aria-label="文件预览" tabindex="-1">
      <header>
        <Eye :size="19" />
        <div class="identity">
          <strong :key="path">{{ name }}</strong>
          <small>{{ directory }}<template v-if="search"> · 搜索结果</template><template v-if="details"> · {{ details }}</template></small>
        </div>
        <n-button quaternary circle aria-label="关闭预览" @click="emit('close',path)"><X :size="18" /></n-button>
      </header>
      <div :key="path" class="preview-content" :aria-busy="loading">
        <div v-if="loading" class="center preview-pending"><n-spin size="small" /></div>
        <div v-else-if="error" class="center" role="status">
          {{ error }}<n-button v-if="retryable" size="small" @click="revision++">重试</n-button>
        </div>
        <img v-else-if="image" :src="image" :alt="name" decoding="async" @error="imageFailed" />
        <table v-else-if="rows.length">
          <tbody><tr v-for="(row, i) in rows" :key="i">
            <td v-for="(cell,j) in row" :key="j"><SearchHighlight v-if="search && cell" :text="cell" :query="search.query"/><template v-else>{{ cell }}</template></td>
          </tr></tbody>
        </table>
        <pre v-else-if="text" :class="{note: format?.id === 'markdown'}"><SearchHighlight v-if="search" :text="text" :query="search.query"/><template v-else>{{ readableText }}</template></pre>
        <div v-else class="center">文件内容为空</div>
      </div>
      <footer>
        <n-button size="small" quaternary circle aria-label="上一个文件" :disabled="index===0" @click="step(-1)"><ChevronLeft :size="17" /></n-button>
        <small aria-live="polite" aria-atomic="true" class="preview-position">{{ index+1 }} / {{ paths.length }}</small>
        <n-button size="small" quaternary circle aria-label="下一个文件" :disabled="index===paths.length-1" @click="step(1)"><ChevronRight :size="17" /></n-button>
        <div class="actions">
          <n-button size="small" :type="picked ? 'primary' : 'default'" secondary :aria-pressed="picked" @click="emit('collect',path)">
            <template #icon><component :is="picked ? Check : ListPlus" :size="16" /></template>{{ picked ? '已加入临时集合' : '加入临时集合' }}
          </n-button>
          <n-button type="primary" size="small" @click="emit('open',path)">打开</n-button>
        </div>
      </footer>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { readableMarkdownLinks } from '../utils/inlineFileLinks'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { NModal, NButton, NSpin } from 'naive-ui'
import { Eye, X, ChevronLeft, ChevronRight, Check, ListPlus } from 'lucide-vue-next'
import { convertFileSrc } from '@tauri-apps/api/core'
import { invoke } from '../services/tauriRuntime'
import { useAppStore } from '../store/app'
import { dirtyDocumentPaths, windowReferenceDrafts } from '../services/windowDrafts'
import { findFileFormat } from '../config/fileFormats'
import { sameWorkspacePath, toCollectionRelativePath } from '../utils/savedCollections'
import type { SearchMatch } from '../services/searchPages'
import SearchHighlight from './SearchHighlight.vue'
import { searchQueryNeedle } from '../utils/searchQuery'
import { filePicks } from '../services/filePicks'

const props = defineProps<{ root:string; paths:string[]; start:number; search?: { query:string; matches:Map<string, SearchMatch> } }>()
const emit = defineEmits<{ close:[path:string]; open:[path:string]; collect:[path:string] }>()
const store = useAppStore()
const panel = ref<HTMLElement>()
const index = ref(props.start)
const path = computed(() => props.paths[index.value])
const name = computed(() => path.value.split(/[\\/]/).pop())
const directory = computed(() => toCollectionRelativePath(props.root,path.value).split('/').slice(0,-1).join(' / ') || '资料库根目录')
const format = computed(() => findFileFormat(path.value))
const picked = computed(() => filePicks(props.root).temporary.some(p => sameWorkspacePath(p,path.value)))
const revision = ref(0)
const text = ref(''), image = ref(''), error = ref(''), details = ref('')
const readableText = computed(() => format.value?.id === 'markdown' ? readableMarkdownLinks(text.value) : text.value)

const rows = ref<string[][]>([])
const loading = ref(true), retryable = ref(false)

const swipe = ref<'next' | 'previous' | 'idle'>('idle')
let lastStep = -Infinity
let repeating = false
function step(delta:number, held = false) {
  const next = Math.max(0,Math.min(props.paths.length-1,index.value+delta))
  if (next === index.value) return
  const now = performance.now()
  repeating = held || now - lastStep < 100
  lastStep = now
  swipe.value = delta > 0 ? 'next' : 'previous'
  index.value = next
  if (props.search) panel.value?.focus({ preventScroll: true })
}
// The first arrow can arrive before the modal finishes entering. Keep it out of
// the tree so closing the preview leaves the original selection intact.
watch(panel, el => el?.focus({preventScroll:true}), {flush:'post'})
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
function onKey(event:KeyboardEvent) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  const target = event.target as Element
  if (target.closest('textarea,input,[contenteditable=true]')) return
  const arrow = ['ArrowDown','ArrowRight','ArrowUp','ArrowLeft'].includes(event.key)
  const activate = !target.closest('button') && (event.key === ' ' || event.key === 'Enter')
  if (!arrow && !activate && event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  if (arrow) {
    step(['ArrowDown','ArrowRight'].includes(event.key) ? 1 : -1, event.repeat)
  } else if (!event.repeat) {
    if (event.key === 'Enter') emit('open',path.value)
    else emit('close',path.value)
  }
}
function imageFailed(event:Event) {
  if ((event.target as HTMLImageElement).getAttribute('src') !== image.value) return
  error.value = '图片加载失败'
  retryable.value = true
}

watch([path,revision], ([file],_,onCleanup) => {
  const root = props.root
  const type = format.value
  const hit = props.search?.matches.get(file)
  let cancelled = false
  const stale = () => cancelled || store.libraryPath !== root || file !== path.value
  loading.value = true
  text.value = image.value = error.value = details.value = ''
  rows.value = []
  retryable.value = false
  const readPreview = async () => {
    if (stale()) return
    const args = { libraryRoot:root, path:file }
    try {
      const matches = (p:string) => sameWorkspacePath(p,file)
      const tab = store.tabs.find(t=>matches(t.path))
      const live = windowReferenceDrafts().find(t=>matches(t.path))
      if (tab?.isDirty || live || dirtyDocumentPaths().some(matches)) {
        const draft = live?.content ?? (tab?.isDirty ? tab.content : undefined)
        if (draft === undefined || type?.adapters.reader !== 'text') {
          error.value = '有未保存的修改，请打开查看最新内容'
        } else {
          text.value = draft.slice(0,32768)
          details.value = draft.length>32768 ? '未保存草稿 · 节选' : '未保存草稿'
        }
      } else if (hit && ['markdown','plain-text','pdf'].includes(type?.id || '')) {
        const content = await invoke<{text:string;label:string;truncated:boolean;matchFound:boolean}>('preview_search_document', {
          ...args, query: searchQueryNeedle(props.search!.query, hit.context), page:hit.page ?? null,
          annotationId:hit.annotationId ?? null, matchKind:hit.matchKind,
        })
        if (stale()) return
        text.value = content.text
        details.value = content.label + (content.truncated ? ' · 节选' : '')
      } else if (type?.adapters.reader === 'text') {
        const result = await invoke<{content:string;eof:boolean}>('read_text_document_range',{
          ...args,formatId:type.id,offset:0,length:32768,
          ...(tab?.textReadEncoding ? {readOptions:{encoding:tab.textReadEncoding}} : {}),
        })
        if (stale()) return
        text.value = result.content
        details.value = type.label + (result.eof ? '' : ' · 节选')
      } else if (type?.id === 'raster-image') {
        const info = await invoke<{path:string;size:number}>('inspect_media_file',args)
        if (stale()) return
        if (info.size > 24*1024*1024) error.value = '图片较大，请打开查看'
        else image.value = convertFileSrc(info.path)
      } else if (type?.id === 'table' || type?.id === 'workbook') {
        const info = await invoke<{size:number}>('get_file_stats',args)
        if (stale()) return
        if (info.size>4*1024*1024) { error.value = '表格较大，请打开查看'; return }
        const cell = (value:string) => value.length > 160 ? value.slice(0,160)+'…' : value
        if (type.id === 'table') {
          const data = await invoke<{headers:string[];rows:string[][]}>('read_table_file',args)
          if (stale()) return
          rows.value = [data.headers,...data.rows.slice(0,30)].map(row=>row.slice(0,12).map(cell))
          details.value = data.rows.length+' 行 · '+data.headers.length+' 列'+(data.rows.length>30||data.headers.length>12?' · 节选':'')
        } else {
          const book = await invoke<{sheets:string[]}>('read_workbook_file',args)
          if (stale() || !book.sheets.length) return
          const sheet = hit?.locatorObjectId && book.sheets.includes(hit.locatorObjectId) ? hit.locatorObjectId : book.sheets[0]
          const address = /^([A-Z]+)([1-9]\d*)$/.exec(hit?.workbookCell?.address || '')
          const rowOffset = address ? Math.max(0, Number(address[2]) - 4) : 0
          const column = address ? Array.from(address[1]).reduce((n, c) => n * 26 + c.charCodeAt(0) - 64,0) - 1 : 0
          const firstColumn = Math.max(0, column - 3)
          const data = await invoke<{rows:({value:string}|null)[][];totalRows:number;totalColumns:number}>('read_workbook_sheet',{...args,sheet,rowOffset,rowLimit:30})
          if (stale()) return
          rows.value = data.rows.slice(0,30).map(row=>row.slice(firstColumn,firstColumn+12).map(c=>cell(c?.value ?? '')))
          details.value = sheet + (address ? ' · ' + address[0] : '') + (data.totalRows>30||data.totalColumns>12?' · 节选':'')
        }
      } else if (hit?.context) {
        text.value = hit.context
        details.value = '搜索摘要'
      } else error.value = '请打开文件查看内容'
    } catch {
      if (stale()) return
      error.value = '暂时无法预览，请检查文件是否可用'
      retryable.value = true
    } finally {
      if (!stale()) loading.value = false
    }
  }
  // Only debounce bursts. Opening a single file or retrying should not wait.
  const timer = repeating ? setTimeout(readPreview, 70) : undefined
  repeating = false
  if (!timer) void readPreview()
  onCleanup(()=>{cancelled=true;clearTimeout(timer)})
},{immediate:true})
</script>

<style scoped>
.quick-preview { width:min(760px,94vw); height:min(620px,82vh); background:var(--theme-bg); color:var(--theme-text); border:var(--theme-border); border-radius:var(--theme-radius); box-shadow:var(--theme-shadow); display:flex; flex-direction:column; outline:none; overflow:hidden; }
header,footer,.actions { display:flex; align-items:center; gap:8px; }
header,footer { padding:10px 14px; flex-wrap:wrap; }
header>svg { color:var(--theme-primary); }
.identity { flex:1; min-width:0; }
.identity>* { display:block; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
small { color:var(--theme-text-secondary); font-size:var(--text-compact,12px); }
.actions { margin-left:auto; }
.preview-position { font-variant-numeric:tabular-nums; }
.preview-content { flex:1; min-height:0; overflow:auto; border-block:var(--theme-border); background:rgba(var(--theme-primary-rgb),.035); }
pre { margin:0; padding:18px 22px; white-space:pre-wrap; overflow-wrap:anywhere; font-size:14px; line-height:1.65; }
pre.note { font-family:inherit; font-size:16px; line-height:1.85; }
img { display:block; object-fit:contain; width:100%; height:100%; }
.center { min-height:100%; display:flex; flex-direction:column; gap:10px; align-items:center; justify-content:center; color:var(--theme-text-secondary); }
table { width:100%; border-spacing:0; font-size:13px; }
td { min-width:86px; max-width:260px; overflow-wrap:anywhere; padding:7px 10px; border-right:var(--theme-border); border-bottom:var(--theme-border); }
tr:first-child td { position:sticky; top:0; background:var(--theme-bg); color:var(--theme-primary); font-weight:600; }
</style>
