import type { MessageApi, MessageReactive } from 'naive-ui'

// Reuse only the file manager's success message. Other notifications (notably
// save conflicts and partial failures) own their own dismissal and duration.
const notices = new WeakMap<MessageApi, { message: MessageReactive; timer: ReturnType<typeof setTimeout> }>()

export function fileOperationSuccess(api: MessageApi, content: string) {
  const current = notices.get(api)
  const message = current?.message ?? api.success(content, { duration: 0 })
  if (current) {
    clearTimeout(current.timer)
    message.content = content
  }
  const timer = setTimeout(() => {
    notices.delete(api)
    message.destroy()
  }, 2000)
  notices.set(api, { message, timer })
}
