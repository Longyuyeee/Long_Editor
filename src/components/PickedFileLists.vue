<template>
  <div v-if="groups.length || picks.unavailable" class="picked-lists">
    <div class="picked-heading">手选清单</div>
    <small v-if="picks.unavailable" role="status">暂时无法读取已保存的清单</small>
    <button v-for="group in groups" :key="group.name" class="picked-row" @click="show(group.name)">
      <component :is="group.name ? ListChecks : ListPlus" :size="16" />
      <span>{{ group.name || '临时集合' }}</span><small>{{ group.paths.length }}</small><ChevronRight :size="14" />
    </button>
    <n-modal v-if="selected" :show="true" preset="card" class="picked-files-dialog" :title="selected.name || '临时集合'"
      :style="{width:'min(500px, 94vw)'}" :header-style="{overflowWrap:'anywhere'}"
      @update:show="value => {if (!value) close()}">
      <div class="picked-files">
        <div v-for="path in selected.paths" :key="path" class="picked-file">
          <button class="file-open" @click="open(path)">
            <FileText :size="16" />
            <span>{{ fileName(path) }}<small>{{ parent(path) }}</small></span>
          </button>
          <n-button quaternary circle size="small" :aria-label="'从清单移除 '+fileName(path)" @click="remove(path)"><X :size="16" /></n-button>
        </div>
      </div>
      <template #footer>
        <form v-if="naming" class="picked-actions" @submit.prevent="save">
          <n-input ref="input" v-model:value="name" aria-label="清单名称" placeholder="清单名称" :maxlength="80" />
          <n-button @click="naming=false">取消</n-button>
          <n-button attr-type="submit" type="primary" :disabled="!name.trim()">保存</n-button>
        </form>
        <div v-else class="picked-actions">
          <n-button quaternary @click="clear">{{ selected.name ? '删除清单' : '清空' }}</n-button>
          <n-button @click="bundle">打包项目…</n-button>
          <n-button v-if="!selected.name" type="primary" @click="beginNaming">命名并保留</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NModal, NButton, NInput, useDialog, useMessage, type InputInst } from 'naive-ui'
import { ListChecks, ListPlus, ChevronRight, FileText, X } from 'lucide-vue-next'
import { filePicks, saveFileList, removePick } from '../services/filePicks'
import { toCollectionRelativePath } from '../utils/savedCollections'
import { useAppStore } from '../store/app'
const props = defineProps<{root:string}>()
const emit = defineEmits<{open:[path:string];bundle:[paths:string[]]}>()
function bundle(){if(selected.value){emit('bundle',[...selected.value.paths]);close()}}
const message = useMessage(), dialog = useDialog(), store = useAppStore()
const picks = computed(()=>filePicks(props.root))
const groups = computed(()=>picks.value.temporary.length
  ? [{name:'',paths:picks.value.temporary},...picks.value.lists] : picks.value.lists)
const active = ref<string|null>(null)
const selected = computed(()=>groups.value.find(list=>list.name===active.value))
const naming = ref(false), name = ref(''), input = ref<InputInst>()
const fileName = (path:string) => path.split(/[\\/]/).pop()
const parent = (path:string) => toCollectionRelativePath(props.root,path).split('/').slice(0,-1).join(' / ') || '资料库根目录'
const close = () => { active.value=null; naming.value=false; name.value='' }
const show = (key:string) => { close(); active.value=key }
const open = (path:string) => { close(); emit('open',path) }
const beginNaming = async () => { naming.value=true; await nextTick(); input.value?.focus() }
function save() {
  try {
    saveFileList(props.root,name.value)
    close()
    message.success('已保存到手选清单')
  } catch (e) { message.error((e as Error).message) }
}
function remove(path:string) {
  if (!selected.value) return
  if (selected.value.name && selected.value.paths.length === 1) return clear()
  try {
    removePick(props.root,selected.value.name,path)
    if (!selected.value) close()
  } catch (e) { message.error((e as Error).message) }
}
function clear() {
  const list=selected.value, root=props.root
  if (!list) return
  dialog.warning({
    title:list.name ? '删除「'+list.name+'」？' : '清空临时集合？',
    content:'只移除清单中的记录，原文件会保留。',positiveText:list.name?'删除清单':'清空',negativeText:'取消',
    onPositiveClick:()=>{
      if (root!==store.libraryPath || list.paths!==selected.value?.paths) return
      try { removePick(root,list.name); close() }
      catch (e) { message.error((e as Error).message) }
    },
  })
}
</script>

<style scoped>
.picked-lists { margin:0 0 10px; display:grid; grid-template-columns:minmax(0,1fr); gap:4px; }
.picked-heading,small { color:var(--theme-text-secondary); font-size:var(--text-compact,12px); }
.picked-heading { font-weight:600; margin-bottom:3px; }
.picked-row,.file-open,.picked-file,.picked-actions { display:flex; align-items:center; gap:8px; min-width:0; }
.picked-row,.file-open { width:100%; text-align:left; padding:8px; background:transparent; color:inherit; border:0; border-radius:var(--theme-radius-sm); font:inherit; cursor:pointer; }
.picked-row { border:var(--theme-border); }
.picked-row:hover,.file-open:hover { background:rgba(var(--theme-primary-rgb),.09); }
svg { color:var(--theme-primary); flex:none; }
span { flex:1; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
small { display:block; overflow:hidden; text-overflow:ellipsis; }
.picked-files { max-height:50vh; overflow:auto; }
.picked-actions { justify-content:space-between; }
</style>
