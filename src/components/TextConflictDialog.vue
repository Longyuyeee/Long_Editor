<template>
  <n-modal :show="true" preset="card" :title="unavailable ? '暂时无法读取原文件' : '文件已在其他地方修改'" class="text-conflict-dialog" :style="{ width: 'min(940px,94vw)' }" :mask-closable="false" :closable="!busy" :close-on-esc="!busy" @close="$emit('close')" @update:show="value => { if (!value) $emit('close') }">
    <div class="conflict-identity"><FileWarning :size="17" aria-hidden="true" /><strong>{{ path.split(/[\\/]/).pop() }}</strong><span>{{ formatUncertain ? '部分格式无法还原，副本和历史将按左侧内容保留' : '当前编辑内容仍保留' }}</span></div>
    <p v-if="loading" role="status">正在读取磁盘最新内容…</p>
    <TextDiff v-else-if="snapshot" :current="draft" :target="snapshot.content" current-label="当前编辑内容" target-label="磁盘最新内容" :busy="busy" />
    <div v-else-if="unavailable" class="missing-source">
      <p>原文件可能已移动、删除或断开连接。可以换个位置保存 UTF-8 副本，或恢复文件后重新比较。</p>
      <details><summary>查看原位置和错误</summary>{{ path }}<br>{{ readFailure }}</details>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <template #footer>
      <div class="conflict-actions">
        <n-button v-if="!snapshot || error" :disabled="busy" :loading="loading" @click="read">重新比较</n-button>
        <n-button v-if="snapshot" :disabled="busy || loading" :loading="action === 'reload' && busy" @click="resolve('reload')">使用磁盘版本</n-button>
        <n-button v-if="snapshot" :disabled="busy || loading" :loading="action === 'copy' && busy" @click="resolve('copy')">另存当前副本</n-button>
        <n-button :type="unavailable ? 'default' : 'primary'" :disabled="busy" @click="$emit('close')">继续编辑</n-button>
        <n-button v-if="unavailable || (snapshot && error)" type="primary" :loading="busy && action === 'choose'" :disabled="busy" @click="saveElsewhere">选择位置另存副本</n-button>
      </div>
      <p v-if="snapshot" class="conflict-hint">{{ libraryRoot && ['markdown','plain-text'].includes(formatId) ? '使用磁盘版本前先将当前草稿保留在历史中。' : '使用磁盘版本前，先将当前草稿保留为同目录副本。' }}另存副本保留两份文件。</p>
    </template>
  </n-modal>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { NButton, NModal } from 'naive-ui'
import { invoke, invokeWithTimeout } from '../services/tauriRuntime'
import { beginWindowSave } from '../services/windowDrafts'
import { FileWarning } from 'lucide-vue-next'
import TextDiff from './TextDiff.vue'
export interface ConflictSnapshot { content: string; signature: string; contentDigest: string; encoding: string; bom: string; lineEnding: string; hasFinalNewline: boolean; size: number; modified: number; readOnlyReason?: string | null; path: string; encodingConfidence?: string }
const props = defineProps<{ path: string; libraryRoot?: string; draft: string; formatUncertain?: boolean; formatId: string; readEncoding?: string; savePolicy?: Record<string, unknown>; isCurrent: () => boolean }>()
const emit = defineEmits<{ close: []; reload: [snapshot: ConflictSnapshot, protectedCopy?: string]; copy: [path: string] }>()
const loading = ref(false), busy = ref(false), error = ref(''), action = ref(''), snapshot = ref<ConflictSnapshot | null>(null)
const readFailure = ref('')
const unavailable = computed(() => !loading.value && !snapshot.value && !!readFailure.value)
let disposed = false, generation = 0
const args = () => ({ path: props.path, ...(props.libraryRoot ? { libraryRoot: props.libraryRoot } : {}), formatId: props.formatId, readOptions: props.readEncoding ? { encoding: props.readEncoding } : undefined })
const errorText = (cause: unknown) => (cause as { message?: string })?.message || String(cause)
const read = async () => {
  if (busy.value || loading.value) return
  const token = ++generation; loading.value = true; error.value = ''; readFailure.value = ''; snapshot.value = null
  try {
    const result = await invokeWithTimeout<ConflictSnapshot>(props.libraryRoot ? 'read_text_document' : 'read_external_text_document', args(), 8000)
    if (!disposed && token === generation) snapshot.value = result
  } catch (cause) { if (!disposed && token === generation) readFailure.value = errorText(cause) || '文件不可用' }
  finally { if (!disposed && token === generation) loading.value = false }
}
const saveElsewhere = async () => {
  if (busy.value || loading.value) return
  if (!props.isCurrent()) { error.value = '文稿已变化，请关闭后重新保存。'; return }
  const finish = beginWindowSave()
  busy.value = true
  action.value = 'choose'
  error.value = ''
  try {
    const copy = await invoke<string | null>('save_text_draft_copy', { path: props.path, content: props.draft })
    if (!copy || disposed) return
    if (!props.isCurrent()) { error.value = `已另存副本：${copy}。之后的修改仍在编辑器中。`; return }
    emit('copy', copy)
  } catch (cause) {
    if (!disposed) error.value = errorText(cause)
  } finally {
    busy.value = false
    finish()
  }
}
const resolve = async (mode: 'reload' | 'copy') => {
  if (!snapshot.value || busy.value || loading.value) return
  if (!props.isCurrent()) { error.value = '编辑内容或文件已变化，请关闭后重新比较。当前修改仍保留。'; return }
  const draft = props.draft, signature = snapshot.value.signature
  busy.value = true; action.value = mode; error.value = ''; const finish = beginWindowSave()
  try {
    const result = await invoke<{ snapshot: ConflictSnapshot; copyPath: string | null }>('resolve_text_conflict', { ...args(), libraryRoot: props.libraryRoot || null, expectedSignature: signature, currentDraft: draft, action: mode, savePolicy: props.savePolicy })
    if (disposed) return
    if (!props.isCurrent()) { error.value = result.copyPath ? `副本已创建：${result.copyPath}；新增编辑仍保留。` : '草稿已保留为历史；编辑内容已变化，未替换。请关闭后重新比较。'; return }
    if (mode === 'reload') emit('reload', result.snapshot, result.copyPath || undefined)
    else if (result.copyPath) emit('copy', result.copyPath)
  } catch (cause) { if (!disposed) error.value = errorText(cause) }
  finally { busy.value = false; finish() }
}
onMounted(read)
onBeforeUnmount(() => { disposed = true; ++generation })
</script>
<style scoped>
.missing-source { overflow-wrap: anywhere; }
.missing-source details { color: var(--theme-text-secondary); font-size: var(--text-sm); }
.missing-source summary { cursor: pointer; }
.conflict-identity{display:flex;gap:12px;flex-wrap:wrap;overflow-wrap:anywhere}.conflict-identity span,.conflict-hint{color:var(--theme-text-secondary);font-size:var(--text-sm)}.conflict-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:20px}[role=alert]{color:var(--status-danger)}
</style>
