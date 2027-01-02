<template>
  <FileOperationHistoryDialog ref="historyDialog" :library-root="libraryRoot" :before-operate="beforeOperate" :after-operate="afterOperate" @review="id => recoveryId = id" />
  <FileMoveRecoveryDialog :library-root="libraryRoot" :recovery-id="recoveryId" @close="recoveryId = ''" @resolved="finishReview" />
  <BatchRenameDialog ref="renameDialog" :library-root="libraryRoot" :before-operate="beforeOperate" :after-operate="afterOperate" />
  <n-modal :show="showTransfer" preset="card" :title="returningRenamed ? '移回原文件夹' : operation === 'move' ? '移动到' : '复制到'" class="file-operation-dialog" :style="modalStyle" :mask-closable="!busy" :closable="!busy" :close-on-esc="!busy" @update:show="show => { if (!busy) showTransfer = show }">
    <form class="file-operation-form" @submit.prevent="executeTransfer">
      <div class="transfer-selection">
        <details v-if="paths.length > 1" class="file-operation-selection">
          <summary>{{ errors.length ? "待重试" : "已选择" }} {{ paths.length }} 项</summary>
          <ul><li v-for="path in paths" :key="path">{{ searchResultPath(path, root) }}</li></ul>
        </details>
        <span v-else class="file-operation-selection">{{ errors.length ? "待重试 · " : "" }}{{ paths[0] ? searchResultPath(paths[0], root) : "未选择文件" }}</span>
        <WorkspaceHelp label="复制和移动的目录规则" text="不存在的目录会自动创建；重名时保留两份。" />
      </div>
      <label v-if="operation === 'copy' && libraryOptions.length > 1">目标资料库<n-select :value="targetRoot" :options="libraryOptions" :disabled="busy || crossLocked" :consistent-menu-width="false" :aria-label="'目标资料库'" @update:value="chooseLibrary" /></label>
      <small v-if="returningRenamed">文件或文件夹已改名。移回时保留新名称，遇到重名会保留两份。</small>
      <div class="target-directory">
        <div class="directory-header">
          <span>目标文件夹</span>
          <n-button v-if="target.trim() && target.trim() !== '.'" text size="small" type="primary" :disabled="busy || crossLocked" @click="resetTarget">回到根目录</n-button>
        </div>
        <div class="directory-field">
          <n-input ref="directoryInput" v-model:value="target" :disabled="busy || crossLocked" :input-props="{ 'aria-label': '目标文件夹' }" placeholder="资料库根目录 · 可输入新路径，如 项目/会议" @update:value="inputError = ''" />
          <n-button :disabled="busy || crossLocked" @click="chooseDirectory"><FolderOpen :size="16" />选择</n-button>
        </div>
        <small v-if="sameDestination" role="status">已在该文件夹，请选择或输入其他目录。</small>
      </div>
      <p v-if="inputError" class="operation-errors" role="alert">{{ inputError }}</p>
      <CrossLibraryCopyPanel v-if="crossLibrary" :active="showTransfer && isCurrent(root)" :source-root="root" :target-root="targetRoot" :paths="paths" :target-dir="target" :before-copy="beforeCrossCopy" :after-copy="afterCrossCopy" @close="showTransfer = false" @lock="crossLocked = $event" />
      <template v-else>
      <FileOperationOutcome v-if="errors.length" :completed="completedItems" :errors="errors" :operation="operation" @review="id => recoveryId = id" />
      <div class="dialog-actions"><n-button :disabled="busy" @click="showTransfer = false">{{ errors.length ? '关闭' : '取消' }}</n-button><n-button v-if="!errors.length || paths.length" type="primary" attr-type="submit" :disabled="sameDestination || preparingTransfer" :loading="busy">{{ errors.length && operation === 'move' ? `重试未执行的 ${paths.length} 项` : `${operation === 'move' ? '移动' : '复制'}${errors.length ? '未完成的项目' : ''}` }}</n-button></div>
      </template>
    </form>
  </n-modal>
  <n-modal :show="showTrash" preset="card" title="资料库回收站" class="file-operation-dialog" :style="modalStyle" :mask-closable="!busy" :closable="!busy" :close-on-esc="!busy" @update:show="show => { if (!busy) showTrash = show }">
    <div class="trash-toolbar">
      <n-input v-model:value="trashQuery" size="small" clearable :disabled="busy" placeholder="按名称或原文件夹查找" :input-props="{ 'aria-label': '查找回收项' }" />
      <span role="status">{{ visibleTrash.length }} 项<template v-if="selectedTrash.length"> · 已选 {{ selectedTrash.length }}</template></span>
      <n-button size="small" :disabled="busy || loadingTrash" :loading="loadingTrash" @click="reloadTrash()"><RefreshCw :size="14" />刷新</n-button>
    </div>
    <div v-if="trashErrors.length || trashReadError" class="operation-errors" role="alert">
      <p v-if="trashReadError">{{ trashReadError }}</p>
      <p v-for="error in trashErrors" :key="error.path">{{ error.message }}</p>
    </div>
    <p v-if="!loadingTrash && !trashReadError && !visibleTrash.length" class="empty-label">{{ trash.length ? '没有匹配的回收项' : '回收站为空' }}</p>
    <div class="trash-list">
      <div v-for="entry in visibleTrash" :key="entry.id" class="trash-row">
        <label class="trash-entry">
          <input type="checkbox" :value="entry.id" v-model="selectedTrash" :disabled="trashLocked" :aria-label="`选择 ${entry.name}`" :aria-describedby="'trash-info-' + entry.id" />
          <Folder v-if="entry.isDir" :size="18" /><FileText v-else :size="18" />
          <span><strong>{{ entry.name }}</strong><small :id="'trash-info-' + entry.id">{{ fileParent(entry.originalPath) || '资料库根目录' }}</small></span>
          <time>{{ deletedTime.format(entry.deletedAt * 1000) }}</time>
        </label>
        <div v-if="rowErrors.has(entry.id)" class="trash-conflict" role="alert">
          <span>{{ rowErrors.get(entry.id)?.message }}</span>
          <n-button v-if="rowErrors.get(entry.id)?.nameConflict" size="small" text type="primary" :disabled="trashLocked" @click="restoreSelected(entry.id)">保留两份</n-button>
        </div>
      </div>
    </div>
    <div class="dialog-actions">
      <n-button :disabled="trashLocked || !selectedTrash.length" type="error" ghost @click="purgeSelected">永久删除</n-button>
      <span></span>
      <n-button :disabled="busy" @click="showTrash = false">关闭</n-button>
      <n-button type="primary" :disabled="trashLocked || !selectedTrash.length" :loading="restoring" @click="restoreSelected()">恢复所选</n-button>
    </div>
  </n-modal>
  <n-modal :show="showFeedback" preset="card" title="部分项目未完成" class="file-operation-dialog" :style="modalStyle" :mask-closable="!busy" :closable="!busy" @update:show="show => { if (!busy) showFeedback = show }">
    <FileOperationOutcome :completed="completedItems" :errors="errors" :operation="feedbackOperation" @review="id => recoveryId = id" />
    <div class="dialog-actions"><n-button :disabled="busy" @click="showFeedback = false">关闭</n-button><n-button v-if="locateUndoPath" type="primary" :disabled="busy" @click="locateBlocked">查看当前位置</n-button><n-button v-else-if="retryUndo && lastLibraryMove?.items.length" type="primary" :loading="busy" @click="undoMove">重试未执行的 {{ lastLibraryMove.items.length }} 项</n-button></div>
  </n-modal>
</template>

<script setup lang="ts">
import WorkspaceHelp from './workspace/WorkspaceHelp.vue'
import { computed, h, nextTick, ref, watch } from 'vue'
import BatchRenameDialog from './BatchRenameDialog.vue'
import FileOperationOutcome from './FileOperationOutcome.vue'
import FileMoveRecoveryDialog from './FileMoveRecoveryDialog.vue'
import CrossLibraryCopyPanel from './CrossLibraryCopyPanel.vue'
import FileOperationHistoryDialog from './FileOperationHistoryDialog.vue'
import { NModal, NInput, NSelect, NButton, useDialog, useMessage } from 'naive-ui'
import { FolderOpen, Folder, FileText, RefreshCw } from 'lucide-vue-next'
import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '../services/tauriRuntime'
import { confirmAppAction } from '../services/appDialog'
import { fileParent, fileOperationBusy as busy, lastLibraryMove, sameLibrary, topLevelPaths, canRetryFileError, mergeFileErrors, type FileOperation, type FileOperationResult, type TrashEntry, type PathChange } from '../services/libraryFileOperations'
import { searchResultPath } from '../utils/searchResultPath'
import { beginWindowSave } from '../services/windowDrafts'
const emit = defineEmits<{ locate: [path: string] }>()
const props = defineProps<{
  prepareUndo: (items: PathChange[]) => Promise<'original' | 'review' | undefined>
  afterPermanentDelete: (paths: string[]) => Promise<unknown>
  libraryRoot: string; libraries?: {name:string;path:string}[]; beforeOperate: (paths: string[], operation: FileOperation) => Promise<boolean>; afterOperate: (result: FileOperationResult, operation: FileOperation) => Promise<void>; afterCrossCopy?: (result:FileOperationResult,targetRoot:string)=>Promise<void> }>()
import { fileOperationSuccess } from '../services/fileOperationFeedback'
import { useFileMoveReview } from '../services/fileMoveReview'
const reviewMove = useFileMoveReview()
const dialog = useDialog(), message = useMessage()
const renameDialog = ref<InstanceType<typeof BatchRenameDialog> | null>(null)
const historyDialog = ref<InstanceType<typeof FileOperationHistoryDialog> | null>(null)
const openHistory = () => historyDialog.value?.open()
const recoveryId = ref('')
const feedbackOperation = ref<FileOperation>('copy')
const showMoveOutcome = (result: FileOperationResult) => { root.value = props.libraryRoot; completedItems.value = [...result.items]; errors.value = result.errors; feedbackOperation.value = 'move'; retryUndo.value = false; showFeedback.value = true }
const openRecovery = () => { if (!busy.value) recoveryId.value = 'pending' }
const finishReview = (id: string) => { errors.value = errors.value.filter(error => error.recoveryId !== id); recoveryId.value = ''; void historyDialog.value?.refresh(); fileOperationSuccess(message, '已完成文件位置核对') }
const openRename = (paths: string[]) => renameDialog.value?.open(paths)
const modalStyle = { width: 'min(560px, calc(100vw - 28px))' }
const showTransfer = ref(false), showTrash = ref(false), loadingTrash = ref(false), operation = ref<'move' | 'copy'>('move')
const showFeedback = ref(false), retryUndo = ref(false)
const root = ref(''), paths = ref<string[]>([]), target = ref(''), errors = ref<FileOperationResult['errors']>([]), trash = ref<TrashEntry[]>([]), selectedTrash = ref<string[]>([])
const completedItems = ref<PathChange[]>([])
const inputError = ref('')
const targetRoot=ref(''),crossLocked=ref(false)
const crossLibrary=computed(()=>operation.value==='copy'&&!sameLibrary(root.value,targetRoot.value))
const libraryOptions=computed(()=>[...(props.libraries||[]).map(library=>({label:library.name+(sameLibrary(library.path,root.value)?'（当前）':''),value:library.path})),...((props.libraries||[]).some(library=>sameLibrary(library.path,root.value))?[]:[{label:'当前资料库',value:root.value}])])
const chooseLibrary=(value:string)=>{if(busy.value||crossLocked.value)return;targetRoot.value=value;target.value='';inputError.value=''}
const beforeCrossCopy=()=>props.beforeOperate([...paths.value],'copy-saved')
const afterCrossCopy=(result:FileOperationResult,library:string)=>props.afterCrossCopy?.(result,library)||Promise.resolve()
const isCurrent = (library: string) => sameLibrary(library, props.libraryRoot)
const publish = async (result: FileOperationResult, kind: FileOperation) => {
  if (kind === 'move' && result.items.length) { lastLibraryMove.value = { root: root.value, items: [...completedItems.value, ...result.items] } }
  errors.value = result.errors
  if (isCurrent(root.value) && result.items.length) {
    try { await props.afterOperate(result, kind) }
    catch { message.warning('文件操作结果已保留，但界面刷新未完成；请刷新资料库核对显示，不要重复操作已完成项。') }
  }
}
const returningRenamed = ref(false)
const directoryInput = ref<InstanceType<typeof NInput> | null>(null)
const preparingTransfer = ref(false)
const sameDestination = computed(() => {
  if (operation.value !== 'move' || !paths.value.length || crossLibrary.value || errors.value.length) return false
  const value = target.value.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  const dir = !value || value === '.' ? root.value : /^(?:[a-z]:|\/)/i.test(value) ? value : root.value + '/' + value
  return paths.value.every(path => sameLibrary(fileParent(path), dir))
})
const resetTarget = () => {
  target.value = ''
  inputError.value = ''
  nextTick(() => directoryInput.value?.focus())
}
const openTransfer = (selection: string[], kind: 'move' | 'copy', directory: string, renamed = false) => {
  if (busy.value) return
  returningRenamed.value = renamed
  root.value = props.libraryRoot; paths.value = topLevelPaths(selection); operation.value = kind; errors.value = []; completedItems.value = []; inputError.value = ''
  targetRoot.value=root.value;crossLocked.value=false
  target.value = sameLibrary(directory, root.value) ? '' : searchResultPath(directory, root.value)
  showTransfer.value = true
  nextTick(() => directoryInput.value?.select())
}
const chooseDirectory = async () => {
  const library = targetRoot.value, source=root.value
  inputError.value = ''
  try {
    const selected = await open({ directory: true, multiple: false, defaultPath: library, title: '选择资料库内的文件夹' })
    if (typeof selected === 'string' && isCurrent(source) && sameLibrary(library, targetRoot.value)) target.value = sameLibrary(selected, library) ? '' : searchResultPath(selected, library)
  } catch (cause) { inputError.value = `选择文件夹失败，尚未执行文件操作：${String(cause)}` }
}
const executeTransfer = async () => {
  if (busy.value || preparingTransfer.value || sameDestination.value || crossLibrary.value || !paths.value.length || !isCurrent(root.value)) return
  const selected = paths.value, destination = target.value
  preparingTransfer.value = true
  try {
    if (!await props.beforeOperate(selected, operation.value)) return
  } finally { preparingTransfer.value = false }
  if (busy.value || !showTransfer.value || !isCurrent(root.value) || selected !== paths.value || destination !== target.value || crossLibrary.value) return
  const retained = errors.value.filter(error => !canRetryFileError(error, operation.value))
  const attempted = [...paths.value]
  busy.value = true
  const finish = beginWindowSave(operation.value === 'move' ? 'relocation' : 'save')
  try {
    const libraryRoot = root.value, targetDir = target.value.trim() || '.'
    const approved = operation.value === 'move'
      ? await reviewMove({ libraryRoot, paths: attempted, targetDir })
      : undefined
    if (approved === null || !showTransfer.value || !isCurrent(libraryRoot)) return
    const result = await invoke<FileOperationResult>('transfer_library_items', { libraryRoot, paths: attempted, targetDir, operation: operation.value, approved })
    await publish(result, operation.value)
    completedItems.value.push(...result.items)
    errors.value = mergeFileErrors(retained, result.errors)
    paths.value = result.errors.filter(error => canRetryFileError(error, operation.value)).map(error => error.path)
    if (!errors.value.length) { showTransfer.value = false; fileOperationSuccess(message, result.items.length ? `已${operation.value === 'move' ? '移动' : '复制'} ${result.items.length} 项` : '项目已在目标目录') }
  } catch (cause) {
    errors.value = mergeFileErrors(retained, attempted.map(path => ({ path, message: `未收到完整操作结果：${String(cause)}`, disposition: 'needsReview' as const })))
    if (operation.value === 'move') paths.value = []
  }
  finally { busy.value = false; finish() }
}
const duplicate = async (selection: string[]) => {
  feedbackOperation.value = 'copy'
  const source = props.libraryRoot
  if (busy.value || preparingTransfer.value) return
  preparingTransfer.value = true
  try {
    if (!await props.beforeOperate(selection, 'copy') || busy.value || !isCurrent(source)) return
  } finally { preparingTransfer.value = false }
  root.value = props.libraryRoot; busy.value = true; completedItems.value = []
  const finish = beginWindowSave()
  try {
    const result = await invoke<FileOperationResult>('transfer_library_items', { libraryRoot: root.value, paths: topLevelPaths(selection), targetDir: null, operation: 'copy' })
    await publish(result, 'copy')
    completedItems.value = result.items
    if (result.errors.length) { retryUndo.value = false; showFeedback.value = true }
    else fileOperationSuccess(message, `已创建 ${result.items.length} 个副本`)
  } catch (cause) { message.error(String(cause)) }
  finally { busy.value = false; finish() }
}
const removing = ref<string[]>([])
const confirmingRemoval = ref(false)
const removalSummary = (labels: string[], warning: string) => () => h('div', [
  h('div', { style: { maxHeight: '24dvh', overflow: 'auto', overflowWrap: 'anywhere', marginBottom: '8px', fontWeight: 600 } },
    labels.map(label => h('div', label))),
  warning,
])

const recycle = async (selection: string[], permanent = false) => {
  const selected = topLevelPaths(selection)
  if (!selected.length || busy.value || confirmingRemoval.value) return
  const source = props.libraryRoot
  const eligible = async () => isCurrent(source) && !busy.value &&
    await props.beforeOperate(selected, 'trash') && isCurrent(source) && !busy.value
  confirmingRemoval.value = true
  try {
    if (!await eligible()) return
    const labels = selected.map(path => searchResultPath(path, source))
    const approved = await confirmAppAction(dialog, {
      title: permanent ? '永久删除所选项目？' : '移到回收站？',
      content: removalSummary(labels, permanent ? '不会经过回收站，删除后无法恢复。' : '可在资料库回收站恢复。'),
      positiveText: permanent ? '永久删除' : '移到回收站',
      danger: permanent,
    })
    // The selection, library or an editor's write state can change while the dialog is open.
    if (!approved || !await eligible()) return
  } finally { confirmingRemoval.value = false }

  root.value = source
  removing.value = selected
  busy.value = true
  const finish = beginWindowSave()
  try {
    const result = await invoke<FileOperationResult>(permanent ? 'delete_items' : 'trash_library_items', { libraryRoot: source, paths: selected })
    if (!isCurrent(source)) return
    await publish(result, 'trash')
    if (!isCurrent(source)) return
    if (permanent && result.items.length) {
      try { await props.afterPermanentDelete(result.items.map(item => item.oldPath)) }
      catch { message.warning('文件已删除，显示样式未能清理') }
    }
    if (result.errors.length) {
      if (!permanent) { openTrashList(false); return }
      const error = result.errors[0]
      message.error('已永久删除 ' + result.items.length + ' 项，在「' + searchResultPath(error.path, source) + '」处停止。' + error.message)
    } else fileOperationSuccess(message, (permanent ? '已永久删除 ' : '已移到回收站 ') + result.items.length + ' 项')
  } catch (cause) { message.error(String(cause)) }
  finally { removing.value = []; busy.value = false; finish() }
}

const trashQuery = ref('')
const trashReadError = ref('')
const restoring = ref(false)
const deletedTime = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
})
const trashLocked = computed(() => busy.value || loadingTrash.value || !!trashReadError.value)
const visibleTrash = computed(() => {
  const query = trashQuery.value.trim().toLowerCase().replace(/\\/g, '/')
  return query ? trash.value.filter(item => item.originalPath.toLowerCase().includes(query)) : trash.value
})
const rowErrors = computed(() => new Map(errors.value.map(error => [error.path, error])))
const trashErrors = computed(() => {
  const ids = new Set(trash.value.map(item => item.id))
  return errors.value.filter(error => !ids.has(error.path))
})
watch(visibleTrash, entries => {
  // Never leave an invisible item selected for permanent deletion.
  const visible = new Set(entries.map(item => item.id))
  selectedTrash.value = selectedTrash.value.filter(id => visible.has(id))
}, { flush: 'sync' })

let trashRequest = 0
const reloadTrash = async (clearErrors = true) => {
  const request = ++trashRequest
  const source = root.value
  const current = () => request === trashRequest && isCurrent(source) && showTrash.value
  if (clearErrors) errors.value = []
  loadingTrash.value = true
  trashReadError.value = ''
  try {
    const entries = await invoke<TrashEntry[]>('list_library_trash', { libraryRoot: source })
    if (current()) trash.value = entries
  } catch (cause) {
    if (current()) trashReadError.value = '读取回收站失败，请刷新重试。' + String(cause)
  } finally { if (request === trashRequest) loadingTrash.value = false }
}
const openTrashList = (clearErrors: boolean) => {
  root.value = props.libraryRoot
  trashQuery.value = ''
  selectedTrash.value = []
  trash.value = []
  showTrash.value = true
  void reloadTrash(clearErrors)
}
const openTrash = () => { if (!busy.value) openTrashList(true) }
const restoreSelected = async (conflictId?: string) => {
  if (trashLocked.value || !showTrash.value || !isCurrent(root.value)) return
  const ids = conflictId ? [conflictId] : [...selectedTrash.value]
  if (!ids.length || (conflictId && !rowErrors.value.get(conflictId)?.nameConflict)) return
  const source = root.value
  restoring.value = true
  busy.value = true
  const finish = beginWindowSave()
  try {
    const result = await invoke<FileOperationResult>('restore_library_trash', { libraryRoot: source, ids, keepBoth: !!conflictId })
    if (!isCurrent(source)) return
    const retained = errors.value.filter(error => !ids.includes(error.path) && trash.value.some(entry => entry.id === error.path))
    await publish({ ...result, errors: [...retained, ...result.errors] }, 'restore')
    if (!isCurrent(source)) return
    await reloadTrash(false)
    if (result.items.length) {
      const text = conflictId ? '已恢复为 ' + searchResultPath(result.items[0].newPath, source) : '已恢复 ' + result.items.length + ' 项'
      fileOperationSuccess(message, text)
    }
  } catch (cause) { message.error(String(cause)) }
  finally { restoring.value = false; busy.value = false; finish() }
}
const purgeSelected = async () => {
  const source = root.value
  const ids = [...selectedTrash.value]
  if (!ids.length || trashLocked.value || !isCurrent(source)) return
  const entries = visibleTrash.value.filter(entry => ids.includes(entry.id))
  if (entries.length !== ids.length) return
  const approved = await confirmAppAction(dialog, {
    title: '永久删除回收项？',
    content: removalSummary(entries.map(entry => entry.originalPath + ' · ' + deletedTime.format(entry.deletedAt * 1000)), '删除后无法再从回收站恢复。'),
    positiveText: '永久删除', danger: true,
  })
  if (!approved || !isCurrent(source) || !showTrash.value || trashLocked.value ||
      ids.length !== selectedTrash.value.length || ids.some(id => !selectedTrash.value.includes(id))) return
  busy.value = true
  const finish = beginWindowSave()
  try {
    await invoke('purge_library_trash', { libraryRoot: source, ids })
    if (isCurrent(source)) fileOperationSuccess(message, '已永久删除所选项目')
  } catch (cause) { message.error(String(cause)) }
  finally {
    if (isCurrent(source)) await reloadTrash()
    busy.value = false
    finish()
  }
}
const locateUndoPath = computed(() => feedbackOperation.value === 'undo'
  ? errors.value.find(error => error.path && /已有后续修改|当前位置|原位置已有|整批尚未移动/.test(error.message))?.path : undefined)
const locateBlocked = () => {
  const path = locateUndoPath.value
  if (path) { showFeedback.value = false; emit('locate', path) }
}
const undoMove = async () => {
  if (!lastLibraryMove.value || !sameLibrary(lastLibraryMove.value.root, props.libraryRoot)) { await historyDialog.value?.open(true); return }
  feedbackOperation.value = 'undo'
  const last = lastLibraryMove.value
  if (busy.value) return
  if (last.renamed && last.items.length) {
    const parent = fileParent(last.items[0].oldPath)
    if (!last.items.every(item => sameLibrary(fileParent(item.oldPath), parent))) {
      // A single destination field cannot represent a multi-parent undo.
      await historyDialog.value?.open()
      return
    }
    openTransfer(last.items.map(item => item.newPath), 'move', parent, true)
    return
  }
  if (last.sortedAfter && !(showFeedback.value && retryUndo.value)) {
    const items = last.items
    const confirmed = await confirmAppAction(dialog, {
      title: '撤销之前的文件移动？',
      content: () => h('div', [
        '刚才只调整了排列顺序。此操作将移回以下文件，不会撤销排序。',
        h('div', { style: 'max-height: 30vh; overflow: auto; overflow-wrap: anywhere; margin-top: 8px' },
          items.map(item => h('div', searchResultPath(item.newPath, last.root) + ' → ' + searchResultPath(item.oldPath, last.root)))),
      ]),
      positiveText: '移回原位置', negativeText: '取消',
    })
    if (!confirmed || last !== lastLibraryMove.value || items !== last.items || !isCurrent(last.root)) return
  }
  if (!last || busy.value || !sameLibrary(last.root, props.libraryRoot) || !await props.beforeOperate(last.items.map(item => item.newPath), 'undo')) return
  if (busy.value || last !== lastLibraryMove.value || !sameLibrary(last.root, props.libraryRoot)) return
  const retained = showFeedback.value && retryUndo.value ? errors.value.filter(error => !canRetryFileError(error, 'undo')) : []
  if (!showFeedback.value || !retryUndo.value) completedItems.value = []
  const attempted = [...last.items]
  root.value = last.root; busy.value = true
  let finish: (() => void) | undefined
  let started = false
  try {
    const mode = await props.prepareUndo(attempted)
    if (!mode || !isCurrent(last.root) || last !== lastLibraryMove.value) return
    let result: FileOperationResult
    if (mode === 'review') {
      // Saving a linked draft invalidates the historical receipt. Use a new
      // reviewed move, but never accept an auto-renamed or different target.
      const request = { libraryRoot: last.root, paths: attempted.map(i => i.newPath), targetDir: fileParent(attempted[0].oldPath) }
      const approved = await reviewMove(request)
      if (!approved || !isCurrent(last.root) || last !== lastLibraryMove.value) return
      if (approved.rows.length !== attempted.length || !attempted.every(item => approved.rows.some(row =>
        sameLibrary(last.root + '/' + row.source, item.newPath) && sameLibrary(last.root + '/' + row.target, item.oldPath)))) {
        message.warning('原位置已变化，整批未移动。请在最近操作中查看当前位置。')
        return
      }
      finish = beginWindowSave('relocation')
      started = true
      result = await invoke<FileOperationResult>('transfer_library_items', { ...request, operation: 'move', approved })
    } else {
      finish = beginWindowSave('relocation')
      started = true
      result = await invoke<FileOperationResult>('undo_library_moves', { libraryRoot: root.value, items: attempted })
    }
    await publish(result, 'undo'); completedItems.value.push(...result.items)
    errors.value = mergeFileErrors(retained, result.errors)
    if (!result.errors.some(error => error.message.startsWith('整批尚未移动'))) {
      last.items = last.items.filter(item => result.errors.some(error => sameLibrary(error.path, item.newPath) && canRetryFileError(error, 'undo')))
    }
    if (!last.items.length) lastLibraryMove.value = null
    if (errors.value.length) { retryUndo.value = true; showFeedback.value = true } else { showFeedback.value = false; fileOperationSuccess(message, '已撤销上次移动') }
  } catch (cause) {
    if (!started) { message.error("尚未移动，请检查当前位置。" + String(cause)); return }
    errors.value = mergeFileErrors(retained, attempted.map(item => ({ path: item.newPath, message: `未收到完整操作结果：${String(cause)}`, disposition: 'needsReview' as const })))
    lastLibraryMove.value = null; retryUndo.value = true; showFeedback.value = true
  }
  finally { busy.value = false; finish?.() }
}
watch(() => props.libraryRoot, () => { showTransfer.value = false; showTrash.value = false; showFeedback.value = false })
defineExpose({ removing, openTransfer, openTrash, duplicate, recycle, undoMove, openRename, openRecovery, openHistory, showMoveOutcome })
</script>

<style scoped>
.target-directory {display:grid;gap:8px;min-width:0}
.directory-header {display:flex;justify-content:space-between;align-items:center;min-height:24px;gap:6px;flex-wrap:wrap}
.directory-field .n-input {min-width:0}
.transfer-selection {display:flex;align-items:baseline;gap:8px;min-width:0}
.transfer-selection .file-operation-selection {flex:1;min-width:0;margin:0}
.transfer-selection summary {cursor:pointer}
.transfer-selection ul {max-height:22dvh;overflow:auto;margin:6px 0 0;padding-inline-start:20px;font-size:12px;line-height:1.8;color:var(--theme-text-secondary)}
.file-operation-form, label { display: grid; gap: 8px; min-width: 0; }.file-operation-form { gap: 14px; }.file-operation-selection { margin: 0; overflow-wrap: anywhere; }.directory-field { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; }small, time, .empty-label { color: var(--theme-text-secondary); font-size: var(--text-compact); }.dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 12px; }.dialog-actions > span { flex: 1; }.operation-errors { max-height: 36vh; overflow: auto; padding: 9px; background: var(--theme-surface); border: var(--theme-border); border-radius: var(--theme-radius-sm); overflow-wrap: anywhere; }.operation-errors p { margin: 4px 0; }.trash-toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }.trash-list { max-height: 50vh; overflow: auto; display: grid; gap: 6px; }.trash-entry { display: flex; align-items: center; gap: 8px; padding: 10px 7px; background: var(--file-row-bg, var(--theme-surface)); border: var(--file-row-border); border-radius: var(--theme-radius-sm); }.trash-entry > span { min-width: 0; flex: 1; display: grid; gap: 4px; }.trash-entry strong, .trash-entry small { overflow-wrap: anywhere; }.trash-entry > svg, .trash-entry > input { flex-shrink: 0; }.trash-entry time { flex-shrink: 0; }.trash-entry input:focus-visible { outline: 2px solid var(--theme-primary); outline-offset: 2px; }

.trash-toolbar { gap: 9px; flex-wrap: wrap }
.trash-toolbar .n-input { flex: 1 1 152px; min-width: 0 }
.trash-toolbar span { font-size: var(--text-compact); white-space: nowrap }
.trash-row { min-width: 0 }
.trash-conflict { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 4px 8px 8px 32px; font-size: var(--text-compact); color: var(--theme-text-secondary); overflow-wrap: anywhere }
.trash-conflict .n-button { font-weight: 600 }
.trash-entry time { white-space: nowrap }
</style>
