<template>
  <n-dropdown trigger="click" placement="bottom-start" :options="options" :value="mode" @select="value => emit('select', value)">
    <n-button class="inline-width" :quaternary="!external" :secondary="external" :size="compact ? 'tiny' : 'small'"
      title="调整正文宽度" aria-label="调整正文宽度" aria-haspopup="menu" @mousedown.prevent>
      <template #icon><n-icon :component="MoveHorizontal" /></template>
      <span class="width-label">{{ labels[mode] }} ▾</span>
    </n-button>
  </n-dropdown>
</template>

<script setup lang="ts">
import { NButton, NDropdown, NIcon } from 'naive-ui'
import { MoveHorizontal } from 'lucide-vue-next'
import { documentWidths, type DocumentWidth } from '../../composables/useDocumentWidth'

defineProps<{ mode: DocumentWidth; external?: boolean; compact?: boolean }>()
const emit = defineEmits<{ select: [value: DocumentWidth] }>()
const options = [...documentWidths]
const labels = { narrow: '窄栏', medium: '中栏', wide: '宽栏' }
</script>

<style scoped>
@container library-editor (max-width: 700px) {
  .inline-width .width-label { display: none; }
  .inline-width :deep(.n-button__icon) { margin: 0; }
}
@media (max-width: 640px) {
  .inline-width .width-label { display: none; }
  .inline-width :deep(.n-button__icon) { margin: 0; }
}
</style>
