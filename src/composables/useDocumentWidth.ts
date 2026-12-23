import { computed, ref } from 'vue'

export const documentWidths = [
  { key: 'narrow', label: '窄栏 600px' },
  { key: 'medium', label: '中栏 800px' },
  { key: 'wide', label: '宽栏 全宽' },
] as const

export type DocumentWidth = typeof documentWidths[number]['key']
const storageKey = 'longedit_editor_width'

export function useDocumentWidth(editorId: 'vditor-lib' | 'vditor', defaultWidth: () => DocumentWidth = () => 'medium') {
  const saved = localStorage.getItem(storageKey)
  const preference = ref(documentWidths.find(item => item.key === saved)?.key)
  const editorWidthMode = computed(() => preference.value ?? defaultWidth())

  function selectWidth(value: DocumentWidth) {
    // Vditor keeps an inline device width even after leaving preview. Also
    // reset it when the user reselects the current document width.
    document.getElementById(editorId)
      ?.querySelector<HTMLButtonElement>('.vditor-preview__action [data-type="desktop"]:not(.vditor-preview__action--current)')
      ?.click()
    preference.value = value
    localStorage.setItem(storageKey, value)
  }

  return { editorWidthMode, selectWidth }
}
