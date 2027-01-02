<template>
  <div v-if="!embedded && store.tabs.length" v-bind="$attrs" class="workspace-tabs" :class="{ 'can-scroll-left': canScrollLeft, 'can-scroll-right': canScrollRight }">
    <n-tooltip placement="bottom-start" :delay="tooltipDelay" :duration="tooltipDuration" :show-arrow="false" :theme-overrides="compactTooltipTheme" :content-style="compactTooltipStyle">
      <template #trigger>
        <button
          type="button"
          class="tab-scroll-button scroll-left"
          aria-label="向左浏览标签"
          :disabled="!canScrollLeft"
          @click="scrollTabs(-1)"
        >
          <ChevronLeftIcon :size="16" />
        </button>
      </template>
      向左浏览标签
    </n-tooltip>
    <div ref="scrollRef" v-selection-motion="store.activeTabId" class="workspace-tabs-scroll" role="tablist" :data-tauri-drag-region="inTitlebar ? '' : undefined" :aria-orientation="vertical?'vertical':'horizontal'" aria-label="打开的文档" @scroll="updateScrollState" @wheel="handleWheel">
      <div
        v-for="tab in store.tabs"
        :key="tab.id"
        class="workspace-tab"
        :class="{ active: store.activeTabId === tab.id, pinned: tab.pinned, 'drop-target': dragTarget === tab.id }"
        draggable="true"
        @dragstart="startDrag($event, tab)"
        @dragover="dragOver($event, tab)"
        @dragleave="leaveTab($event, tab)"
        @drop.prevent="dropTab(tab)"
        @dragend="dragId = ''; dragTarget = ''"
        @contextmenu.prevent="openMenu($event, tab)"
        role="tab"
        :tabindex="store.activeTabId === tab.id ? 0 : -1"
        :aria-selected="store.activeTabId === tab.id"
        :aria-label="`${labelFor(tab).label}${tabHasDraft(tab) ? '，有未保存的修改' : ''}`"
        @click="activate(tab)"
        @mousedown.middle.prevent
        @auxclick.middle.prevent="close(tab)"
        @keydown.enter.prevent="activate(tab)"
        @keydown.space.prevent="activate(tab)"
        @keydown.left.prevent="focusAdjacentTab(tab, -1)"
        @keydown.right.prevent="focusAdjacentTab(tab, 1)"
        @keydown.up="vertical && moveVertical($event,tab,-1)"
        @keydown.down="vertical && moveVertical($event,tab,1)"
      >
        <component :is="tab.pinned ? PinIcon : tabVisual(tab.path).icon" :size="14" aria-hidden="true" class="tab-file-icon"
          :style="{ '--format-color':tabVisual(tab.path).color }" />
        <span class="tab-label"><span>{{ labelFor(tab).name }}</span><small v-if="labelFor(tab).parent">· {{ labelFor(tab).shortParent }}</small></span>
        <i :class="{ visible: tabHasDraft(tab) }" aria-hidden="true"></i>
        <button type="button" class="close-tab" :aria-label="`关闭标签：${labelFor(tab).label}`" @click.stop="close(tab)" @keydown.enter.stop @keydown.space.stop>
          <XIcon :size="12" />
        </button>
      </div>
    </div>
    <n-tooltip placement="bottom-end" :delay="tooltipDelay" :duration="tooltipDuration" :show-arrow="false" :theme-overrides="compactTooltipTheme" :content-style="compactTooltipStyle">
      <template #trigger>
        <button
          type="button"
          class="tab-scroll-button scroll-right"
          aria-label="向右浏览标签"
          :disabled="!canScrollRight"
          @click="scrollTabs(1)"
        >
          <ChevronRightIcon :size="16" />
        </button>
      </template>
      向右浏览标签
    </n-tooltip>
    <button v-if="store.tabs.length > 1" type="button" class="open-tab-picker" aria-label="已打开的文档"
      aria-haspopup="dialog" :aria-expanded="picking" @click="showPicker(false)"><ListFilter :size="16" /></button>
    <OpenTabPicker v-if="picking" :tabs="recentTabs" :active="store.activeTabId" :root="store.libraryPath"
      :has-draft="tabHasDraft" :initial-drafts-only="draftsOnly" @close="picking = false" @choose="chooseTab" />
  </div>
  <n-dropdown v-if="!embedded" :show="menu.show" :x="menu.x" :y="menu.y" placement="bottom-start" trigger="manual" :options="menuOptions" @select="menuAction" @clickoutside="menu.show = false" />
</template>

<script setup lang="ts">
import { computed, h, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch, type CSSProperties } from 'vue'
import { activeTabSaves } from '../services/tabSave'
import { NButton, NTooltip, NDropdown, useDialog, useMessage } from 'naive-ui'
import { withTableClose } from '../services/tableNavigation'
import { isNavigationFailure, useRouter } from 'vue-router'
import { pendingSplit } from '../services/splitWorkspace'
import { belongsToLibrary } from '../utils/workSessions'
import { copyLocation, isCopyLocation, locationOptions } from '../utils/fileLocation'
import OpenTabPicker from './OpenTabPicker.vue'
import { tabCloseLabel, tabLabels, resumeTabSearch, tabVisit, recordTabVisit } from '../utils/tabIdentity'
import { dirtyDocumentPaths as draftOwners, windowDraftActivity, snapshotWindowDrafts } from '../services/windowDrafts'
import { sameWorkspacePath as sameTabFile } from '../utils/savedCollections'
import { ListFilter, ChevronLeft as ChevronLeftIcon, ChevronRight as ChevronRightIcon, X as XIcon, Pin as PinIcon } from 'lucide-vue-next'
import { vSelectionMotion, workspaceScrollBehavior as scrollBehavior } from '../services/selectionMotion'
import { resolveFileTreeVisual } from '../config/fileTreeAppearance'
const tabVisual = (path: string) => resolveFileTreeVisual(findFileFormat(path)?.id)
import { findFileFormat, opensInLibraryShell, routeForFile } from '../config/fileFormats'
import { openManagedFile } from '../services/fileNavigation'
import { confirmAppAction } from '../services/appDialog'
import { type TabInfo, useAppStore } from '../store/app'
import { embeddedDocumentKey } from '../services/embeddedDocument'

const router = useRouter()
defineOptions({ inheritAttrs: false })
const props = defineProps<{ vertical?: boolean; inTitlebar?: boolean; locateInLibrary?: (path: string) => void }>()
const store = useAppStore()
const dirtyBooks = computed(() => {
  // Draft registrations are scoped to mounted editors, including background tabs.
  void windowDraftActivity.value
  return draftOwners().filter(path => /\.xlsx$/i.test(path))
})
const tabHasDraft = (tab: TabInfo) => tab.isDirty || dirtyBooks.value.some(path => sameTabFile(path, tab.path))
const labels = computed(() => tabLabels(store.tabs))
const labelFor = (tab: TabInfo) => labels.value.get(tab.id)!
const embedded = inject(embeddedDocumentKey, false)
const dialog = useDialog()
const message = useMessage()
const menu = reactive({ show: false, x: 0, y: 0, id: '' })
const dragId = ref(''), dragTarget = ref('')
const closeTargets = (id: string, followingOnly: boolean) => {
  const index = store.tabs.findIndex(item => item.id === id)
  return index < 0 ? [] : store.tabs.filter((item, i) =>
    !item.pinned && i !== index && (!followingOnly || i > index))
}
const locationMenu = computed(() => {
  const tab = store.tabs.find(item => item.id === menu.id)
  if (!tab?.path) return []
  return [
    ...(props.locateInLibrary && !tab.external && belongsToLibrary(store.libraryPath, tab.path)
      ? [{ label: '在资料库中定位', key: 'locate-in-library' }] : []),
    { label: '打开所在文件夹', key: 'open-folder' },
    { label: '复制路径或名称', key: 'location', children: locationOptions([tab.path], tab.external ? '' : store.libraryPath) },
    { type: 'divider' as const, key: 'location-divider' },
  ]
})
const menuOptions = computed(() => [
  ...locationMenu.value,
  ...(router.currentRoute.value.name==='LibraryMode' && store.tabs.some(t=>t.id===menu.id&&!t.external&&/\.(md|markdown|xlsx)$/i.test(t.path)) ? [{
    label: menu.id !== store.activeTabId && findFileFormat(menu.id)?.id === 'markdown'
      && findFileFormat(store.activeTabId || '')?.id === 'markdown' ? '在右侧打开参考' : '在右侧打开',
    key: 'split',
  }] : []),
  { label: store.tabs.find(tab => tab.id === menu.id)?.pinned ? '取消固定标签' : '固定标签', key: 'pin' },
  { label: menu.id === store.activeTabId ? '关闭当前标签' : '关闭此标签', key: 'close' },
  { label: '关闭其他未固定标签', key: 'others', disabled: !closeTargets(menu.id, false).length },
  { label: props.vertical ? '关闭下方未固定标签' : '关闭右侧未固定标签', key: 'right', disabled: !closeTargets(menu.id, true).length },
  { type: 'divider' as const, key: 'divider' },
  { label: '重新打开关闭的标签 (Ctrl+Shift+T)', key: 'reopen', disabled: !store.closedTabs.length },
])
const openMenu = (event: MouseEvent, tab: TabInfo) => { Object.assign(menu, { show: true, x: event.clientX, y: event.clientY, id: tab.id }) }
const startDrag = (event: DragEvent, tab: TabInfo) => {
  dragId.value = tab.id
  event.dataTransfer?.setData('application/x-longedit-tab', tab.id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}
const dragOver = (event: DragEvent, tab: TabInfo) => {
  const source = store.tabs.find(item => item.id === dragId.value)
  if (!source || source.id === tab.id || !!source.pinned !== !!tab.pinned) {
    dragTarget.value = ''
    return
  }
  event.preventDefault()
  dragTarget.value = tab.id
}
const leaveTab = (event: DragEvent, tab: TabInfo) => {
  if (event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget)) return
  if (dragTarget.value === tab.id) dragTarget.value = ''
}
const dropTab = (tab: TabInfo) => { if (dragId.value) store.reorderTab(dragId.value, tab.id); dragId.value = ''; dragTarget.value = '' }
let reopening = false
const reopen = async () => {
  const tab = store.closedTabs[0]
  if (!tab || reopening) return
  reopening = true
  try {
    const failure = await routeToTab(tab)
    if (failure === false || isNavigationFailure(failure)) return
    const index = store.closedTabs.indexOf(tab)
    if (index >= 0) store.closedTabs.splice(index, 1)
  } catch (error) { message.error('未能重新打开，请检查文件是否仍存在：' + String(error)) }
  finally { reopening = false }
}
type BatchChoice = 'keep' | 'saved' | 'discard' | 'review'
function askBatchClose(modified: TabInfo[], cleanCount: number, protectedBook: boolean) {
  return new Promise<BatchChoice>(resolve => {
    const finish = (choice: BatchChoice) => { resolve(choice); modal.destroy() }
    const cancel = () => resolve('keep')
    const modal = dialog.warning({
      title: `有 ${modified.length} 份文档未保存`,
      content: () => h('div', [
        cleanCount ? `可以只关闭已保存的 ${cleanCount} 个标签，保留下列修改。` : '放弃修改后将无法恢复。',
        h('ul', { style: 'max-height:32vh;overflow:auto;padding-left:20px;overflow-wrap:anywhere' },
          modified.map(item => h('li', tabCloseLabel(item.path, labels.value.get(item.id)?.parent)))),
        protectedBook ? '请先保存工作簿再关闭。' : null,
      ]),
      action: () => [
        h(NButton, { onClick: () => finish('keep') }, () => '取消'),
        !protectedBook && h(NButton, { type: 'error', text: true, style: 'order:-1;margin-right:auto', onClick: () => finish('discard') }, () => '放弃修改并关闭'),
        h(NButton, { type: 'primary', onClick: () => finish(cleanCount ? 'saved' : 'review') },
          () => cleanCount ? '只关闭已保存的' : '查看未保存'),
      ],
      onClose: cancel, onMaskClick: cancel, onEsc: cancel, onAfterLeave: cancel,
    })
  })
}
const menuAction = async (key: string) => {
  menu.show = false
  const tab = store.tabs.find(item => item.id === menu.id)
  if (key === 'reopen') { await reopen(); return }
  if (key === 'split' && tab) {pendingSplit.value={root:store.libraryPath,path:tab.path};return}
  if (!tab) return
  if (key === 'locate-in-library') {
    if (!tab.external && belongsToLibrary(store.libraryPath, tab.path)) props.locateInLibrary?.(tab.path)
    return
  }
  if (isCopyLocation(key)) return copyLocation(key, [tab.path], tab.external ? '' : store.libraryPath, message)
  if (key === 'open-folder') {
    const path = tab.path
    try {
      const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
      await revealItemInDir(path)
    } catch { message.error('无法显示文件位置，请检查文件是否已移动') }
    return
  }
  if (key === 'pin') { store.toggleTabPin(tab.id); return }
  if (key === 'close') { await close(tab); return }
  snapshotWindowDrafts()
  const targets = closeTargets(tab.id, key === 'right')
  const active = store.tabs.find(item => item.id === store.activeTabId)
  const modified = targets.filter(tabHasDraft)
  const revision = windowDraftActivity.value
  const originals = new Map(targets.map(item => [item, [item.isDirty, item.content] as const]))
  const protectedBook = modified.some(item => /\.xlsx$/i.test(item.path) && draftOwners().some(path => sameTabFile(item.path, path)))
  const choice = modified.length ? await askBatchClose(modified, targets.length - modified.length, protectedBook) : 'saved'
  if (choice === 'keep') {
    if (active) resumeEditor(active)
    return
  }
  if (choice === 'review') {
    if (store.tabs.some(tabHasDraft)) showPicker(true)
    return
  }
  snapshotWindowDrafts()
  if (!store.tabs.includes(tab) || active?.id !== store.activeTabId || revision !== windowDraftActivity.value
    || targets.some(item => !store.tabs.includes(item) || item.pinned || item.isDirty !== originals.get(item)![0] || item.content !== originals.get(item)![1])) {
    message.warning('标签或草稿有变化，请重新确认关闭范围')
    return
  }
  const closing = choice === 'saved' ? targets.filter(item => !modified.includes(item) && !tabHasDraft(item)) : targets
  // Keep the current editor and its tab together until the route has committed.
  if (active && closing.includes(active)) {
    const failure = await withTableClose(active.path, () => routeToTab(tab), modified.includes(active))
    if (failure === false || isNavigationFailure(failure) || !store.tabs.includes(tab)) return
    store.activateTab(tab.id)
  }
  // Navigation can await a file read. Never discard edits made after confirmation.
  for (const target of closing) {
    if (!store.tabs.includes(target) || target.pinned) continue
    const [dirty, content] = originals.get(target)!
    if (tabHasDraft(target) && (choice !== 'discard' || !dirty || target.content !== content)) {
      message.warning('文档有新的修改，已保留标签')
      continue
    }
    store.closeTab(target.id)
  }
  const remaining = store.tabs.find(item => item.id === store.activeTabId)
  if (remaining) resumeEditor(remaining)
}
const reopenShortcut = (event: KeyboardEvent) => {
  const emptyLibrary = !store.tabs.length && router.currentRoute.value.name === 'LibraryMode'
  if (!event.defaultPrevented && !event.repeat && (event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 't'
    && (emptyLibrary || scrollRef.value?.getClientRects().length) && !document.querySelector('[role="dialog"]')) {
    event.preventDefault(); void reopen()
  }
}
const scrollRef = ref<HTMLElement | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
let resizeObserver: ResizeObserver | null = null
const tooltipDelay = 420
const tooltipDuration = 120
const tooltipThemeBase = {
  borderRadius: 'var(--theme-radius-sm)',
  color: 'var(--theme-surface)',
  textColor: 'var(--theme-text)',
  boxShadow: 'var(--workspace-shadow)',
}
const compactTooltipTheme = {
  ...tooltipThemeBase,
  padding: '7px 9px',
}
const compactTooltipStyle: CSSProperties = {
  fontSize: '12px',
  lineHeight: '1.45',
}

const updateScrollState = () => {
  const element = scrollRef.value
  if (!element || props.vertical) {
    canScrollLeft.value = canScrollRight.value = false
    return
  }
  canScrollLeft.value = element.scrollLeft > 2
  canScrollRight.value = element.scrollLeft + element.clientWidth < element.scrollWidth - 2
}

const scrollTabs = (direction: -1 | 1) => {
  const element = scrollRef.value
  if (!element) return
  element.scrollBy({ left: direction * Math.max(240, element.clientWidth * 0.65), behavior: scrollBehavior() })
}

const handleWheel = (event: WheelEvent) => {
  if (props.vertical) return
  const element = scrollRef.value
  if (!element || element.scrollWidth <= element.clientWidth + 2) return
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
  if (!delta) return
  event.preventDefault()
  element.scrollBy({ left: delta, behavior: 'instant' })
}

const routeToTab = async (tab: TabInfo) => {
  const target = routeForFile(tab.path)
  if (!target) return false
  if (!tab.external && opensInLibraryShell(findFileFormat(tab.path))) {
    return await openManagedFile(router, tab.path, resumeTabSearch(tab, store.libraryPath))
  } else {
    return await router.push({
      ...target,
      query: {
        ...(target.query || {}),
        ...(tab.external ? { external: '1' } : {}),
      },
    })
  }
}

const activate = async (tab: TabInfo, resumeText = true) => {
  const failure = await routeToTab(tab)
  if (failure === false || isNavigationFailure(failure)) return
  store.activateTab(tab.id)
  if (resumeText && findFileFormat(tab.path)?.routeName === 'TextEditor') resumeEditor(tab)
}


// Remember only the order of visits. Closed tabs are never reopen targets here.
const picking = ref(false)
const draftsOnly = ref(false)
function showPicker(onlyDrafts: boolean) {
  draftsOnly.value = onlyDrafts
  picking.value = true
}
const recentTabs = computed(() => {
  const id = store.activeTabId
  return [...store.tabs].sort((a,b) => Number(b.id === id) - Number(a.id === id) || tabVisit(b) - tabVisit(a))
})
watch(() => store.activeTabId, id => {
  if (embedded || !id) return
  const tab = store.tabs.find(item => item.id === id)
  if (tab) recordTabVisit(tab)
}, { immediate: true })
watch(() => store.libraryPath, () => { picking.value = false })
// The picker restores its trigger before the incoming editor is ready. Yield to
// any deliberate focus change, and only resume the document that was chosen.
function resumeEditor(tab: TabInfo) {
  const deadline = performance.now() + 1600
  function resume() {
    if (tab.id !== store.activeTabId || picking.value || performance.now() > deadline) return
    const focused = document.activeElement
    if (document.querySelector('.n-modal, .n-dialog, [aria-modal="true"]')) {
      requestAnimationFrame(resume)
      return
    }
    // WebView2 may still report the previous editor for a frame after it
    // became display:none. Only a visible control owns a new focus request.
    if (focused && focused !== document.body && focused.getClientRects().length && !focused.closest('.open-tab-picker, .workspace-tab, .editor-main[tabindex="-1"]:focus')) return
    const main = document.querySelector<HTMLElement>('.editor-main')
    if (!main) return
    const table = main.querySelector<HTMLElement>('.table-view')
    if (table?.getClientRects().length) { table.dispatchEvent(new Event('resume-table')); return }
    const input = Array.from(main.querySelectorAll<HTMLElement>('#vditor-lib [contenteditable="true"], .cm-content, textarea'))
      .find(el => el.getClientRects().length && !el.closest('[inert], [aria-hidden="true"]') && !el.matches(':disabled, [readonly]'))
    if (input) { input.focus({ preventScroll: true }); return }
    if (['LibraryMode', 'TextEditor', 'JsonEditor', 'YamlEditor', 'XmlEditor', 'TomlEditor'].includes(findFileFormat(tab.path)?.routeName || '')
      && !tab.textReadOnlyReason && !main.querySelector('.editor-state.error')) {
      requestAnimationFrame(resume)
      return
    }
    main.tabIndex = -1
    main.focus({ preventScroll: true })
  }
  requestAnimationFrame(resume)
}
let switching = false
async function chooseTab(tab: TabInfo) {
  picking.value = false
  if (switching || !store.tabs.includes(tab)) return
  switching = true
  try {
    await nextTick()
    if (tab.id !== store.activeTabId) await activate(tab, false)
    await nextTick()
    resumeEditor(tab)
  } catch (error) { message.error('无法切换文档：' + String(error)) }
  finally { switching = false }
}
function previousTab(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !event.ctrlKey || event.shiftKey || event.metaKey || event.altKey
    || event.defaultPrevented || event.isComposing || picking.value || menu.show
    || !scrollRef.value?.getClientRects().length || !store.activeTabId || store.tabs.length < 2
    || document.querySelector('[role="dialog"],[aria-modal="true"],.n-modal,.command-palette-overlay')) return
  const previous = recentTabs.value.find(tab => tab.id !== store.activeTabId)
  if (!previous) return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) void chooseTab(previous)
}

// Only scroll this strip. scrollIntoView also moves clipping ancestors (including
// the whole window), and can restart a smooth scroll on each resize notification.
const revealActiveTab = (animate: boolean) => {
  const strip = scrollRef.value
  const active = strip?.querySelector<HTMLElement>('.workspace-tab.active')
  if (!strip || !active || !strip.clientWidth || !strip.clientHeight) return
  const rect = active.getBoundingClientRect()
  const viewport = strip.getBoundingClientRect()
  const inset = props.vertical ? 0 : parseFloat(getComputedStyle(strip).paddingLeft) || 0
  const start = props.vertical ? rect.top - viewport.top : rect.left - viewport.left - inset
  const end = props.vertical ? rect.bottom - viewport.bottom : rect.right - viewport.right + inset
  const delta = start < -1 ? start : end > 1 ? end : 0
  if (delta) strip.scrollBy({
    ...(props.vertical ? { top: delta } : { left: delta }),
    behavior: animate ? scrollBehavior() : 'instant',
  })
  updateScrollState()
}

const focusAdjacentTab = async (tab: TabInfo, direction: -1 | 1) => {
  const index = store.tabs.findIndex(item => item.id === tab.id)
  if (index < 0) return
  const next = store.tabs[(index + direction + store.tabs.length) % store.tabs.length]
  if (!next) return
  await activate(next, false)
  // The active-tab watcher already reveals it. A second scroll restarts the animation.
  await nextTick()
  scrollRef.value?.querySelector<HTMLElement>('.workspace-tab.active')?.focus({ preventScroll: true })
}

type CloseChoice = 'keep' | 'save' | 'discard' | 'review'
function askToSaveNote(tab: TabInfo, background: boolean) {
  return new Promise<CloseChoice>(resolve => {
    const finish = (choice: CloseChoice) => { resolve(choice); modal.destroy() }
    const modal = dialog.warning({
      title: '关闭未保存的标签？',
      content: '“' + tabCloseLabel(tab.path, labelFor(tab).parent) + '”有未保存的修改。',
      action: () => [
        h(NButton, { onClick: () => finish('keep') }, () => background ? '取消' : '继续编辑'),
        h(NButton, { type: 'error', text: true, style: 'order:-1;margin-right:auto', onClick: () => finish('discard') }, () => '放弃修改并关闭'),
        h(NButton, { type: 'primary', onClick: () => finish(background ? 'review' : 'save') },
          () => background ? (findFileFormat(tab.path)?.id === 'markdown' ? '转到笔记' : '转到文档') : '保存并关闭'),
      ],
      onClose: () => resolve('keep'),
      onMaskClick: () => resolve('keep'),
      onEsc: () => resolve('keep'),
      onAfterLeave: () => resolve('keep'),
    })
  })
}

const close = async (tab: TabInfo) => {
  // Vditor batches input callbacks. Read the editor before deciding to discard a tab.
  snapshotWindowDrafts()
  if(/\.xlsx$/i.test(tab.path)&&draftOwners().some(p=>sameTabFile(tab.path,p))){message.warning('工作簿有未保存的修改，请先保存再关闭');return}
  if (tab.isDirty && store.activeTabId === tab.id && findFileFormat(tab.path)?.routeName === 'Table') {
    const index = store.tabs.indexOf(tab)
    const next = store.tabs[index + 1] ?? store.tabs[index - 1]
    const failure = await withTableClose(tab.path, () => next ? routeToTab(next) : router.replace({ name: 'LibraryMode', query: { path: '' } }))
    if (failure !== false && !isNavigationFailure(failure)) store.closeTab(tab.id)
    return
  }
  if (tab.isDirty) {
    const active = store.tabs.find(item => item.id === store.activeTabId)
    const background = active !== tab
    const save = background ? undefined : activeTabSaves.get(tab)
    const review = background && !tab.external && !!routeForFile(tab.path)
    const content = tab.content, path = tab.path
    let choice: CloseChoice
    if (save || review) choice = await askToSaveNote(tab, background)
    else choice = await confirmAppAction(dialog, {
      title: '关闭未保存的标签？',
      content: '“' + labelFor(tab).label + '”包含未保存修改，关闭后将无法恢复。',
      positiveText: '放弃修改并关闭',
      danger: true,
    }) ? 'discard' : 'keep'
    if (choice === 'keep') { if (active) resumeEditor(active); return }
    snapshotWindowDrafts()
    const ownsTab = () => store.tabs.includes(tab) && tab.path === path && store.activeTabId === active?.id
    if (!ownsTab()) return
    if (choice === 'review') { await chooseTab(tab); return }
    if (choice === 'save') {
      if (!save || activeTabSaves.get(tab) !== save) return
      try { await save() }
      catch (error) { message.error('保存失败，已保留标签：' + String(error)); resumeEditor(tab); return }
      snapshotWindowDrafts()
      if (!ownsTab() || tab.isDirty || activeTabSaves.get(tab) !== save) { resumeEditor(tab); return }
    } else if (tab.isDirty && content !== tab.content) {
      message.warning('文档有新的修改，已保留标签')
      if (active) resumeEditor(active)
      return
    }
  }
  const wasActive = store.activeTabId === tab.id
  store.closeTab(tab.id)
  if (!wasActive) return
  const next = store.tabs.find(item => item.id === store.activeTabId)
  if (next) {
    const failure = await routeToTab(next)
    if (failure !== false && !isNavigationFailure(failure)) resumeEditor(next)
  } else await router.push({ name: 'LibraryMode' })
}


function moveVertical(event:KeyboardEvent, tab:TabInfo, direction:-1|1) {
  event.preventDefault()
  void focusAdjacentTab(tab,direction)
}
watch([() => store.activeTabId, () => store.tabs.findIndex(tab => tab.id === store.activeTabId),
  () => store.tabs.length, () => props.vertical, () => props.inTitlebar],
  ([id, , count, vertical, titlebar], [oldId, , oldCount, oldVertical, oldTitlebar]) => {
    // Keep the user's scroll position when closing a background tab.
    if (id === oldId && count < oldCount && vertical === oldVertical && titlebar === oldTitlebar) updateScrollState()
    else revealActiveTab(true)
  }, { flush: 'post' })

// The empty library keeps the reopen shortcut, without reserving a tab row.
watch(scrollRef, (strip, previous) => {
  if (previous) resizeObserver?.unobserve(previous)
  if (strip) resizeObserver?.observe(strip)
}, { flush: 'post' })

onMounted(() => {
  if (embedded) return
  window.addEventListener('keydown', previousTab, true)
  window.addEventListener('keydown', reopenShortcut)
  resizeObserver = new ResizeObserver(() => revealActiveTab(false))
  if (scrollRef.value) resizeObserver.observe(scrollRef.value)
  revealActiveTab(false)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('keydown', reopenShortcut)
  window.removeEventListener('keydown', previousTab, true)
})
</script>

<style scoped>
.workspace-tabs {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  height: var(--workspace-tabs-height, 34px);
  border-bottom: var(--theme-border);
  background: var(--theme-surface);
}

.workspace-tabs:has(.open-tab-picker) {
  box-sizing: border-box;
  padding-inline-end: 29px;
}
.workspace-tabs:has(.open-tab-picker) .scroll-right { right: 29px; }
.open-tab-picker {
  position:absolute; top:2px; right:1px; bottom:2px; max-height:30px; width:27px; z-index:3;
  display:grid; place-items:center; background:transparent; color:var(--theme-text-secondary); cursor:pointer;
  padding:0; border:none; border-radius:var(--theme-radius-sm);
}
.open-tab-picker:is(:hover,:focus-visible,[aria-expanded=true]) { color:var(--theme-primary); background:rgba(var(--theme-primary-rgb),.13); }
.workspace-tabs-scroll {
  height: 100%;
  display: flex;
  align-items: end;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
  scroll-behavior: smooth;
  scroll-padding-inline: 34px;
  padding: 0 34px;
}

.workspace-tabs-scroll::-webkit-scrollbar {
  display: none;
}

.workspace-tab {
  position: relative;
  flex: 0 0 176px;
  min-width: 156px;
  max-width: 210px;
  height: var(--workspace-tab-height, 30px);
  display: grid;
  grid-template-columns: 14px minmax(0, 1fr) 8px 20px;
  align-items: center;
  gap: 5px;
  padding: 0 3px 0 9px;
  border: 0;
  border-bottom: 2px solid transparent;
  color: var(--theme-text-secondary);
  background: transparent;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.workspace-tab.pinned { color: var(--theme-primary); }
.workspace-tab.drop-target { box-shadow: inset 3px 0 var(--theme-primary); }

.tab-scroll-button {
  position: absolute;
  z-index: 3;
  top: calc((var(--workspace-tabs-height, 34px) - 28px) / 2);
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  color: var(--theme-text-secondary);
  background: var(--theme-surface);
  cursor: pointer;
  opacity: 1;
}

.tab-scroll-button:hover:not(:disabled) {
  color: var(--theme-primary);
  background: var(--theme-surface-2);
}

.tab-scroll-button:focus-visible {
  outline: 2px solid var(--theme-primary);
  outline-offset: -2px;
}

.tab-scroll-button:disabled {
  pointer-events: none;
  opacity: 0;
}

.scroll-left {
  left: 0;
  border-right: var(--theme-border);
  box-shadow: 8px 0 14px rgba(15, 23, 42, 0.08);
}

.scroll-right {
  right: 0;
  border-left: var(--theme-border);
  box-shadow: -8px 0 14px rgba(15, 23, 42, 0.08);
}

.workspace-tab:hover {
  color: var(--theme-text);
  background: var(--theme-surface-2);
}

.workspace-tab.active {
  color: var(--theme-text);
  border-bottom-color: var(--theme-primary);
  background: var(--theme-bg);
}

.workspace-tab:focus-visible,
.close-tab:focus-visible {
  outline: 2px solid var(--theme-primary);
  outline-offset: -2px;
}

.workspace-tab > span {
  display: flex;
  align-items: baseline;
  min-width: 0;
}

.tab-label > small {
  flex: 0 0 auto;
  max-width: 58%;
  opacity: .9;
  margin-inline-start: 3px;
}

.tab-label > span, .tab-label > small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}

.workspace-tab > i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--theme-primary);
  visibility: hidden;
}

.workspace-tab > i.visible {
  visibility: visible;
}

.close-tab {
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
}

.close-tab:hover {
  color: var(--theme-text);
  background: rgba(var(--theme-primary-rgb), 0.1);
}

</style>
