import type { SearchFile, SearchInvoke } from './searchPages'

// The native revision includes file identity and change time, even when a sync tool restores mtime.
// Keep it opaque: a JS number cannot exactly represent a nanosecond timestamp.
export function createSearchOpenGuard(invoke: SearchInvoke) {
  let generation = 0
  const cancel = () => { generation++ }
  async function check(libraryRoot: string, file: Pick<SearchFile, 'path' | 'sourceRevision'>, current: () => boolean) {
    const ticket = ++generation
    if (!current()) return 'cancelled'
    let valid = false
    try {
      const stats = await invoke<{ is_file: boolean; source_revision: string }>('get_file_stats', { libraryRoot, path: file.path })
      valid = stats.is_file && !!file.sourceRevision && file.sourceRevision === stats.source_revision
    } catch { /* Missing or inaccessible. Never navigate on a failed lookup. */ }
    if (ticket !== generation || !current()) return 'cancelled'
    return valid ? 'ready' : 'changed'
  }
  return { check, cancel }
}
