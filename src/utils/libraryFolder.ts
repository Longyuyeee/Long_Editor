import { sameWorkspacePath } from './savedCollections.ts'

interface Folder { name: string; path: string }

export function folderName(path: string) {
  const parts = path.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] || path
}

// Resolve against the latest config when the queued write actually starts.
// An existing entry may carry settings such as an inbox or Git remote.
export function folderPatch(libraries: Folder[], path: string) {
  const existing = libraries.find(item => sameWorkspacePath(item.path, path))
  if (existing) return { activeLibraryPath: existing.path }
  return { activeLibraryPath: path, libraries: [...libraries, { name: folderName(path), path }] }
}

export function folderLabel(libraries: Folder[], item: Folder) {
  const duplicate = libraries.some(other => other.path !== item.path && other.name === item.name)
  return duplicate ? item.name + ' · ' + item.path : item.name
}

export function librarySwitchGuard(source: string, current: () => string, hasDraft: () => boolean, active: () => boolean) {
  return () => {
    if (!active() || current() !== source) throw Error('当前资料库已变化，请重新选择。')
    if (hasDraft()) throw Error('有未保存的文档，请先保存后再切换资料库。')
  }
}
