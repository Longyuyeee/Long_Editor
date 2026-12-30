<template>
  <div ref="strip" class="search-navigation" role="group" aria-label="文内搜索结果">
    <div class="navigation-row">
      <span class="query" :title="query">{{ query }}</span>
      <span v-if="scope === '已加载内容'" class="partial">已加载范围</span>
      <span role="status" aria-live="polite">{{ count === null ? '待定位' : count ? (index + 1) + ' / ' + count : '无匹配' }}</span>
      <button type="button" aria-label="上一处" aria-keyshortcuts="Shift+F3" :disabled="count === 0" @click="$emit('move', -1)">
        <ArrowUp :size="15" aria-hidden="true" /><span>上一处</span>
      </button>
      <button type="button" aria-label="下一处" aria-keyshortcuts="F3" :disabled="count === 0" @click="$emit('move', 1)">
        <ArrowDown :size="15" aria-hidden="true" /><span>下一处</span>
      </button>
      <button type="button" aria-label="重新定位" @click="$emit('refresh')">
        <RefreshCw :size="14" aria-hidden="true" /><span>重新定位</span>
      </button>
      <button type="button" aria-label="关闭文内搜索导航" aria-keyshortcuts="Escape" @click="$emit('close')">
        <X :size="16" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowDown, ArrowUp, RefreshCw, X } from 'lucide-vue-next'
const props = defineProps<{ query: string; index: number; count: number | null; scope: string }>()
const emit = defineEmits<{ move: [direction: number]; refresh: []; close: [] }>()
const strip = ref<HTMLElement>()
// A library search puts focus in the editor, not on the result bar. Only
// handle keys in this bar or its own editor, never an IME or another popup.
function onResultKey(event: KeyboardEvent) {
  if (!strip.value || !strip.value.getClientRects().length || event.defaultPrevented || event.isComposing
    || event.altKey || event.ctrlKey || event.metaKey || !['F3', 'Escape'].includes(event.key)) return
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  const inBar = strip.value.contains(target)
  if (!inBar && (!strip.value.nextElementSibling?.contains(target)
    || !target.closest('#vditor-lib [contenteditable="true"], .cm-content'))) return
  if (document.body.dataset.appPopupOpen === 'true' || document.querySelector('[aria-modal="true"], .n-modal, .n-dropdown, .command-palette-overlay')) return
  // The floating paragraph up/down/delete strip appears over normal text
  // and is not a modal. It must not disable the next result shortcut.
  if (!inBar && Array.from(strip.value.nextElementSibling?.querySelectorAll<HTMLElement>(
    '.vditor-hint, .vditor-panel:not(.vditor-panel--none), .cm-tooltip-autocomplete, .cm-search') ?? []).some(el => el.getClientRects().length)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') emit('close')
  else if (props.count !== 0) emit('move', event.shiftKey ? -1 : 1)
}
onMounted(() => window.addEventListener('keydown', onResultKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onResultKey, true))
</script>
<style scoped>
.search-navigation { min-width: 0; container-type: inline-size; flex-shrink: 0; border-bottom: var(--theme-border); background: var(--theme-bg); color: var(--theme-text); font-size: 12px; }
.navigation-row { display: flex; align-items: center; gap: 6px; padding: 4px 9px; white-space: nowrap; }
.query { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
[role=status] { color: var(--theme-primary); font-variant-numeric: tabular-nums; }
button { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 26px; padding: 0 7px; font: inherit; color: inherit; background: transparent; border: var(--theme-border); border-radius: var(--theme-radius-sm, 5px); cursor: pointer; }
button:hover:not(:disabled) { background: rgba(var(--theme-primary-rgb),.1); }
button:focus-visible { outline: 2px solid var(--theme-primary); outline-offset: 2px; }
button:disabled { opacity: .45; cursor: default; }
button:not(:last-child) svg { display: none; }
@container (max-width: 480px) {
  .navigation-row { padding-inline: 5px; gap: 3px; }
  button { padding: 0 4px; }
  button span { display: none; }
  button:not(:last-child) svg { display: block; }
}
</style>
