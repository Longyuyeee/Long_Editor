<template>
  <n-modal :show="true" :auto-focus="false" @update:show="visible => { if (!visible) emit('close') }">
    <!-- vueuc FocusTrap looks for a DIV immediately inside the modal. -->
    <div class="tab-picker" role="dialog" aria-modal="true" aria-label="已打开的文档">
      <header>
        <strong>已打开的文档</strong><small>{{ rows.length }} / {{ tabs.length }}</small>
        <button v-if="draftCount" class="draft-filter" type="button" :aria-pressed="draftsOnly"
          aria-label="只看未保存的文档" @click="toggleDrafts">未保存 {{ draftCount }}</button>
        <button aria-label="关闭文档清单" type="button" @click="emit('close')"><X :size="16" /></button>
      </header>
      <label><Search :size="16" />
        <input ref="field" v-model="filter" placeholder="搜索文件名或目录" aria-label="搜索文件名或目录"
          role="combobox" autocomplete="off" aria-expanded="true" aria-controls="tab-choices"
          :aria-activedescendant="rows[index] ? 'tab-choice-' + index : undefined" @keydown="navigate">
      </label>
      <div id="tab-choices" ref="list" role="listbox" aria-label="打开的标签">
        <button v-for="(row,i) in rows" :id="'tab-choice-' + i" :key="row.tab.id" type="button"
          role="option" :aria-selected="i === index" tabindex="-1" @click="emit('choose', row.tab)">
          <component :is="row.tab.pinned ? Pin : row.visual.icon" :size="17" :style="{ color: row.visual.color }" />
          <span><strong>{{ row.name }}<i v-if="hasDraft(row.tab)" aria-label="未保存"></i></strong>
            <small>{{ row.directory || '资料库根目录' }}</small></span>
          <small v-if="row.tab.id === active">当前</small><small v-else-if="row.tab === previous">上一份</small>
        </button>
        <p v-if="!rows.length" role="status">打开的文档中没有匹配项</p>
      </div>
      <footer><small>↑ ↓ 选择　Enter 打开</small><small v-if="previous && !draftsOnly">上一份　<kbd>Ctrl + Tab</kbd></small></footer>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { NModal } from 'naive-ui'
import { Pin, Search, X } from 'lucide-vue-next'
import type { TabInfo } from '../store/app'
import { findFileFormat } from '../config/fileFormats'
import { resolveFileTreeVisual } from '../config/fileTreeAppearance'
import { searchResultPath } from '../utils/searchResultPath'

const props = defineProps<{ tabs: TabInfo[]; active: string | null; root: string; hasDraft: (tab: TabInfo) => boolean; initialDraftsOnly?: boolean }>()
const emit = defineEmits<{ close: []; choose: [tab: TabInfo] }>()
const field = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const index = ref(0)
const filter = ref('')
const draftCount = computed(() => props.tabs.filter(props.hasDraft).length)
const draftsOnly = ref(!!props.initialDraftsOnly && draftCount.value > 0)
watch(draftCount, count => { if (!count) draftsOnly.value = false })
function toggleDrafts() {
  draftsOnly.value = !draftsOnly.value
  field.value?.focus({ preventScroll: true })
}
const previous = computed(() => props.tabs.find(tab => tab.id !== props.active))
const entries = computed(() => props.tabs.map(tab => {
  const path = searchResultPath(tab.path, props.root)
  const parts = path.split('/')
  const name = parts.pop() || tab.title
  const directory = parts.join(' / ')
  const visual = resolveFileTreeVisual(findFileFormat(tab.path)?.id)
  return { tab, name, directory, visual, text: (path + ' ' + tab.title).toLowerCase() }
}))
const rows = computed(() => {
  const terms = filter.value.toLowerCase().replace(/\\/g,'/').trim().split(/\s+/)
  return entries.value.filter(row => (!draftsOnly.value || props.hasDraft(row.tab)) && terms.every(term => row.text.includes(term)))
})
function reveal() {
  const box = list.value
  const item = box?.children[index.value] as HTMLElement | undefined
  if (!box || !item) return
  const top = item.offsetTop
  if (top < box.scrollTop) box.scrollTop = top
  else if (top + item.offsetHeight > box.scrollTop + box.clientHeight)
    box.scrollTop = top + item.offsetHeight - box.clientHeight
}
watch(field, input => input?.focus({preventScroll:true}), {flush:'post'})
watch(rows, items => {
  const initial = filter.value.trim() || draftsOnly.value ? 0 : items.findIndex(row => row.tab === previous.value)
  index.value = Math.max(0, initial)
  void nextTick(reveal)
}, {immediate:true})
function navigate(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return
  if (!['ArrowUp','ArrowDown','Enter'].includes(e.key)) return
  e.preventDefault()
  e.stopPropagation()
  if (!rows.value.length) return
  if (e.key === 'Enter') { if (!e.repeat) emit('choose',rows.value[index.value].tab); return }
  index.value = (index.value + rows.value.length + (e.key === 'ArrowUp' ? -1 : 1)) % rows.value.length
  void nextTick(reveal)
}
</script>

<style scoped>
.tab-picker { display:flex; flex-direction:column; width:min(504px,94vw); max-height:min(520px,86vh); color:var(--theme-text); background:var(--theme-surface); border:var(--theme-border); border-radius:var(--theme-radius); box-shadow:var(--workspace-shadow); overflow:hidden; }
header,footer,label,button { display:flex; align-items:center; gap:10px; }
header { padding:10px 14px; flex-wrap:wrap; }
footer { padding:10px 16px; justify-content:space-between; flex-wrap:wrap; border-top:var(--theme-border); }
small,p { color:var(--theme-text-secondary); font-size:var(--text-compact); }
p { text-align:center; }
button,input { cursor:pointer; padding:6px; border:none; background:transparent; font:inherit; color:inherit; border-radius:var(--theme-radius-sm); }
header button:last-child { margin-left:auto; }
header .draft-filter {
  display:inline-flex; gap:6px; padding:4px 10px; font-size:var(--text-compact);
  border:var(--theme-border); border-radius:var(--theme-radius); color:var(--theme-text-secondary);
}
header .draft-filter::before { content:''; width:7px; height:7px; background:var(--theme-primary); border-radius:50%; }
header .draft-filter[aria-pressed=true] { background:rgba(var(--theme-primary-rgb),.12); color:var(--theme-primary); border-color:currentColor; }
button:hover { background:rgba(var(--theme-primary-rgb),.08); }
label { margin:0 14px 8px; padding:4px 12px; border:var(--theme-border); background:var(--theme-bg); border-radius:var(--theme-radius-sm); }
label:focus-within { border-color:var(--theme-primary); box-shadow:0 0 0 1px var(--theme-primary); }
input { width:100%; min-width:0; outline:none; cursor:text; }
[role=listbox] { overflow:auto; position:relative; min-height:0; padding:2px 10px 10px; }
[role=option] { text-align:left; padding:9px 12px; width:100%; }
[role=option] span { display:grid; min-width:0; flex:1; overflow-wrap:anywhere; }
[role=option] > small, [aria-selected=true] { color:var(--theme-primary); }
[aria-selected=true] { background:rgba(var(--theme-primary-rgb),.12); }
i { display:inline-block; width:7px; height:7px; background:var(--theme-primary); border-radius:50%; margin-left:7px; }
kbd { padding:1px 5px; border:var(--theme-border); border-radius:4px; }
</style>
