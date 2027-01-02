import { watch } from 'vue'
import type { TabInfo } from '../store/app'

// Saving on close must use the mounted editor that owns this exact tab, not
// a window shortcut. A replacement editor has a new callback even for the same file.
export const activeTabSaves = new WeakMap<TabInfo, () => Promise<void>>()

export function useTabSave(current: () => TabInfo | undefined, save: (tab: TabInfo) => Promise<void>) {
  watch(current, (tab, _, cleanup) => {
    if (!tab) return
    const submit = async () => {
      if (current() === tab) await save(tab)
    }
    activeTabSaves.set(tab, submit)
    cleanup(() => { if (activeTabSaves.get(tab) === submit) activeTabSaves.delete(tab) })
  }, { immediate: true })
}
