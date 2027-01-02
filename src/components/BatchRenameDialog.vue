<template>
  <FileMoveRecoveryDialog :library-root="libraryRoot" :recovery-id="recoveryId" @close="recoveryId = ''" @resolved="finishReview" />
  <n-modal :show="show" preset="card" title="批量重命名" class="batch-rename-dialog" :style="{ width: 'min(780px, calc(100vw - 28px))' }" :mask-closable="!busy" :closable="!busy" :close-on-esc="!busy" @update:show="value => { if (!busy) show = value }">
    <form id="batch-rename-form" @keydown.capture="handleRuleKey" @submit.prevent="execute">
      <div v-if="pending.length" class="rename-rule">
        <label>修改方式<n-select v-model:value="rule.mode" :disabled="busy" :options="modes" :consistent-menu-width="false" /></label>
        <template v-if="rule.mode === 'text'"><label>名称前添加<n-input ref="prefixInput" v-model:value="rule.prefix" autofocus :disabled="busy" :input-props="{ 'aria-label': '名称前添加' }" placeholder="例如：项目-" /></label><label>名称后添加<n-input v-model:value="rule.suffix" :disabled="busy" :input-props="{ 'aria-label': '名称后添加' }" placeholder="例如：-定稿" /></label></template>
        <template v-else-if="rule.mode === 'replace'"><label>查找文字<n-input v-model:value="rule.find" :disabled="busy" :input-props="{ 'aria-label': '查找文字' }" /></label><label>替换为<n-input v-model:value="rule.replacement" :disabled="busy" :input-props="{ 'aria-label': '替换为' }" placeholder="留空则删除找到的文字" /></label></template>
        <template v-else><label>起始序号<n-input-number v-model:value="rule.start" :disabled="busy" :min="0" :max="99999999" :precision="0" /></label><label>最少位数<n-input-number v-model:value="rule.digits" :disabled="busy" :min="1" :max="8" :precision="0" /></label><label>序号位置<n-select v-model:value="rule.position" :disabled="busy" :options="positions" /></label></template>
      </div>
      <div class="rename-summary" role="status">
        <span>已选 {{ originalCount }} 项 · 保留扩展名</span>
        <span v-if="previewing">正在预览…</span>
        <span v-else class="rename-counts">
          <span v-if="completed">{{ completed }} 项已完成</span>
          <span v-if="ready.length">{{ ready.length }} 项可修改</span>
          <span v-if="reviewCount">{{ reviewCount }} 项需核对</span>
          <button v-if="blocked" class="jump-conflict" type="button" @click="jumpConflict">{{ blocked }} 项需调整 ↓</button>
          <span v-if="unchanged">{{ unchanged }} 项未变化</span>
        </span>
      </div>
      <p v-if="reviewCount" class="rename-review-note">需核对项保留原结果和记录，不会随重试或规则调整再次修改。</p>
      <p v-if="error" class="rename-error" role="alert">{{ error }}</p>
      <div ref="previewList" class="rename-preview" role="region" aria-label="文件名预览" tabindex="0" :aria-busy="previewing">
        <div class="rename-head"><span>原名称</span><span>新名称</span></div>
        <div v-for="row in rows" :key="row.path" class="rename-row" :data-state="row.status" :tabindex="row.status === 'error' ? -1 : undefined" :class="{ 'has-error': row.status === 'error' || row.status === 'review', 'needs-review': row.status === 'review', completed: row.status === 'done' }">
          <span class="rename-old">{{ filename(row.path) }}<small v-if="multipleParents">{{ relativeParent(row.path) }}</small></span>
          <span v-if="row.status === 'unchanged'" aria-label="名称未变化" class="same-name">—</span>
          <span v-else>
            <strong>{{ row.newName }}</strong>
            <small v-if="row.message">{{ row.message }}</small>
            <n-button v-if="row.recoveryId" size="small" @click="recoveryId = row.recoveryId">核对状态…</n-button>
            <small v-else-if="row.status === 'done'">已完成</small>
          </span>
        </div>
      </div>
    </form>
    <template #footer>
      <div class="rename-actions">
        <n-button :disabled="busy || previewing || !pending.length" @click="refresh">刷新预览</n-button>
        <span></span>
        <n-button :disabled="busy" @click="show = false">{{ reviewCount || (completed && pending.length) ? '关闭' : completed ? '完成' : '取消' }}</n-button>
        <n-button v-if="!attemptedOnce || ready.length" ref="submitButton" type="primary" attr-type="submit" form="batch-rename-form" :disabled="previewing || !ready.length" :loading="busy">{{ actionLabel }}</n-button>
      </div>
    </template>
  </n-modal>
</template>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { NModal, NButton, NInput, NSelect, NInputNumber } from 'naive-ui'
import FileMoveRecoveryDialog from './FileMoveRecoveryDialog.vue'
import { fileStylePathKey } from '../utils/fileDisplayStyles'
import { searchResultPath } from '../utils/searchResultPath'
import { invoke } from '../services/tauriRuntime'
import { fileOperationBusy as busy, sameLibrary, topLevelPaths, fileParent, canRetryFileError, type FileOperation, type FileOperationResult } from '../services/libraryFileOperations'
import { beginWindowSave } from '../services/windowDrafts'
const props = defineProps<{ libraryRoot: string; beforeOperate: (paths: string[], operation: FileOperation) => Promise<boolean>; afterOperate: (result: FileOperationResult, operation: FileOperation) => Promise<void> }>()
type Row = { path: string; newName: string; status: 'ready' | 'unchanged' | 'error' | 'done' | 'review'; message: string; recoveryId?: string }
const show = ref(false), root = ref(''), pending = ref<string[]>([]), rows = ref<Row[]>([]), previewing = ref(false), error = ref('')
import { useFileMoveReview } from '../services/fileMoveReview'
const reviewMove = useFileMoveReview()
const attemptedOnce = ref(false)
const recoveryId = ref('')
const finishReview = (id: string) => { for (const row of rows.value) if (row.recoveryId === id) { row.message = '已核对，按当前位置保留'; row.recoveryId = undefined } recoveryId.value = '' }
const rule = reactive({ mode: 'text', prefix: '', suffix: '', find: '', replacement: '', start: 1 as number | null, digits: 2 as number | null, position: 'prefix' })
const modes = [{ label: '添加文字', value: 'text' }, { label: '查找替换', value: 'replace' }, { label: '添加序号', value: 'number' }]
const positions = [{ label: '名称前', value: 'prefix' }, { label: '名称后', value: 'suffix' }]
const ready = computed(() => rows.value.filter(row => row.status === 'ready'))
const completed = computed(() => rows.value.filter(row => row.status === 'done').length)
const reviewCount = computed(() => rows.value.filter(row => row.status === 'review').length)
const multipleParents = computed(() => new Set(rows.value.map(row => fileParent(row.path))).size > 1)
const filename = (path: string) => path.split(/[\\/]/).pop() || path
const relativeParent = (path: string) => fileParent(searchResultPath(path, root.value)) || '资料库根目录'
const prefixInput = ref<InstanceType<typeof NInput> | null>(null)
const previewList = ref<HTMLElement | null>(null)
const submitButton = ref<InstanceType<typeof NButton> | null>(null)
const originalCount = ref(0)
const positionsByPath = new Map<string, number>()
const indexFor = (path: string) => positionsByPath.get(fileStylePathKey(path)) ?? -1
const blocked = computed(() => rows.value.filter(row => row.status === 'error').length)
const unchanged = computed(() => rows.value.filter(row => row.status === 'unchanged').length)
const actionLabel = computed(() => {
  if (attemptedOnce.value && ready.value.every(row => row.message)) return `重试未执行的 ${ready.value.length} 项`
  return (blocked.value ? '仅重命名 ' : '重命名 ') + ready.value.length + ' 项'
})
const jumpConflict = () => {
  const row = previewList.value?.querySelector<HTMLElement>('.rename-row[data-state="error"]')
  row?.focus({ preventScroll: true })
  row?.scrollIntoView({ block: 'center' })
}

let generation = 0, timer: ReturnType<typeof setTimeout> | undefined
let confirmFrom: HTMLElement | null = null
const refresh = async () => {
  clearTimeout(timer)
  timer = undefined
  if (!show.value || busy.value || !pending.value.length) return
  const token = ++generation
  previewing.value = true
  error.value = ''
  const paths = [...pending.value]
  const options = {
    ...rule, start: rule.start ?? 1, digits: rule.digits ?? 2,
    sequenceOffsets: rule.mode === 'number' ? paths.map(indexFor) : undefined,
  }
  try {
    const next = await invoke<Row[]>('preview_library_renames', { libraryRoot: root.value, paths, rule: options })
    if (token !== generation || !show.value) return
    const fixed = rows.value.filter(row => row.status === 'done' || row.status === 'review')
    rows.value = [...fixed, ...next].sort((a, b) => indexFor(a.path) - indexFor(b.path))
  } catch (cause) {
    if (token === generation) {
      error.value = '无法预览：' + String(cause)
      rows.value = rows.value.filter(row => row.status === 'done' || row.status === 'review')
    }
  } finally {
    if (token === generation) {
      previewing.value = false
      const from = confirmFrom
      confirmFrom = null
      await nextTick()
      if (from && document.activeElement === from && token === generation && show.value) {
        if (blocked.value) jumpConflict()
        else if (ready.value.length) submitButton.value?.$el?.focus()
      }
    }
  }
}
watch(rule, () => {
  if (!show.value || busy.value || !pending.value.length) return
  ++generation
  confirmFrom = null
  previewing.value = true
  clearTimeout(timer)
  timer = setTimeout(refresh, 180)
}, { flush: 'sync' })

// A quick Enter must never apply the previous preview. Let the user see
// the latest names and explicitly confirm before any files change.
const handleRuleKey = (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || busy.value) return
  const input = event.target
  if (!(input instanceof HTMLInputElement) || !input.closest('.rename-rule') || input.closest('.n-base-selection')) return
  if (input.closest('.n-input-number')) return
  event.preventDefault()
  if (event.repeat) return
  if (previewing.value) {
    confirmFrom = input
    if (timer) void refresh()
  } else if (blocked.value) jumpConflict()
  else if (ready.value.length) void execute()
}
const open = (paths: string[]) => {
  if (busy.value) return
  clearTimeout(timer)
  ++generation
  Object.assign(rule, { mode: 'text', prefix: '', suffix: '', find: '', replacement: '', start: 1, digits: 2, position: 'prefix' })
  root.value = props.libraryRoot
  pending.value = topLevelPaths(paths)
  positionsByPath.clear()
  pending.value.forEach((path, i) => positionsByPath.set(fileStylePathKey(path), i))
  originalCount.value = pending.value.length
  rows.value = []
  error.value = ''
  attemptedOnce.value = false
  show.value = true
  void refresh()
  void nextTick(() => prefixInput.value?.focus())
}
const execute = async () => {
  if (busy.value || previewing.value || !ready.value.length || !sameLibrary(root.value, props.libraryRoot)) return
  const token = generation
  const selected = ready.value.map(row => ({ path: row.path, newName: row.newName }))
  if (!await props.beforeOperate(selected.map(row => row.path), 'rename') || !show.value || !sameLibrary(root.value, props.libraryRoot) || busy.value || generation !== token) return
  busy.value = true; error.value = ''
  const finish = beginWindowSave('relocation')
  let submitted = false
  try {
    const libraryRoot = root.value
    const approved = await reviewMove({ libraryRoot, paths: selected.map(item => item.path), newNames: selected.map(item => item.newName) })
    if (!approved || !show.value || !sameLibrary(libraryRoot, props.libraryRoot)) return
    submitted = attemptedOnce.value = true
    const result = await invoke<FileOperationResult>('rename_library_items', { libraryRoot, items: selected, approved })
    for (const row of rows.value) {
      const done = result.items.find(item => sameLibrary(item.oldPath, row.path)), failed = result.errors.find(item => sameLibrary(item.path, row.path))
      if (done) { row.status = 'done'; row.message = ''; pending.value = pending.value.filter(path => !sameLibrary(path, row.path)) }
      else if (failed) {
        const retryable = canRetryFileError(failed, 'rename')
        row.status = retryable ? 'ready' : 'review'
        row.recoveryId = failed.recoveryId
        row.message = `${retryable ? '未执行' : '需核对'} · ${failed.message}${failed.recoveryId ? `（核对记录：${failed.recoveryId}）` : ''}`
        if (!retryable) pending.value = pending.value.filter(path => !sameLibrary(path, row.path))
      } else if (selected.some(item => sameLibrary(item.path, row.path))) {
        row.status = 'review'; row.message = '需核对 · 未返回此项的完整结果，不直接重试。'
        pending.value = pending.value.filter(path => !sameLibrary(path, row.path))
      }
    }
    if (sameLibrary(root.value, props.libraryRoot) && result.items.length) {
      try { await props.afterOperate(result, 'rename') }
      catch { error.value = '重命名结果已保留，但界面刷新未完成；请刷新资料库核对显示，不要重复操作已完成项。' }
    }
    if (result.errors.length || reviewCount.value) error.value = `${completed.value} 项已完成，${ready.value.length} 项未执行，${reviewCount.value} 项需核对。只重试明确未执行的项目；需核对项保留记录，不重复修改。`
  } catch (cause) {
    if (!submitted) {
      error.value = '尚未重命名，请重新预览。' + String(cause)
      return
    }
    for (const row of rows.value) if (row.status !== 'done' && selected.some(item => sameLibrary(item.path, row.path))) {
      row.status = 'review'; row.message = `需核对 · 未收到完整结果：${String(cause)}`
      pending.value = pending.value.filter(path => !sameLibrary(path, row.path))
    }
    error.value = '未收到完整重命名结果，请先核对文件状态；这些项目不会直接重试。'
  }
  finally { busy.value = false; finish() }
}
watch(() => props.libraryRoot, () => { show.value = false })
watch(show, value => { if (!value) { clearTimeout(timer); confirmFrom = null; ++generation; previewing.value = false } })
onBeforeUnmount(() => { clearTimeout(timer); ++generation })
defineExpose({ open })
</script>
<style scoped>
.rename-review-note { color: var(--theme-text-secondary); font-size: var(--text-compact); }.needs-review small { color: var(--theme-warning, #a66a17); }
.rename-rule { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }.rename-rule label { display: grid; gap: 6px; min-width: 0; }.rename-rule label:first-child { grid-column: 1 / -1; }.rename-summary { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; margin: 16px 0 8px; color: var(--theme-text-secondary); font-size: var(--text-compact); }.rename-preview { max-height: 44vh; overflow: auto; border: var(--theme-border); border-radius: var(--theme-radius-sm); }.rename-head, .rename-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; padding: 10px 12px; }.rename-head { color: var(--theme-text-secondary); background: var(--theme-surface); position: sticky; top: 0; }.rename-row { border-top: var(--theme-border); }.rename-row > span { min-width: 0; overflow-wrap: anywhere; }.rename-row strong { font-weight: 500; }.rename-row small { display: block; margin-top: 4px; color: var(--theme-text-secondary); font-size: var(--text-compact); }.has-error small, .rename-error { color: var(--theme-error, #d03050); }.completed strong { color: var(--theme-primary); }.rename-error { overflow-wrap: anywhere; }.rename-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }.rename-actions > span { flex: 1; }@media (max-width: 600px) { .rename-rule { grid-template-columns: minmax(0, 1fr); gap: 8px; }.rename-preview { max-height: 32vh; }.rename-head, .rename-row { padding: 8px; gap: 8px; } }

.rename-summary .rename-counts {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.jump-conflict {padding:0;background:transparent;border:0;font:inherit;text-decoration:underline;cursor:pointer;color:var(--theme-error,#cb3747)}
.rename-row:focus-visible {outline:2px solid var(--theme-primary);outline-offset:-2px}
.same-name {color:var(--theme-text-secondary)}
#batch-rename-form .rename-rule {grid-template-columns:minmax(132px,.75fr) repeat(2,minmax(0,1fr))}
#batch-rename-form .rename-rule:has(label:nth-child(4)) {grid-template-columns:repeat(4,minmax(0,1fr))}
#batch-rename-form .rename-rule label:first-child {grid-column:auto}
#batch-rename-form .rename-rule label {grid-template-columns:minmax(0,1fr)}
#batch-rename-form .rename-preview {grid-auto-rows:max-content;scroll-padding-top:34px}
@media(max-width:709px) {
  #batch-rename-form .rename-rule, #batch-rename-form .rename-rule:has(label:nth-child(4)) {
    grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px;padding:6px
  }
  #batch-rename-form .rename-rule:not(:has(label:nth-child(4))) label:first-child {grid-column:1 / -1}
  #batch-rename-form .rename-rule label {gap:3px;font-size:12px}
  #batch-rename-form .rename-summary {margin:7px 0;gap:4px}
  #batch-rename-form .rename-preview {max-height:clamp(104px,calc(100dvh - 312px),50dvh)}
  #batch-rename-form .rename-row, #batch-rename-form .rename-head {padding:6px 8px;gap:8px}
  .rename-actions {gap:6px;margin-top:0}
}
</style>
