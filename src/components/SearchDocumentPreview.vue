<template>
  <aside ref="panel" class="search-document-preview pinned" role="region" aria-label="参考资料（只读）" tabindex="-1" @keydown.esc.stop.prevent="$emit('close')">
    <header>
      <div class="reference-source">
        <small>参考 · 只读</small>
        <strong :title="result.path">{{ result.title }}</strong>
        <small v-if="relativePath !== result.title || result.page">
          <template v-if="relativePath !== result.title">{{ relativePath }}</template>
          <template v-if="result.page">{{ relativePath !== result.title ? ' · ' : '' }}第 {{ result.page }} 页</template>
        </small>
      </div>
      <button type="button" class="reference-close" aria-label="关闭参考" @click="$emit('close')">×</button>
      <div class="reference-toolbar"><button type="button" :disabled="loading" @click="refresh">刷新参考</button><button type="button" class="reference-return" @click="$emit('returnToEditor')">返回编辑</button><n-dropdown v-if="repairSource" trigger="click" :options="[{ label: '核对来源…', key: 'check' }]" @select="repairing = { path: result.path, page: result.page, annotationId: result.annotationId }"><button type="button" aria-label="参考来源操作">•••</button></n-dropdown><button type="button" aria-label="取消参考来源" @click="$emit('clearSource')">取消来源</button></div>
    </header>
    <div class="preview-state" aria-live="polite">
      <span v-if="loading">正在读取内容…</span>
      <template v-else-if="error"><p>{{ error }}</p><button type="button" @click="load">重试</button></template>
      <template v-else-if="preview"><span>{{ preview.label }}</span><p v-if="!preview.matchFound">这段内容中没有找到当前关键词，展示开头内容。</p><p v-if="preview.truncated">已展示部分内容，打开文件可查看完整内容。</p></template>
    </div>
    <div v-if="preview && !loading && !error" ref="previewText" class="preview-text" @pointerup="captureSelection" @keyup="captureSelection"><SearchHighlight :text="preview.text || '此处暂无可预览的文字。'" :query="query" /></div>
    <div v-if="preview && !loading && !error" class="excerpt-actions" :class="{ 'no-target': !insertTarget }">
      <button type="button" :disabled="!selectedText || !insertTarget || copying || !!unavailable" @pointerdown.prevent @click="insertExcerpt">{{ insertTarget ? `插入到 ${insertTarget}` : '打开可编辑 Markdown 笔记后可插入' }}</button>
      <button type="button" :disabled="!selectedText || copying || !!unavailable" @pointerdown.prevent @click="copyExcerpt" aria-label="复制选中文字及来源">复制<span class="copy-detail">选中文字</span>及来源</button>
      <small role="status">{{ copyStatus || unavailable || (selectedText ? `已选 ${selectedText.length} 字` : insertTarget ? '先在笔记中点击插入位置，再选择参考文字；也可直接复制摘录。' : '先在参考内容中选择需要摘录的文字') }}</small>
    </div>
    <ReferenceRepairDialog v-if="repairing && repairSource" :library-root="libraryRoot" :source="repairing" effect="只更新这份只读参考的来源，不改动笔记、原文件和其他引用。" :commit="repairPinned" @close="repairing = null" @open="repairing = null; $emit('open')" />
    <footer><WorkspaceHelp label="说明：参考显示磁盘上的部分内容，不改动当前" text="已打开的笔记和文本优先显示当前草稿，保存后可引用。" /><button type="button" class="preview-open" @click="$emit('open')">在主编辑区打开</button></footer>
  </aside>
</template>

<script setup lang="ts">
import WorkspaceHelp from './workspace/WorkspaceHelp.vue'
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { NDropdown } from 'naive-ui'
import ReferenceRepairDialog from './ReferenceRepairDialog.vue'
import type { ReferenceTarget } from '../services/referenceRepair'
import { sourceExcerpt } from '../utils/sourceExcerpt'
import SearchHighlight from './SearchHighlight.vue'
import { searchResultPath } from '../utils/searchResultPath'
import { parseSearchQuery } from '../utils/searchQuery'
const props = defineProps<{ draft?: string; libraryRoot: string; query: string; insertTarget?: string; insertPath?: string; repairSource?: (expectedPath: string, next: ReferenceTarget) => Promise<void>; result: { path: string; title: string; page?: number; annotationId?: string; matchKind: string } }>()
const emit = defineEmits<{ close: []; clearSource: []; open: []; returnToEditor: []; beforeRefresh: []; insertExcerpt: [text: string, sourceDigest?: string] }>()
interface Preview { text: string; label: string; truncated: boolean; matchFound: boolean; sourceDigest?: string; companionRevision?: string }
const repairing = ref<ReferenceTarget | null>(null)
const repairPinned = async (next: ReferenceTarget) => { if (!repairing.value || !props.repairSource) throw Error('参考已变化，请重新核对'); await props.repairSource(repairing.value.path, next) }
const panel = ref<HTMLElement | null>(null)
const preview = ref<Preview | null>(null)
const loading = ref(false)
const error = ref('')
const relativePath = computed(() => searchResultPath(props.result.path, props.libraryRoot))
const previewText = ref<HTMLElement | null>(null)
const selectedText = ref('')
const copyStatus = ref('')
const copying = ref(false)
function captureSelection() {
  const selection = window.getSelection()
  const host = previewText.value
  selectedText.value = selection && host && selection.rangeCount
    && host.contains(selection.anchorNode) && host.contains(selection.focusNode)
    ? selection.toString().trim() : ''
  copyStatus.value = ''
}
const isPdf = computed(() => /\.pdf$/i.test(props.result.path))
const needsCompanion = computed(() => !!props.result.annotationId || ['ocr', 'annotation'].includes(props.result.matchKind))
const invalidated = ref(false)
const unavailable = computed(() => {
  if (props.draft !== undefined) return '保存来源文档后即可引用这段文字'
  if (!isPdf.value) return ''
  if (invalidated.value) return '来源可能已变化，请刷新参考后重新选择。'
  if (!preview.value?.sourceDigest || (needsCompanion.value && !preview.value.companionRevision)) {
    return '来源尚未核对。请在原文件中核对后刷新参考。'
  }
  return ''
})

function copyExcerpt() { return useExcerpt(false) }
function insertExcerpt() { return useExcerpt(true) }
async function useExcerpt(insert: boolean) {
  if (!selectedText.value || copying.value || unavailable.value || (insert && !props.insertTarget)) return
  const current = generation
  const text = selectedText.value
  const snapshot = preview.value
  const target = props.insertPath ?? props.insertTarget
  const source = props.result
  const library = props.libraryRoot
  copying.value = true
  try {
    if (isPdf.value) {
      copyStatus.value = '正在核对原件…'
      try {
        await invoke('verify_pdf_reference', {
          libraryRoot: library, pdfPath: source.path, sourceDigest: snapshot?.sourceDigest,
          expectedRevision: source.annotationId ? snapshot?.companionRevision : undefined,
          expectedOcrRevision: !source.annotationId && source.matchKind === 'ocr' ? snapshot?.companionRevision : undefined,
        })
      } catch {
        if (current === generation) { invalidated.value = true; copyStatus.value = '' }
        return
      }
      if (current !== generation) return
      copyStatus.value = ''
      if (source !== props.result || library !== props.libraryRoot || selectedText.value !== text ||
          (insert && target !== (props.insertPath ?? props.insertTarget))) return
    }
    if (insert) {
      emit('insertExcerpt', text, snapshot?.sourceDigest)
      return
    }
    await navigator.clipboard.writeText(sourceExcerpt(text, { ...source, sourceDigest: snapshot?.sourceDigest }, library))
    if (current === generation) copyStatus.value = '已复制摘录和来源，可粘贴到笔记中'
  } catch {
    if (current === generation) copyStatus.value = '复制失败，请重试，或手动复制选中文字'
  } finally { if (current === generation) copying.value = false }
}
let generation = 0
let returnFocus: HTMLElement | null = null
async function load() {
  const current = ++generation
  invalidated.value = false; copying.value = false
  selectedText.value = ''; copyStatus.value = ''
  loading.value = true; error.value = ''; preview.value = null
  try {
    if (props.draft !== undefined) {
      const body = props.draft
      let terms: string[] = []
      try { terms = parseSearchQuery(props.query).positive } catch { /* Show the start of the draft. */ }
      const lower = body.toLowerCase()
      const at = Math.min(...terms.map(term => lower.indexOf(term)).filter(index => index >= 0))
      const start = Number.isFinite(at) ? Math.max(0, at - 280) : 0
      preview.value = { label: '未保存草稿', text: body.slice(start, start + 6000),
        truncated: start > 0 || body.length > start + 6000, matchFound: !terms.length || Number.isFinite(at) }
      return
    }
    const response = await invoke<Preview>('preview_search_document', {
      libraryRoot: props.libraryRoot, path: props.result.path, query: props.query,
      page: props.result.page ?? null, annotationId: props.result.annotationId ?? null,
      matchKind: props.result.matchKind,
    })
    if (current === generation) {
      preview.value = response
      await nextTick()
      if (current === generation) panel.value?.querySelector('.preview-text')?.scrollTo(0, 0)
    }
  } catch (reason) {
    if (current === generation) error.value = `暂时无法预览：${String(reason)}`
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(() => [props.result, props.libraryRoot, props.query], load, { immediate: true })
let draftRefresh: ReturnType<typeof setTimeout>
async function refresh() {
  const current = generation
  emit('beforeRefresh')
  await nextTick()
  if (current !== generation) return
  clearTimeout(draftRefresh)
  await load()
}
watch(() => props.draft, () => {
  clearTimeout(draftRefresh)
  draftRefresh = setTimeout(load, 180)
})
onBeforeUnmount(() => clearTimeout(draftRefresh))
onMounted(async () => { returnFocus = document.activeElement as HTMLElement | null; await nextTick(); panel.value?.focus() })
onBeforeUnmount(() => { ++generation; if (returnFocus?.isConnected && (document.activeElement === document.body || panel.value?.contains(document.activeElement))) returnFocus.focus() })
</script>

<style scoped>
.search-document-preview { position: fixed; z-index: 100; top: 76px; right: 18px; width: min(540px, calc(100vw - 36px)); max-height: calc(100vh - 100px); display: flex; flex-direction: column; color: var(--theme-text); background: var(--theme-surface); border: var(--theme-border); border-radius: var(--theme-radius, 12px); box-shadow: 0 12px 36px #0003; overflow: hidden; }
.search-document-preview.pinned { position: relative; inset: auto; z-index: auto; width: clamp(260px, 30vw, 440px); max-width: 42vw; height: 100%; max-height: 100%; flex: none; border-radius: var(--theme-radius); box-shadow: var(--workflow-panel-shadow, none); box-sizing: border-box; }
.pinned .preview-text { flex: 1; }
.excerpt-actions { display: grid; gap: 6px; padding: 10px 16px; border-top: var(--theme-border); background: rgba(var(--theme-primary-rgb), .035); }
button:disabled { opacity: .5; cursor: default; }
header, footer { display: flex; align-items: center; gap: 12px; padding: 12px 16px; flex-shrink: 0; }
header { flex-wrap: wrap; border-bottom: var(--theme-border); background: var(--style-card-gradient, var(--theme-surface)); }
.reference-source { flex: 1; min-width: 0; }
.reference-toolbar { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 6px; }
.reference-close { padding: 4px 8px; font-size: var(--text-xl); }
header strong, header small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
small { color: var(--theme-text-secondary); font-size: var(--text-compact); }
button { font: inherit; color: var(--theme-primary); background: transparent; border: var(--theme-border); border-radius: var(--theme-radius-sm); padding: 7px 10px; cursor: pointer; }
button:focus-visible { outline: 2px solid var(--theme-primary); outline-offset: 2px; }
.preview-state { padding: 10px 16px; color: var(--theme-text-secondary); font-size: var(--text-compact); }
.preview-state p { margin: 4px 0; }
.preview-text { min-height: 60px; overflow: auto; padding: 12px 16px 20px; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; font-family: var(--document-font-family, var(--font-sans)); font-size: var(--document-font-size, 16px); line-height: var(--document-line-height, 1.75); }
footer { flex-wrap: wrap; justify-content: space-between; border-top: var(--theme-border); }
.preview-open { flex-shrink: 0; }
.reference-return { display: inline-block; }
@media (max-width: 760px) {
  .search-document-preview.pinned { overflow-y: auto; }
  .pinned .preview-text { flex: 1 0 80px; }
  header { flex-wrap: wrap; }
  .reference-return { display: inline-block; flex-shrink: 0; }
  header, footer { gap: 6px; padding: 8px; }
  .preview-state { padding: 4px 8px; }
  .preview-text { padding: 4px 8px; min-height: 40px; }
}
@media (max-height: 720px), (max-width: 1150px) {
  .pinned header, .pinned footer { padding: 7px 10px; gap: 6px; }
  .pinned .reference-toolbar { gap: 4px; justify-content: space-between; }
  .pinned button { padding: 5px 6px; font-size: 12px; }
  .pinned .preview-state { padding: 5px 10px; }
  .pinned .preview-text { padding: 6px 10px 10px; }
  .pinned .copy-detail { display: none; }
  .pinned .excerpt-actions { grid-template-columns: minmax(0,1fr) auto; padding: 6px 10px; gap: 5px; }
  .pinned .excerpt-actions button { min-width: 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
  .pinned .excerpt-actions small { grid-column: 1 / -1; }
  .pinned .excerpt-actions.no-target { grid-template-columns: 1fr; }
  .search-document-preview.pinned { overflow-y: auto; }
}
</style>
