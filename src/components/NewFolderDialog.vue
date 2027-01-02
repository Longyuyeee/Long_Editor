<template>
  <n-modal :show="true" preset="card" title="新建文件夹" class="new-folder-dialog"
    :style="{ width: 'min(438px, calc(100vw - 28px))', maxHeight: 'calc(100dvh - 28px)' }"
    :mask-closable="!busy" :close-on-esc="!busy && !composing" :closable="!busy"
    @update:show="visible => { if (!visible && !busy) emit('close') }" @after-enter="field?.focus()">
    <div class="folder-parent"><FolderOpen :size="16" aria-hidden="true" /><span>{{ location }}</span></div>
    <label for="new-folder-name">文件夹名称</label>
    <n-input ref="field" v-model:value="name" autofocus :disabled="busy" placeholder="例如：一月活动"
      :input-props="{ id: 'new-folder-name', 'aria-label': '文件夹名称', 'aria-invalid': !!feedback, 'aria-describedby': feedback ? 'folder-issue' : undefined }"
      :status="feedback ? 'error' : undefined" @update:value="error = ''"
      @compositionstart="composing = true" @compositionend="composing = false"
      @keydown.enter="submitOnEnter($event, create)" />
    <p v-if="feedback" id="folder-issue" role="alert">{{ feedback }}</p>
    <template #footer>
      <div class="folder-actions">
        <n-button :disabled="busy" @click="emit('close')">取消</n-button>
        <n-button type="primary" :disabled="!valid || busy" :loading="busy" @click="create">创建</n-button>
      </div>
    </template>
  </n-modal>
</template>
<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NButton, NInput, NModal } from 'naive-ui'
import { FolderOpen } from 'lucide-vue-next'
import { submitOnEnter } from '../utils/submitOnEnter'
import { validateLibraryName } from '../utils/libraryItemName'
import { searchResultPath } from '../utils/searchResultPath'
import { sameLibrary } from '../services/libraryFileOperations'

const props = defineProps<{ root: string; parent: string; createFolder: (name: string) => Promise<void> }>()
const emit = defineEmits<{ close: [] }>()
const name = ref(''), error = ref(''), busy = ref(false), composing = ref(false)
const field = ref<InstanceType<typeof NInput> | null>(null)
const location = computed(() => sameLibrary(props.root, props.parent)
  ? '资料库根目录' : searchResultPath(props.parent, props.root).split('/').join(' / '))
const feedback = computed(() => {
  if (!name.value) return ''
  const validation = validateLibraryName(name.value)
  if (!validation.valid) return validation.message
  if (name.value.startsWith('.') && name.value.toLowerCase() !== '.assets') return '该名称会隐藏文件夹，请换个名称。'
  return error.value
})
const valid = computed(() => Boolean(name.value && !feedback.value))
async function create() {
  if (busy.value || !valid.value || composing.value) return
  busy.value = true
  try {
    await props.createFolder(name.value)
  } catch (cause) {
    error.value = String(cause)
    busy.value = false
    await nextTick()
    field.value?.focus()
  }
}
</script>
<style scoped>
.folder-parent { display:flex; align-items:center; gap:8px; color:var(--theme-text-secondary); margin-bottom:14px; font-size:13px; }
.folder-parent svg { flex:none; }
.folder-parent span { overflow-wrap:anywhere; max-height:4.5em; overflow:auto; }
label { display:block; margin-bottom:6px; font-size:13px; }
p { color:color-mix(in srgb, var(--theme-text, currentColor) 38%, #ee3a50); margin:6px 0 0; font-size:13px; overflow-wrap:anywhere; }
.folder-actions { display:flex; justify-content:flex-end; gap:10px; }
</style>
