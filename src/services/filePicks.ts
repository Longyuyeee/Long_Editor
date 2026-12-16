import { shallowReactive } from 'vue'
import { belongsToLibrary } from '../utils/workSessions'
import { fileStylePathKey as identity } from '../utils/fileDisplayStyles'
import { movedPath } from './fileMoveProtection'

interface FileList { name: string; paths: string[] }
interface SavedPicks { folders: string[]; lists: FileList[] }
interface Picks extends SavedPicks { temporary: string[]; unavailable?: boolean }

const entries = shallowReactive(new Map<string, Picks>())
const storageKey = (root: string) => 'longedit.file-picks.v1:' + encodeURIComponent(identity(root))
function unique(paths: string[]) {
  const items = new Map<string, string>()
  for (const path of paths) {
    const key = identity(path)
    if (!items.has(key)) items.set(key, path)
  }
  return [...items.values()]
}

function read(root: string): SavedPicks {
  const raw = localStorage.getItem(storageKey(root))
  if (raw === null) return { folders: [], lists: [] }
  const paths = (value: unknown) => {
    if (!Array.isArray(value) || !value.every(path => belongsToLibrary(root, path))) throw Error('集合路径无效')
    return unique(value)
  }
  const data = JSON.parse(raw)
  if (!Array.isArray(data.lists)) throw Error('集合记录无效')
  return { folders: paths(data.folders), lists: data.lists.map((list: FileList) => {
    if (typeof list.name !== 'string' || !list.name.trim()) throw Error('集合名称无效')
    return { name: list.name, paths: paths(list.paths) }
  }) }
}

// Temporary picks live for the lifetime of the window, independently per library.
export function filePicks(root: string): Picks {
  const key = storageKey(root)
  const cached = entries.get(key)
  if (cached) return cached
  let initial: Picks
  try { initial = { ...read(root), temporary: [] } }
  catch { initial = { folders: [], lists: [], temporary: [], unavailable: true } }
  entries.set(key, initial)
  return initial
}

function update(root: string, edit: (picks: Picks) => Picks, persist = true) {
  if (!root) throw Error('请先打开资料库')
  const prior = filePicks(root)
  if (persist && prior.unavailable) throw Error('本地集合暂时无法读取，原记录已保留')
  const next = edit(prior)
  if (persist) {
    try {
      localStorage.setItem(storageKey(root), JSON.stringify({ folders: next.folders, lists: next.lists }))
    } catch { throw Error('集合无法保存，请检查本地存储空间后重试') }
  }
  entries.set(storageKey(root), next)
}

export function toggleFolder(root: string, path: string) {
  if (!belongsToLibrary(root, path)) throw Error('请选择库内的文件夹')
  update(root, picks => {
    const rest = picks.folders.filter(item => identity(item) !== identity(path))
    return { ...picks, folders: rest.length === picks.folders.length ? [...rest, path] : rest }
  })
}

export function collectFiles(root: string, paths: string[]) {
  if (!paths.length || paths.some(path => !belongsToLibrary(root, path))) throw Error('请选择库内文件')
  const before = filePicks(root).temporary.length
  update(root, picks => ({ ...picks, temporary: unique([...picks.temporary, ...paths]) }), false)
  return filePicks(root).temporary.length - before
}

export function saveFileList(root: string, input: string) {
  const name = input.trim()
  update(root, picks => {
    if (!name || name.length > 80) throw Error('请输入 1 至 80 个字的名称')
    if (!picks.temporary.length) throw Error('请先选择文件')
    if (name === '临时集合' || picks.lists.some(list => list.name === name)) throw Error('已有同名清单，请换一个名称')
    return { ...picks, lists: [...picks.lists, { name, paths: picks.temporary }], temporary: [] }
  })
}

// An empty name denotes the temporary selection. Omitting path clears that list.
export function removePick(root: string, name: string, path?: string) {
  const without = (paths: string[]) => path ? paths.filter(item => identity(item) !== identity(path)) : []
  update(root, picks => name ? {
    ...picks, lists: picks.lists.map(list => list.name === name ? { name, paths: without(list.paths) } : list)
      .filter(list => list.paths.length),
  } : { ...picks, temporary: without(picks.temporary) }, Boolean(name))
}

export function moveFilePicks(root: string, oldPath: string, newPath: string) {
  if (!belongsToLibrary(root, oldPath) || !belongsToLibrary(root, newPath)) return
  const picks = filePicks(root)
  const notice = { root, oldPath, newPath, documents: [] }
  const move = (paths: string[]) => {
    const next = paths.map(path => movedPath(path, notice))
    return next.some((path, i) => path !== paths[i]) ? unique(next) : paths
  }
  const temporary = move(picks.temporary)
  if (temporary !== picks.temporary) update(root, prior => ({ ...prior, temporary }), false)
  const folders = move(picks.folders)
  const lists = picks.lists.map(list => ({ ...list, paths: move(list.paths) }))
  if (folders !== picks.folders || lists.some((list,i) => list.paths !== picks.lists[i].paths)) {
    update(root, prior => ({ ...prior, folders, lists }))
  }
}
