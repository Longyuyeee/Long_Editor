<template>
  <section class="move-impact">
    <p v-if="blocked">部分链接无法确定目标。文件和原文均未更改。</p>
    <p v-else>将同步更新 {{ files }} 份文件中的 {{ count }} 处引用。</p>
    <div class="impact-list" tabindex="0" aria-label="受影响的文件">
      <div v-for="row in rows" :key="row.source" class="impact-item">
        <strong>{{ row.source }} → {{ row.target }}</strong>
        <div v-for="warning in row.warnings" :key="warning" class="impact-warning">{{ warning }}</div>
        <div v-for="doc in row.documents" :key="doc.path" class="impact-document">
          <span>{{ doc.path }}</span><span>{{ doc.count }} 处</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MoveImpactRow } from '../services/fileMoveReview'

const props = defineProps<{ rows: MoveImpactRow[]; blocked: boolean }>()
const documents = computed(() => props.rows.flatMap(row => row.documents))
const files = computed(() => new Set(documents.value.map(doc => doc.path)).size)
const count = computed(() => documents.value.reduce((sum, doc) => sum + doc.count, 0))
</script>

<style scoped>
.move-impact p { margin: 0 0 8px; }
.impact-list { max-height: min(42vh, 360px); overflow: auto; overscroll-behavior: contain; }
.impact-item { overflow-wrap: anywhere; padding: 8px 4px; }
.impact-item + .impact-item { border-top: 1px solid var(--n-divider-color, currentColor); }
.impact-document { display: flex; justify-content: space-between; gap: 12px; margin-top: 4px; }
.impact-document span:last-child { flex-shrink: 0; font-variant-numeric: tabular-nums; }
.impact-warning { margin-top: 6px; padding-inline-start: 10px; border-inline-start: 2px solid var(--n-icon-color, currentColor); }
</style>
