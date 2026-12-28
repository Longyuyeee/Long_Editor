import { belongsToLibrary } from './workSessions.ts'

const labels = {
  'copy-file-name': '复制名称',
  'copy-library-path': '复制库内相对路径',
  'copy-full-path': '复制完整路径',
} as const
type CopyLocation = keyof typeof labels
export const isCopyLocation = (key: string): key is CopyLocation => Object.prototype.hasOwnProperty.call(labels, key)

// Strip Windows extended-length prefixes only for text destined for the
// clipboard. The native opener still needs the original path.
function displayPath(path: string) {
  const normal = path.replace(/\\/g, '/').replace(/^\/\/\?\/UNC\//i, '//').replace(/^\/\/\?\//, '')
  return normal.replace(/\/+$/, '')
}

export function locationOptions(paths: readonly string[], root: string) {
  return (Object.keys(labels) as CopyLocation[])
    .filter(key => key !== 'copy-library-path' || (root && paths.every(path => belongsToLibrary(root, path))))
    .map(key => ({ key, label: labels[key] }))
}

export function locationText(key: CopyLocation, paths: readonly string[], root: string) {
  if (!paths.length) throw new Error('没有选中的文件')
  return paths.map(path => {
    const text = displayPath(path)
    if (!text || /[\r\n]/.test(text)) throw new Error('文件名为空或包含换行，无法按行复制')
    if (key === 'copy-file-name') return text.slice(text.lastIndexOf('/') + 1)
    if (key === 'copy-library-path') {
      if (!belongsToLibrary(root, path)) throw new Error('当前资料库已变化，请重新选择文件')
      return text.slice(displayPath(root).length + 1)
    }
    return /^(?:[a-z]:\/|\/\/)/i.test(text) ? text.replace(/\//g, '\\') : text
  }).join('\n')
}

export async function copyLocation(key: CopyLocation, paths: readonly string[], root: string,
  message: { success: (text: string) => void; error: (text: string) => void }) {
  let text: string
  try { text = locationText(key, paths, root) }
  catch (error) { message.error((error as Error).message); return }
  try {
    await navigator.clipboard.writeText(text)
    message.success('已复制' + (paths.length > 1 ? ' ' + paths.length + ' 项的' : '') + labels[key].slice(2))
  } catch { message.error('未能写入剪贴板，请检查剪贴板权限后重试') }
}
