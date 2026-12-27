// Owned by an editor/tab, never shared between windows. The editor already
// reports its revision as text on input; don't serialize its DOM on idle ticks.
export function createDraftHistory() {
  const pending = new WeakMap<object, { cancelled: boolean }>()
  const acknowledged = new WeakMap<object, { path: string; revision: string }>()
  return {
    reset(owner: object) {
      acknowledged.delete(owner)
      const request = pending.get(owner)
      if (request) request.cancelled = true
    },
    async capture(owner: object, path: string, revision: string, read: () => string,
      write: (content: string) => Promise<unknown>, current: () => boolean) {
      const previous = acknowledged.get(owner)
      if (pending.has(owner) || (previous?.path === path && previous.revision === revision)) return false
      const request = { cancelled: false }
      pending.set(owner, request)
      try {
        await write(read())
        if (request.cancelled || !current()) return false
        acknowledged.set(owner, { path, revision })
        return true
      } finally {
        pending.delete(owner)
      }
    },
  }
}
