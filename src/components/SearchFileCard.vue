<template>
  <article @keydown="onPreviewKey" class="search-file-card knowledge-result-group" :data-search-key="searchMatchKey(first)" :class="{ 'is-search-selected': selectedKey === searchMatchKey(first) }" :aria-label="pathLabel">
    <div class="search-file-heading"><button type="button" class="knowledge-result-open search-file-title" :aria-label="`打开 ${file.title}`" @click="$emit('open', first)"><FileText :size="16" aria-hidden="true"/><strong><SearchHighlight :text="file.title" :query="query"/></strong></button>
      <small v-if="first.draft" class="draft-label">未保存</small>
      <button v-if="quickView" type="button" class="result-peek" :aria-label="`预览 ${file.title}（空格）`" aria-keyshortcuts="Space" @click="emit('preview', first)"><Eye :size="16" /></button>
      <button v-if="referenceAllowed && previewable" type="button" class="knowledge-preview-button" :aria-label="`在侧边参考 ${file.title}`" @click="$emit('reference', first)"><PanelRightOpen :size="16" aria-hidden="true" /></button></div>
    <small v-if="folderLabel" class="search-file-path" :title="file.path">{{ folderLabel }}</small>
    <div class="search-hit-line">
    <button type="button" class="knowledge-result-open search-match-open search-file-snippet" :aria-label="matchLabel(first)" @click="emit('open', first)">
      <span>{{ matchLabel(first) }}</span>
      <SearchHighlight v-if="snippet" :text="snippet" :query="query"/>
    </button>
    <WorkspaceHelp v-if="file.mayHaveMoreMatches && !first.draft" label="匹配位置说明" text="已列出部分位置，不代表文件内全部出现次数。" />
    </div>
    <details v-if="file.matches.length > 1" :open="extraOpen" class="search-more-matches" @toggle="extraOpen = ($event.target as HTMLDetailsElement).open"><summary>其他 {{ file.matches.length - 1 }} 处命中</summary><div v-if="extraOpen || file.matches.length <= 3" class="search-file-matches"><div v-for="match in file.matches.slice(1)" :key="searchMatchKey(match)" class="knowledge-search-result" :data-search-key="searchMatchKey(match)" :class="{ 'is-search-selected': selectedKey === searchMatchKey(match) }"><button type="button" class="knowledge-result-open search-match-open" @click="$emit('open', match)">{{ matchLabel(match) }}</button><button v-if="referenceAllowed && previewable" type="button" class="knowledge-preview-button" @click="$emit('reference', match)">参考此处</button></div></div></details>
    <details v-if="file.matches.some(match => match.context.length > 24 && match.context && !['tag', 'title'].includes(match.matchKind))" class="knowledge-result-summary" @toggle="summaryOpen = ($event.target as HTMLDetailsElement).open"><summary :aria-label="`查看 ${file.title} 的命中摘要`">查看命中摘要</summary><template v-if="summaryOpen"><div v-for="match in file.matches.filter(match => match.context && !['tag','title'].includes(match.matchKind))" :key="searchMatchKey(match)"><small>{{ matchLabel(match) }}</small><p><SearchHighlight :text="match.context" :query="query"/></p></div><WorkspaceHelp label="说明：搜索摘要，非全文；打开文件查看完整内" text="搜索摘要，非全文；打开文件查看完整内容。" /></template></details>

    <slot/>
  </article>
</template>
<script setup lang="ts">
import WorkspaceHelp from './workspace/WorkspaceHelp.vue'
import { computed, ref, watch } from 'vue'
import { FileText, Eye, PanelRightOpen } from 'lucide-vue-next'
import { searchQueryNeedle } from '../utils/searchQuery'
import SearchHighlight from './SearchHighlight.vue'
import type { SearchFile, SearchMatch } from '../services/searchPages'
import { searchMatchKey } from '../utils/searchResultGroups'
import { searchResultPath } from '../utils/searchResultPath'
const props = defineProps<{ file: SearchFile; query: string; libraryRoot?: string; selectedKey?: string; referenceAllowed?: boolean; quickView?: boolean }>()
const emit = defineEmits<{ open: [match: SearchMatch]; reference: [match: SearchMatch]; preview: [match: SearchMatch] }>()
function onPreviewKey(event: KeyboardEvent) {
  if (!props.quickView || event.key !== ' ' || event.isComposing || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
  const target = event.target as HTMLElement
  if (!target.matches('.knowledge-result-open')) return
  event.preventDefault()
  event.stopPropagation()
  if (event.repeat) return
  const buttons = (event.currentTarget as HTMLElement).querySelectorAll('.search-match-open')
  const index = Array.prototype.indexOf.call(buttons, target)
  emit('preview', props.file.matches[Math.max(0, index)])
}
const first = computed(() => props.file.matches[0])
const snippet = computed(() => {
  const context = props.file.matches.find(match => !['title','tag'].includes(match.matchKind))?.context || ''
  const index = context.toLowerCase().indexOf(searchQueryNeedle(props.query, context))
  return index > 6 ? '…' + context.slice(index - 5) : context
})
const pathLabel = computed(() => searchResultPath(props.file.path, props.file.libraryRoot || props.libraryRoot || ''))
const folderLabel = computed(() => [
  props.file.libraryName, ...pathLabel.value.split(/[\\/]/).slice(0, -1),
].filter(Boolean).join(' / '))
const previewable = computed(() => ['markdown','plain-text','pdf'].includes(first.value.objectType))
const extraOpen = ref(false), summaryOpen = ref(false)
watch(() => props.selectedKey, key => { if (props.file.matches.slice(1).some(match => searchMatchKey(match) === key)) extraOpen.value = true }, { immediate:true })
const labels: Record<string,string> = { title:'文件名匹配', body:'正文片段', tag:'标签', annotation:'批注', ocr:'OCR', object:'对象', notes:'备注', 'slide-title':'幻灯片标题', related:'附属内容' }
const matchLabel = (match: SearchMatch) => match.workbookCell && match.locatorObjectId
  ? match.workbookCell.address + ' · ' + match.locatorObjectId
  : match.sourceHit ? match.sourceHit.jsonPath || '第 ' + match.sourceHit.line + ' 行'
  : match.locationLabel || (match.page ? `${match.objectType === 'pptx' ? '幻灯片' : '第'} ${match.page}${match.objectType === 'pptx' ? '' : ' 页'}${match.annotationId ? ' · 批注' : ''}` : labels[match.matchKind] || '匹配位置')
</script>
<style scoped>
article.search-file-card{container-type:inline-size}

.search-file-card{min-width:0;padding:10px;border:var(--theme-border);border-radius:var(--theme-radius-sm);background:rgba(var(--theme-primary-rgb),.025);color:var(--theme-text);overflow-wrap:anywhere}.search-file-heading{display:flex;justify-content:space-between;gap:6px;align-items:center;flex-wrap:wrap}.search-file-title{display:flex;align-items:center;gap:6px;flex:1;min-width:100px;border:0;background:transparent;color:inherit;padding:0;text-align:left;font:inherit;cursor:pointer}.search-file-title svg{flex-shrink:0}.search-file-title strong{overflow-wrap:anywhere}.search-file-path{display:block;color:var(--theme-text-secondary);font-size:var(--text-compact);margin-top:3px;white-space:normal}.search-file-snippet{margin:5px 0;color:var(--theme-text-secondary);font-size:var(--text-compact);line-height:1.55;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.search-file-matches{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.knowledge-search-result{display:inline-flex;align-items:center;gap:3px;max-width:100%;border-radius:var(--theme-radius-sm)}.search-match-open,.knowledge-preview-button{padding:4px 7px;border:var(--theme-border);border-radius:var(--theme-radius-sm);color:var(--theme-primary);background:var(--theme-surface);font:inherit;font-size:var(--text-compact);cursor:pointer;text-align:left;overflow-wrap:anywhere}.search-match-reference{border:0;background:transparent}.search-file-card.is-search-selected,.knowledge-search-result.is-search-selected{box-shadow:inset 3px 0 var(--theme-primary);background:rgba(var(--theme-primary-rgb),.065)}button:focus-visible,summary:focus-visible{outline:2px solid var(--theme-primary);outline-offset:2px}summary{cursor:pointer;color:var(--theme-primary);padding:4px 0}.search-more-matches,.knowledge-result-summary,.search-file-limit{font-size:var(--text-compact);color:var(--theme-text-secondary)}.knowledge-result-summary p{white-space:pre-wrap;user-select:text;margin:3px 0 8px}.search-file-limit{display:block;margin-top:5px}
.search-match-open { max-width:100%; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.result-peek { display:grid; place-items:center; width:27px; height:27px; border:none; background:transparent; color:var(--theme-primary); border-radius:var(--theme-radius-sm); cursor:pointer; }
.result-peek:hover { background:rgba(var(--theme-primary-rgb),.12); }
article.search-file-card { padding: 7px 9px; display: grid; gap: 3px; }
.search-file-card .search-file-heading { display: flex; align-items: center; gap: 3px; }
.search-file-heading .search-file-title { flex: 1; min-width: 0; }
.search-file-title strong { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.search-file-heading .knowledge-preview-button, .search-file-heading .result-peek {
  width: 27px; height: 27px; flex: none; display: grid; place-items: center; padding: 0; border: 0;
}
.draft-label { white-space: nowrap; color: var(--theme-primary); font-size: 11px; }
.search-hit-line { display:flex; align-items:center; gap:3px; min-width:0; }
.search-file-card .search-file-snippet {
  min-width:0; flex:1;
  display: block; max-width: 100%; margin: 0; border: none; padding: 0; background: transparent; line-height: 1.6;
  color: var(--theme-text-secondary); text-align: left; font-size: var(--text-compact); white-space: nowrap; text-overflow: ellipsis;
}
.search-file-snippet > span:first-child { color: var(--theme-primary); margin-right: 6px; }
.search-file-card .search-file-path { margin: 0; font-size: 11px; }
</style>
