<template>
  <section class="move-impact">
    <p v-if="blocked">部分链接需要核对，文件和原文均未更改。</p>
    <p v-else>将同步更新 {{ summary.files }} 份文件中的 {{ summary.count }} 处引用。</p>
    <div ref="list" class="impact-list" tabindex="0" aria-label="受影响的文件">
      <div v-for="row in visibleRows" :key="row.source" class="impact-item">
        <strong>{{ row.source }} → {{ row.target }}</strong>
        <div v-for="(warning, i) in row.warnings" :key="i" class="impact-warning">
          <div>{{ warning.path }} 第 {{ warning.line }} 行</div>
          <div class="impact-detail">{{ warning.reason }} · {{ warning.target }}</div>
          <button type="button" class="impact-inspect" :aria-expanded="selected === warning" @click="inspect(warning)">
            {{ selected === warning ? '收起原文' : '查看原文' }}
          </button>
          <div v-if="selected === warning" aria-live="polite">
            <span v-if="status">{{ status }}</span>
            <template v-else>
              <small>磁盘上已保存的内容</small>
              <pre>{{ excerpt }}</pre>
            </template>
          </div>
        </div>
        <div v-for="doc in row.documents" :key="doc.path" class="impact-document">
          <span>{{ doc.path }}</span><span>{{ doc.count }} 处</span>
        </div>
      </div>
    </div>
    <nav v-if="pages > 1" class="impact-paging" aria-label="引用分页">
      <n-button size="small" :disabled="!page" @click="turn(-1)">上一页</n-button>
      <span>{{ page + 1 }} / {{ pages }}</span>
      <n-button size="small" :disabled="page + 1 === pages" @click="turn(1)">下一页</n-button>
    </nav>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { NButton } from 'naive-ui'
import { invoke } from '../services/tauriRuntime'
import type { MoveImpactRow, MoveWarning } from '../services/fileMoveReview'

const props = defineProps<{ libraryRoot: string; rows: MoveImpactRow[]; blocked: boolean }>()
const selected = shallowRef<MoveWarning>()
const excerpt = ref(''), status = ref(''), page = ref(0)
const list = ref<HTMLElement>()
const pageSize = 30
const summary = computed(() => {
  let count = 0, entries = 0
  const paths = new Set<string>()
  for (const row of props.rows) {
    entries += row.warnings.length + row.documents.length
    for (const doc of row.documents) {
      paths.add(doc.path)
      count += doc.count
    }
  }
  return { count, files: paths.size, entries }
})
const pages = computed(() => Math.ceil(summary.value.entries / pageSize))
const visibleRows = computed(() => {
  const rows: MoveImpactRow[] = []
  let skip = page.value * pageSize, limit = pageSize
  for (const row of props.rows) {
    const length = row.warnings.length + row.documents.length
    if (skip >= length) { skip -= length; continue }
    const warnings = row.warnings.slice(skip, skip + limit)
    const start = Math.max(0, skip - row.warnings.length)
    const documents = row.documents.slice(start, start + limit - warnings.length)
    rows.push({ ...row, documents, warnings })
    limit -= warnings.length + documents.length
    if (!limit) break
    skip = 0
  }
  return rows
})
let request = 0
function turn(delta: number) {
  request++
  selected.value = undefined
  page.value += delta
  if (list.value) list.value.scrollTop = 0
}
async function inspect(warning: MoveWarning) {
  const token = ++request
  if (selected.value === warning) { selected.value = undefined; return }
  selected.value = warning
  status.value = '正在读取…'
  try {
    const text = await invoke<string>('preview_library_move_reference', { libraryRoot: props.libraryRoot, warning })
    if (token !== request) return
    excerpt.value = text
    status.value = ''
  } catch (error) {
    if (token === request) status.value = String(error)
  }
}
</script>

<style scoped>
.move-impact p { margin: 0 0 8px; }
.impact-list { max-height: min(42vh, 360px); overflow: auto; overscroll-behavior: contain; }
.impact-item { overflow-wrap: anywhere; padding: 8px 4px; }
.impact-item + .impact-item { border-top: 1px solid color-mix(in srgb, currentColor 16%, transparent); }
.impact-document, .impact-paging { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 6px; }
.impact-document span:last-child { flex-shrink: 0; font-variant-numeric: tabular-nums; }
.impact-warning { margin-top: 8px; padding-inline-start: 10px; border-inline-start: 2px solid var(--primary-color, currentColor); }
.impact-detail { opacity: .82; }
.impact-inspect { color: var(--primary-color, currentColor); background: none; border: 0; padding: 4px 0; font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.impact-warning pre { margin: 3px 0; padding: 8px; background: color-mix(in srgb, currentColor 7%, transparent); white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
