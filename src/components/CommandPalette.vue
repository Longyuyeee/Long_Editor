<template>
  <transition name="palette-pop">
    <div v-if="show" ref="overlayHost" class="command-palette-overlay" @click.self="close">
      <div class="command-palette-container" role="dialog" aria-modal="true" aria-label="命令与资料">
        <div class="palette-glow-ring"></div>
        <div class="palette-search-row">
        <n-input
          ref="inputInst"
          v-model:value="query"
          :placeholder="commandMode ? '查找操作，如：附件、历史、录入检查' : '搜索资料，或切换到操作'"
          :input-props="{ 'aria-label': '搜索资料或命令' }"
          :maxlength="500"
          :disabled="opening"
          @keydown.enter="submitOnEnter($event, handleEnter)"
          @blur="cancelPendingEnter"
          @keydown.down="handleInputKey($event, () => moveSelection(1))"
          @keydown.up="handleInputKey($event, () => moveSelection(-1))"
        >
          <template #prefix>
            <n-icon :component="SearchIcon" />
          </template>
        </n-input>
        <n-select v-if="!commandMode" v-model:value="scope" class="palette-scope" aria-label="搜索范围" :to="overlayHost || undefined" :disabled="opening" :options="scopeOptions" size="small" />
        </div>
        <div class="palette-modes">
          <div class="palette-switch" role="group" aria-label="查找类型" data-motion-group v-selection-motion="String(commandMode)">
            <n-button size="small" :type="!commandMode ? 'primary' : 'default'" :aria-pressed="!commandMode" :disabled="opening" @click="setMode('files')">
              <template #icon><n-icon :component="FileIcon" /></template>资料
            </n-button>
            <n-button size="small" :type="commandMode ? 'primary' : 'default'" :aria-pressed="commandMode" :disabled="opening" @click="setMode('commands')">
              <template #icon><n-icon :component="CommandIcon" /></template>操作
            </n-button>
          </div>
          <WorkspaceHelp v-if="!commandMode" label="搜索资料说明" text="空格分隔关键词，双引号匹配短语，-排除词；Enter 在主编辑区打开。结果按文件续载，组内位置并非全部出现次数。" />
          <span class="palette-keys" v-if="results.length" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> 选择 <kbd>↵</kbd> {{ commandMode ? '执行' : '打开' }}</span>
          <button class="palette-close" type="button" :disabled="opening" aria-label="关闭命令面板" @click="close">Esc</button>
        </div>
        <div v-if="searching && !results.length" class="palette-status" role="status">正在查找资料…</div>
        <div v-if="opening" class="palette-status" role="status">正在打开资料，请稍候…</div>
        <div v-if="error" class="palette-status palette-error" role="alert">{{ error }}<n-button v-if="!opening" size="tiny" @click="scheduleSearch">重试</n-button></div>
        <div class="palette-scroll-content">
        <SearchPageStatus v-if="pagedSearch && (!error || searchPages.status.value)" part="header" :visible-count="results.length" :live-results="!!drafts.length" :page="searchPages" :sort="sort" :disabled="opening" :loading="searching" @sort="sort = $event" @apply="searchPages.applyPending" @retry="retryPages" refreshable @refresh="searchPages.restart" />
        <div class="results-list" v-if="results.length > 0" :aria-busy="opening || (searching && !results.length)" :role="pagedSearch ? 'list' : 'listbox'" aria-label="资料与命令结果">
          <div
            v-for="(item, index) in results"
            :key="item.path || item.action || index"
            class="result-item"
            :role="pagedSearch ? 'listitem' : 'option'"
            :aria-selected="pagedSearch ? undefined : selectedIndex === index"
            :class="{ active: selectedIndex === index }"
            @click="!item.searchGroup && execute(item)"
            @mousemove="selectedIndex = index"
          >
            <SearchFileCard v-if="item.searchGroup" :file="item.searchGroup" :query="query" :reference-allowed="canReference(item)" @open="executeMatch(item, $event)" @reference="executeMatch(item, $event, true)"/>
            <n-icon v-if="!item.searchGroup" :component="commandIcons[item.action] || item.icon" class="item-icon" />
            <div v-if="!item.searchGroup" class="item-info">
              <div class="item-title">
                <SearchHighlight v-if="item.type === 'file' && query.trim()" :text="item.title" :query="query" />
                <template v-else><span v-for="(seg, segIdx) in highlightMatch(item.title, query)" :key="segIdx" :class="{ 'highlight-match': seg.highlight }">{{ seg.text }}</span></template>
              </div>
              <div class="item-desc">{{ commandDescription(item) }}</div><small v-if="item.context" class="item-context">{{ item.context }}</small>
            </div>
            <kbd class="item-badge" v-if="item.type === 'cmd' && shortcuts[item.action]">{{ shortcuts[item.action] }}</kbd>
            <span class="recent-draft" v-else-if="item.type === 'file' && !item.searchGroup && hasDraft(item.path)">未保存</span>
          </div>
        </div>
        <div class="no-results" v-else-if="!pagedSearch && query.trim().length > 0 && !searching && !error">
          无匹配结果
        </div>
        <SearchPageStatus v-if="pagedSearch" part="footer" :visible-count="results.length" :live-results="!!drafts.length" :page="searchPages" :sort="sort" :disabled="opening" @more="searchPages.loadMore" @continue="searchPages.continueSearch" @apply="searchPages.applyPending" @retry="retryPages"/>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { vSelectionMotion } from '../services/selectionMotion'
import WorkspaceHelp from './workspace/WorkspaceHelp.vue'
import { ref, watch, nextTick, onMounted, onUnmounted, computed, toRaw } from 'vue'
import { useRoute } from 'vue-router'
import { NButton, NSelect, useMessage } from 'naive-ui'
import { Search as SearchIcon, FileText as FileIcon, Command as CommandIcon, Clock as ClockIcon } from 'lucide-vue-next'
import { CalendarDays, FileOutput, FolderOpen, Focus, History, ListChecks, Palette, Paperclip, RefreshCw, Replace, Save, ScanText } from 'lucide-vue-next'
import { InputInst } from 'naive-ui'
import { invoke } from '@tauri-apps/api/core'
import { themePresets } from '../config/themePresets'
import { useAppStore } from '../store/app'
import { parseSearchQuery, searchQueryNeedle } from '../utils/searchQuery'
import { handleInputKey, isInputMethodKey, submitOnEnter } from '../utils/submitOnEnter'
import { belongsToLibrary } from '../utils/workSessions'
import { snapshotWindowDrafts, windowDraftCount } from '../services/windowDrafts'
import SearchHighlight from './SearchHighlight.vue'
import SearchFileCard from './SearchFileCard.vue'
import SearchPageStatus from './SearchPageStatus.vue'
import { contextCommands } from '../services/contextCommands'
import type { ContextCommand } from '../services/contextCommands'
import { librarySearchDrafts } from '../services/librarySearchDrafts'
import { matchDrafts, overlayDraftHits } from '../utils/searchDrafts'
import { sameWorkspacePath, toCollectionRelativePath } from '../utils/savedCollections'
import { createSearchPages, type SearchFile, type SearchMatch, type SearchSort } from '../services/searchPages'
import { createSearchOpenGuard } from '../services/searchOpen'
import { supportsBodySearchLocation } from '../config/fileFormats'

const message = useMessage()
const props = defineProps<{ show: boolean }>()
const emitEvent = defineEmits(['close', 'execute'])

const query = ref(''), mode = ref<'files' | 'commands'>('files')
const commandMode = computed(() => mode.value === 'commands' || query.value.startsWith('>'))
let documentCommands: (ContextCommand & {check:()=>ContextCommand})[] = []
let previousRange: Range | null = null
let previousInputSelection: {start: number; end: number; direction: 'forward' | 'backward' | 'none'} | null = null
const selectedIndex = ref(0)
const inputInst = ref<InputInst | null>(null)
function setMode(value: 'files' | 'commands') {
  mode.value = value
  if (value === 'files') query.value = query.value.replace(/^>\s*/, '')
  nextTick(() => inputInst.value?.focus())
}
const results = ref<any[]>([])
const overlayHost = ref<HTMLElement | null>(null)
const store = useAppStore(), scope = ref<'current' | 'all'>('current')
const scopeOptions = [{ label: '当前资料库', value: 'current' }, { label: '全部资料库', value: 'all' }]
const searching = ref(false), opening = ref(false), error = ref('')
const searchPages = createSearchPages(invoke), sort = ref<SearchSort>('relevance'), route = useRoute()
const pagedSearch = computed(() => !!query.value.trim() && !commandMode.value)
// Wait for the debounce before scanning large open buffers. Never advance
// a native page cursor with an in-memory match.
const activeQuery = ref('')
const libraryName = computed(() => store.libraries.find(lib => lib.path === store.libraryPath)?.name || store.libraryPath.split(/[\\/]/).pop())
const drafts = computed(() => activeQuery.value ? librarySearchDrafts(store.libraryPath, store.tabs) : [])
// A save started before Ctrl+P may finish after the disk snapshot was read.
// Refresh on removal instead of re-exposing a stale page.
watch(() => drafts.value.map(item => item.path), (paths, before) => {
  if (activeQuery.value && before.some(path => !paths.includes(path))) scheduleSearch()
})
const draftHits = computed(() => matchDrafts(activeQuery.value, drafts.value))
const visibleFiles = computed(() => {
  const files = searchPages.files.value
  const byPath = new Map(files.map(file => [file.path, file]))
  const firstHits = overlayDraftHits(files.map(file => file.matches[0]), drafts.value, draftHits.value, sort.value, files)
  return firstHits.map(hit => {
    const file: SearchFile = hit.draft ? {
      path: hit.path, title: hit.title, libraryRoot: store.libraryPath, libraryName: libraryName.value,
      matches: [hit], mayHaveMoreMatches: false, locationLimitPerKind: 1, unlocatedLimitPerKind: 1,
    } : byPath.get(hit.path)!
    return scope.value === 'current' ? { ...file, libraryName: undefined } : file
  })
})
watch(visibleFiles, files => {
  if (!pagedSearch.value || !activeQuery.value) return
  const selected = results.value[selectedIndex.value]?.path
  results.value = files.map(file => ({ ...file.matches[0], title:file.title, path:file.path, type:'file', icon:FileIcon, searchGroup:file }))
  const index = results.value.findIndex(item => item.path === selected)
  selectedIndex.value = index >= 0 ? index : Math.min(selectedIndex.value, Math.max(0, results.value.length - 1))
  if (pendingEnter > performance.now() && results.value.length && activeQuery.value === query.value
      && (sort.value === 'relevance' || searchPages.status.value)) {
    cancelPendingEnter()
    void execute(results.value[0])
  }
})
const canReference = (item: { path: string }) => route.name === 'LibraryMode' && !store.isZen && belongsToLibrary(store.libraryPath, item.path)
const executeMatch = (item: any, match: SearchMatch, reference = false) => execute({ ...item, ...match, reference,
  searchNeedle: match.matchKind === 'body' && supportsBodySearchLocation(match.objectType) ? searchQueryNeedle(query.value, match.context) : '' })
const retryPages = async () => {
  if (searchPages.errorCode.value === 'snapshotChanged') await searchPages.refreshAvailable()
  else if (searchPages.status.value?.scanState === 'failed') await searchPages.restart()
  else await searchPages.retry()
}
let generation = 0, disposed = false
let previousFocus: HTMLElement | null = null
let restoreFocusOnClose = true
let returnContext = ''
const contextKey = () => JSON.stringify([route.fullPath,store.libraryPath,store.activeTabId])
const restoreSelection = () => {
  if (previousFocus?.isConnected) {
    previousFocus.focus({preventScroll:true})
    if (previousInputSelection && (previousFocus instanceof HTMLInputElement || previousFocus instanceof HTMLTextAreaElement)) previousFocus.setSelectionRange(previousInputSelection.start, previousInputSelection.end, previousInputSelection.direction)
  }
  if (previousRange?.startContainer.isConnected && previousRange.endContainer.isConnected) {const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(previousRange)}
}

const close = () => { if (opening.value) return; invalidateSearch(); emitEvent('close') }
const handleEscape = (event: KeyboardEvent) => {
  if (!props.show || event.key !== 'Escape' || isInputMethodKey(event) || event.defaultPrevented) return
  event.preventDefault(); event.stopPropagation(); close()
}
const searchOpen = createSearchOpenGuard(invoke)
const refreshMovedFiles = () => { if (props.show && !commandMode.value) scheduleSearch() }
onMounted(() => {
  window.addEventListener('keydown', handleEscape, true)
  window.addEventListener('longedit:reading-paths-changed', refreshMovedFiles)
})

watch(() => props.show, (newVal) => {
  if (newVal) {
    restoreFocusOnClose = true; returnContext=contextKey()
    const focused = document.activeElement
    if (focused instanceof HTMLElement && !overlayHost.value?.contains(focused)) previousFocus = focused
    snapshotWindowDrafts()
    documentCommands = contextCommands.capture()
    const selection = window.getSelection()
    previousRange = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null
    previousInputSelection = (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) && focused.selectionStart !== null ? {start:focused.selectionStart, end:focused.selectionEnd ?? focused.selectionStart, direction:focused.selectionDirection || 'none'} : null
    mode.value = 'files'; query.value = ''; selectedIndex.value = 0; scheduleSearch(); nextTick(() => inputInst.value?.focus())
  } else {
    invalidateSearch()
    nextTick(() => { if (!props.show && restoreFocusOnClose && returnContext===contextKey()) restoreSelection() })
  }
})

const moveSelection = (dir: number) => {
  cancelPendingEnter()
  if (results.value.length === 0) return
  selectedIndex.value = (selectedIndex.value + dir + results.value.length) % results.value.length
  nextTick(() => overlayHost.value?.querySelector('.result-item.active')?.scrollIntoView({ block: 'nearest' }))
}

// A fast Enter can arrive before the debounced request starts. Consume it
// once, only for the same input, and never jump after a slow background scan.
let pendingEnter = 0
let flushSearch: (() => void) | null = null
const cancelPendingEnter = () => { pendingEnter = 0 }
const handleEnter = () => {
  const selected = results.value[selectedIndex.value]
  if (selected) return execute(selected)
  if (!pagedSearch.value || !searching.value) return
  pendingEnter = performance.now() + 1200
  flushSearch?.()
}

const execute = async (item: any) => {
  if (!props.show || disposed || (searching.value && !results.value.length) || opening.value) return
  cancelPendingEnter()
  opening.value = true; error.value = ''
  try {
    if (item.contextCommand) {
      item.contextCommand.check()
      snapshotWindowDrafts()
      restoreSelection()
      // A save may wait for an overwrite/validation dialog. Release the overlay
      // first so it cannot trap pointer input or swallow the dialog's Escape.
      if (saveCommands.includes(item.action)) {
        restoreFocusOnClose = false
        opening.value = false
        close()
        void item.contextCommand.run().catch((cause: unknown) => message.error(String(cause).replace(/^Error:\s*/, '')))
        return
      }
      await item.contextCommand.run()
      if (disposed || !props.show) return
      restoreFocusOnClose=false; opening.value=false; close(); return
    }
    if (item.type === 'file') {
      if (item.searchGroup) {
        const file = item.searchGroup, token = generation, text = query.value
        const root = file.libraryRoot || store.libraryPath
        if (!root || item.path !== file.path || !belongsToLibrary(root, file.path)) throw new Error('请重新查找这份资料')
        const current = () => !disposed && props.show && generation === token
          && query.value === text && results.value.some(entry => entry.searchGroup === file)
        // Drafts have no disk revision. Only the currently displayed live hit may open.
        if (item.draft && (!current() || !draftHits.value.includes(toRaw(file.matches[0])))) return
        const status = item.draft ? 'ready' : await searchOpen.check(root, file, current)
        if (status === 'cancelled') return
        if (status === 'changed') {
          scheduleSearch()
          throw new Error('这条结果已变化或暂时无法读取，正在重新查找')
        }
      }
      if (item.reference) {
        if (!canReference(item)) throw new Error('请在当前资料库页面使用侧边参考；没有切换资料库或替换草稿。')
        window.dispatchEvent(new CustomEvent('longedit:search-reference', { detail:{ match:item, query:query.value } }))
        restoreFocusOnClose = false; opening.value = false; close(); return
      }
      if (item.searchGroup && !item.searchNeedle && item.matchKind === 'body' && supportsBodySearchLocation(item.objectType)) item = { ...item, searchNeedle:searchQueryNeedle(query.value, item.context || '') }
      const library = belongsToLibrary(store.libraryPath, item.path) ? store.libraries.find(library => library.path === store.libraryPath) : [...store.libraries].sort((a, b) => b.path.length - a.path.length).find(library => belongsToLibrary(library.path, item.path))
      if (!library) throw new Error('这份资料所属的资料库已移除，请先检查资料库设置')
      if (library.path !== store.libraryPath) {
        snapshotWindowDrafts()
        if (store.tabs.some(tab => tab.isDirty) || store.isTempDirty || windowDraftCount.value > 0) throw new Error('有未保存的内容或文件操作正在执行，请先完成后再打开其他资料库的文件')
        await store.updateConfig({ activeLibraryPath: library.path })
      }
    }
    if (disposed || !props.show) return
    restoreFocusOnClose = false; opening.value = false; emitEvent('execute', item); close()
  } catch (cause) { error.value = String(cause).replace(/^Error:\s*/, ''); nextTick(()=>inputInst.value?.focus()) }
  finally { opening.value = false }
}

// 模糊匹配：所有字符按顺序出现即可匹配
const fuzzyMatch = (text: string, query: string): boolean => {
  const t = text.toLowerCase(), q = query.toLowerCase()
  let qi = 0
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++
  }
  return qi === q.length
}

// 高亮匹配字符 — 返回安全的分段数组
const highlightMatch = (text: string, query: string): { text: string; highlight: boolean }[] => {
  if (!query) return [{ text, highlight: false }]
  const t = text.toLowerCase(), q = query.toLowerCase()
  const segments: { text: string; highlight: boolean }[] = []
  let qi = 0, inMatch = false, segStart = 0
  for (let ti = 0; ti < text.length; ti++) {
    const matches = qi < q.length && t[ti] === q[qi]
    if (matches && !inMatch) {
      if (ti > segStart) segments.push({ text: text.slice(segStart, ti), highlight: false })
      inMatch = true; segStart = ti
    }
    if (!matches && inMatch) {
      segments.push({ text: text.slice(segStart, ti), highlight: true })
      inMatch = false; segStart = ti
    }
    if (matches) qi++
  }
  if (segStart < text.length) segments.push({ text: text.slice(segStart), highlight: inMatch })
  return segments
}

const saveCommands = ['save-file', 'text-save', 'structured-save', 'external-markdown-save', 'table-save', 'workbook-save', 'log-save']
const commandIcons: Record<string, typeof CommandIcon> = {
  attachments: Paperclip, refresh: RefreshCw, 'daily-note': CalendarDays,
  ...Object.fromEntries(saveCommands.map(id => [id, Save])),
  'document-find': Replace, history: History, 'export-html': FileOutput, 'pdf-reading-update': ScanText,
  'source-check': ListChecks, 'open-external-file': FolderOpen, 'zen-mode': Focus,
}
const shortcuts: Record<string,string> = {
  ...Object.fromEntries(saveCommands.map(id => [id, navigator.platform.startsWith('Mac') ? '⌘S' : 'Ctrl+S'])),
  'document-find':'Ctrl+H', 'zen-mode':'F11',
}
function commandDescription(item: {type:string;action:string;description:string}) {
  const shortcut = item.type === 'cmd' && shortcuts[item.action]
  return shortcut && item.description?.endsWith(shortcut)
    ? item.description.slice(0, -shortcut.length).replace(/[ ·]+$/, '')
    : item.description
}
const themeCommands = themePresets.map(preset => ({
  title: `应用主题：${preset.name}`,
  description: preset.description,
  keywords: ['theme', '主题', preset.mode, preset.scenario, preset.tier, ...preset.keywords].join(' '),
  icon: Palette,
  type: 'cmd',
  action: `theme-preset:${preset.id}`,
}))

const ALL_COMMANDS = [
  { title: '打开外部文件', description: '在独立窗口打开文件，按格式编辑或只读预览', keywords: '打开 文件 导入 open external text code structured file', icon: FileIcon, type: 'cmd', action: 'open-external-file' },
  { title: '专注模式', description: '切换全屏专注模式  F11', keywords: 'zen f11 fullscreen', icon: CommandIcon, type: 'cmd', action: 'zen-mode' },
  ...themeCommands,
]

let searchDebounce: ReturnType<typeof setTimeout> | null = null
const invalidateSearch = () => {
  ++generation
  cancelPendingEnter()
  flushSearch = null
  activeQuery.value = ''
  searchPages.reset()
  if (searchDebounce) clearTimeout(searchDebounce)
  searchDebounce = null
  searching.value = false
}

// The store already restores and filters legacy history for the active library.
const hasDraft = (path: string) => store.tabs.some(tab => tab.isDirty && !tab.external && sameWorkspacePath(tab.path, path))
const loadRecentFiles = () => store.recentFiles.flatMap(({ path }) => {
  if (!belongsToLibrary(store.libraryPath, path)) return []
  let folders: string[]
  try { folders = toCollectionRelativePath(store.libraryPath, path).split('/') } catch { return [] }
  const title = folders.pop()
  if (scope.value === 'all' && libraryName.value) folders.unshift(libraryName.value)
  return [{ title, description: folders.join(' / ') || libraryName.value, icon: ClockIcon, type: 'file', path }]
}).slice(0, 6)

function scheduleSearch() {
  invalidateSearch()
  if (!props.show) return
  const val = query.value, token = generation, root = store.libraryPath, selectedScope = scope.value
  error.value = ''; results.value = []
  if (commandMode.value) {
    const cmd = val.replace(/^>\s*/, '').trim().toLowerCase()
    const commands = [...(route.name === 'TempMode' ? [{title:'导出 HTML',description:'导出当前临时笔记',keywords:'导出 export html',icon:CommandIcon,type:'cmd',action:'export-html'}] : []), ...documentCommands.map(command => ({title:command.title, description:command.description, keywords:command.keywords || '', icon:CommandIcon, type:'cmd', action:command.id, contextCommand:command})), ...ALL_COMMANDS]
    results.value = commands.filter(c => !cmd || fuzzyMatch(c.title, cmd) || fuzzyMatch(c.keywords, cmd))
    selectedIndex.value = 0
  } else if (val.trim().length > 0) {
    // 文件搜索模式
    selectedIndex.value = 0
    try { parseSearchQuery(val) } catch (cause) { results.value = []; error.value = String(cause).replace(/^Error:\s*/, ''); return }
    searching.value = true
    const startSearch = async () => {
      flushSearch = null
      if (searchDebounce) clearTimeout(searchDebounce)
      searchDebounce = null
      const current = () => !disposed && props.show && token === generation && query.value === val && scope.value === selectedScope && store.libraryPath === root
      try {
        if (selectedScope === 'current' && !root) throw new Error('请先选择资料库，或切换到全部资料库')
        activeQuery.value = val
        await searchPages.start({ libraryRoot:selectedScope === 'current' ? root : null, query:val, sort:sort.value, channel:'palette', kind:'libraries' })
      } catch (cause) { if (current()) { results.value = []; error.value = String(cause).replace(/^Error:\s*/, '') } }
      finally {
        if (current()) {
          searching.value = false
          cancelPendingEnter()
        }
      }
    }
    flushSearch = startSearch
    searchDebounce = setTimeout(startSearch, 200)
  } else {
    // 空查询：显示最近文件
    results.value = loadRecentFiles()
    selectedIndex.value = 0
  }
}
watch([query, mode, scope, sort, () => store.libraryPath], scheduleSearch)

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscape, true)
  window.removeEventListener('longedit:reading-paths-changed', refreshMovedFiles)
  searchOpen.cancel()
  disposed = true; invalidateSearch()
  searchPages.dispose()
})
</script>

<style scoped>
.palette-modes,.palette-switch,.palette-keys{display:flex;align-items:center;gap:6px}
.palette-modes{padding:0 16px 10px;flex-shrink:0}
.palette-keys{margin-left:auto;font-size:12px;color:var(--theme-text-secondary)}
.palette-keys kbd,.palette-close{background:var(--theme-surface-2);border:var(--theme-border);border-radius:5px;min-width:20px;padding:0 4px;font:inherit;font-size:12px;line-height:20px;text-align:center;color:var(--theme-text-secondary)}
.palette-close{margin-left:auto;cursor:pointer;padding:2px 8px}
.palette-keys + .palette-close{margin-left:8px}
.palette-close:hover{color:var(--theme-primary);border-color:currentColor}
@media(max-width:525px){.palette-keys{display:none}.palette-keys + .palette-close{margin-left:auto}}
.palette-scroll-content{min-height:0;flex:1 1 auto;overflow-y:auto}.palette-scroll-content>.results-list{max-height:none;overflow:visible}.result-item:has(.search-file-card){padding:3px;display:block;transform:none;cursor:default}.result-item>.search-file-card{width:100%;box-sizing:border-box}.palette-search-row{flex-shrink:0}
.palette-search-row{display:flex;align-items:center;gap:8px;padding-right:16px}.palette-search-row>.n-input{min-width:0;flex:1}.palette-scope{width:138px;flex-shrink:0}.palette-status{padding:8px 20px;color:var(--theme-text-secondary);font-size:var(--text-compact);overflow-wrap:anywhere}.palette-error{color:var(--status-danger);display:flex;align-items:center;gap:8px;justify-content:space-between}.palette-help{border-top:var(--theme-border)}.item-context{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--theme-text-secondary)}.results-list[aria-busy="true"]{opacity:.65;pointer-events:none}@media(max-width:520px){.palette-search-row{padding-right:10px;gap:2px}.palette-scope{width:120px}}
.command-palette-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  display: flex;
  justify-content: center;
  padding-top: 14vh;
  background:
    radial-gradient(circle at 50% 8%, rgba(var(--theme-primary-rgb), 0.15), transparent 35%),
    radial-gradient(circle at 30% 60%, rgba(var(--theme-primary-rgb), 0.08), transparent 40%),
    rgba(var(--theme-bg-rgb), 0.68);
  backdrop-filter: none;
}

.palette-search-row,.palette-status,.no-results { flex-shrink: 0; }

.command-palette-container {
  display: flex;
  flex-direction: column;
  width: min(640px, calc(100vw - 40px));
  height: fit-content;
  max-height: min(620px, 76vh);
  overflow: hidden;
  /* Keep each style's gradient/glow, but never let document text show through
     the search reading surface (especially glass and soft styles). */
  background: var(--style-card-gradient), var(--theme-surface);
  border: var(--theme-border-strong);
  border-radius: var(--theme-radius-lg);
  box-shadow: var(--theme-shadow);
  position: relative;
}

.command-palette-container::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: var(--theme-radius-lg);
  padding: 1px;
  background: linear-gradient(135deg,
    rgba(var(--theme-primary-rgb), 0.2) 0%,
    rgba(var(--theme-primary-rgb), 0.05) 50%,
    rgba(var(--theme-primary-rgb), 0.15) 100%);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
  opacity: 0.6;
}

.palette-glow-ring {
  position: absolute;
  inset: -2px;
  border-radius: calc(var(--theme-radius-lg) + 2px);
  background: linear-gradient(135deg,
    rgba(var(--theme-primary-rgb), 0.3),
    rgba(var(--theme-primary-rgb), 0.1));
  filter: blur(8px);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--motion-base) var(--ease-standard);
}

.command-palette-container:focus-within::before { opacity: .28; }

:deep(.n-input) {
  --n-border: none !important;
  --n-border-hover: none !important;
  --n-border-focus: none !important;
  --n-box-shadow-focus: none !important;
  background: transparent !important;
  padding: 18px 20px 16px;
  font-size: 16px;
  position: relative;
}

:deep(.n-input::after) {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: var(--theme-radius);
  pointer-events: none;
  box-shadow: var(--style-glow);
  opacity: 0;
  transition: opacity var(--motion-base) var(--ease-standard);
}

:deep(.n-input:focus-within::after) {
  opacity: 0.4;
}

:deep(.n-input .n-input__input-el) {
  font-weight: 560;
  letter-spacing: 0;
}

:deep(.n-input__prefix) {
  transition: transform var(--motion-base) var(--ease-emphasized);
}

:deep(.n-input:focus-within .n-input__prefix) {
  transform: scale(1.1);
}

.results-list {
  min-height: 0;
  flex: 1 1 auto;
  max-height: 410px;
  overflow-y: auto;
  padding: 8px;
  border-top: var(--theme-border);
  background: linear-gradient(180deg, rgba(var(--theme-primary-rgb), 0.035), transparent 70px);
}

.result-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 54px;
  padding: 10px 12px;
  border-radius: var(--theme-radius-sm);
  cursor: pointer;
  color: var(--theme-text);
  transition:
    background-color var(--motion-fast) var(--ease-standard),
    transform var(--motion-fast) var(--ease-emphasized),
    box-shadow var(--motion-fast) var(--ease-standard);
}

.result-item::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  border-radius: 999px;
  background: linear-gradient(180deg,
    var(--theme-primary) 0%,
    rgba(var(--theme-primary-rgb), 0.7) 100%);
  opacity: 0;
  transform: scaleY(0.4);
  transition:
    opacity var(--motion-fast) var(--ease-standard),
    transform var(--motion-base) var(--ease-emphasized);
}

.result-item:hover {
  background: rgba(var(--theme-primary-rgb), 0.06);
  transform: translateX(2px);
}

.result-item.active {
  background: linear-gradient(90deg,
    rgba(var(--theme-primary-rgb), 0.12) 0%,
    rgba(var(--theme-primary-rgb), 0.08) 100%);
  box-shadow:
    inset 0 0 0 1px rgba(var(--theme-primary-rgb), 0.15),
    var(--style-glow);
  transform: translateY(var(--style-hover-lift)) scale(var(--style-hover-scale));
}

.result-item.active::before {
  opacity: 1;
  transform: scaleY(0.72);
  box-shadow: 0 0 8px rgba(var(--theme-primary-rgb), 0.5);
}

.item-icon {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: var(--theme-radius-sm);
  background: linear-gradient(135deg,
    rgba(var(--theme-primary-rgb), 0.12) 0%,
    rgba(var(--theme-primary-rgb), 0.08) 100%);
  color: var(--theme-primary);
  transition:
    transform var(--motion-fast) var(--ease-emphasized),
    background var(--motion-fast) var(--ease-standard);
}

.result-item.active .item-icon {
  background: linear-gradient(135deg,
    rgba(var(--theme-primary-rgb), 0.18) 0%,
    rgba(var(--theme-primary-rgb), 0.12) 100%);
  transform: scale(1.08);
}

.item-info {
  flex: 1;
  min-width: 0;
}

.item-title {
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 650;
  line-height: 1.35;
}

.item-title .highlight-match {
  background: linear-gradient(135deg,
    var(--theme-primary) 0%,
    rgba(var(--theme-primary-rgb), 0.85) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  font-weight: 800;
  position: relative;
}

.item-title .highlight-match::after {
  content: "";
  position: absolute;
  inset: auto 0 -1px 0;
  height: 2px;
  background: linear-gradient(90deg,
    transparent,
    var(--theme-primary) 20%,
    var(--theme-primary) 80%,
    transparent);
  opacity: 0.3;
}

.item-desc {
  margin-top: 2px;
  max-width: 500px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--theme-text-secondary);
  font-size: 12px;
  line-height: 1.35;
}

.no-results {
  padding: 28px 20px 32px;
  border-top: var(--theme-border);
  color: var(--text-secondary);
  text-align: center;
  font-size: 13px;
}

.item-badge {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 999px;
  background: linear-gradient(135deg,
    rgba(var(--theme-primary-rgb), 0.15) 0%,
    rgba(var(--theme-primary-rgb), 0.08) 100%);
  color: var(--theme-primary);
  font-size: var(--text-compact);
  font-weight: 700;
  border: 1px solid rgba(var(--theme-primary-rgb), 0.12);
  transition:
    transform var(--motion-fast) var(--ease-standard),
    background var(--motion-fast) var(--ease-standard);
}

.result-item.active .item-badge {
  background: linear-gradient(135deg,
    rgba(var(--theme-primary-rgb), 0.22) 0%,
    rgba(var(--theme-primary-rgb), 0.15) 100%);
  transform: scale(1.05);
}

.recent-draft, .result-item :deep(.draft-label) {
  flex: none;
  color: var(--theme-primary);
  background: rgba(var(--theme-primary-rgb), .09);
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 12px;
  font-weight: 600;
}

.palette-pop-enter-active,
.palette-pop-leave-active {
  transition: opacity var(--motion-slow) var(--ease-standard);
}

.palette-pop-enter-active .command-palette-container,
.palette-pop-leave-active .command-palette-container {
  transition:
    opacity var(--motion-slow) var(--ease-emphasized),
    transform var(--motion-slow) var(--ease-emphasized);
}

.palette-pop-enter-from {
  opacity: 0;
}

.palette-pop-enter-from .command-palette-container {
  opacity: 0;
  transform: scale(0.94) translateY(-10px);
}

.palette-pop-leave-active { pointer-events: none; }
.palette-pop-leave-to {
  opacity: 0;
}

.palette-pop-leave-to .command-palette-container {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}
</style>
