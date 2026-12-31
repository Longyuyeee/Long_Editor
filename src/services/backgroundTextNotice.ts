import type { MessageApi } from 'naive-ui'
import { nextTick } from 'vue'

// A write can finish after leaving LibraryMode. Keep its named receipt
// with that tab, even if the editor component was recreated in between.
const receipts = new WeakMap<object, ReturnType<MessageApi['success']>>()

export function dismissBackgroundReceipt(tab: object) {
  const previous = receipts.get(tab)
  if (!previous) return
  receipts.delete(tab)
  void nextTick(() => previous.destroy())
}

export function showBackgroundReceipt(message: MessageApi, tab: object, content: string, type: 'success' | 'error') {
  dismissBackgroundReceipt(tab)
  const receipt = message[type](content, {
    onLeave: () => { if (receipts.get(tab) === receipt) receipts.delete(tab) },
  })
  receipts.set(tab, receipt)
}
