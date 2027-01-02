import { ref } from 'vue'
import { movedPath } from './fileMoveProtection'
import { fileStylePathKey } from '../utils/fileDisplayStyles'
export interface PathChange { oldPath: string; newPath: string }
export interface FileOperationError { path: string; message: string; nameConflict?: boolean; disposition?: 'notExecuted' | 'needsReview'; recoveryId?: string }
export interface FileOperationResult { items: PathChange[]; errors: FileOperationError[] }
export interface TrashEntry { id: string; originalPath: string; name: string; deletedAt: number; isDir: boolean }
export type FileOperation = 'move' | 'copy' | 'copy-saved' | 'trash' | 'restore' | 'undo' | 'rename'
export const fileOperationBusy = ref(false)
export const libraryFileClipboard = ref<{ root: string; paths: string[]; operation: 'move' | 'copy' } | null>(null)
export const lastLibraryMove = ref<{ root: string; items: PathChange[]; sortedAfter?: boolean; renamed?: boolean } | null>(null)
export const sameLibrary = (a: string, b: string) => fileStylePathKey(a) === fileStylePathKey(b)
export const fileParent = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/'), path.lastIndexOf('\\')))
export const containsLibraryItem = (folder: string, path: string) =>
  sameLibrary(folder, path) || fileStylePathKey(path).startsWith(fileStylePathKey(folder) + '/')
export const topLevelPaths = (paths: string[]) => [...new Set(paths)].filter(path => !paths.some(parent => !sameLibrary(path, parent) && fileStylePathKey(path).startsWith(fileStylePathKey(parent) + '/')))
// Both the native move notice (other windows) and the initiating view
// deliver changes. A rename keeps a cut alive, a completed move consumes it.
// Moving an ancestor only changes the path of an item inside that folder.
export function relocateClipboard(root: string, oldPath: string, newPath: string) {
  const clipboard = libraryFileClipboard.value
  if (!clipboard || !sameLibrary(clipboard.root, root)) return
  const consume = clipboard.operation === 'move' && !sameLibrary(fileParent(oldPath), fileParent(newPath))
  const notice = { root, oldPath, newPath, documents: [] }
  const paths = clipboard.paths.flatMap(path =>
    consume && sameLibrary(path, oldPath) ? [] : [movedPath(path, notice)])
  if (!paths.length) libraryFileClipboard.value = null
  else if (paths.some((path, i) => path !== clipboard.paths[i]) || paths.length !== clipboard.paths.length) clipboard.paths = paths
}
// No disposition (e.g. a lost IPC reply) is not proof that a move never ran.
export const isPathMutation = (operation: FileOperation) => operation === 'move' || operation === 'rename' || operation === 'undo'
export const canRetryFileError = (error: FileOperationError, operation: FileOperation) => !isPathMutation(operation) || error.disposition === 'notExecuted'
export const mergeFileErrors = (previous: FileOperationError[], next: FileOperationError[]) => {
  const result = [...previous]
  for (const error of next) {
    const index = result.findIndex(item => sameLibrary(item.path, error.path))
    if (index < 0) result.push(error)
    else result[index] = error
  }
  return result
}
