const WINDOWS_RESERVED_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL',
  'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
])

export function validateLibraryName(name: string) {
  if (!name) return { valid: false, message: '名称不能为空' }
  if (name !== name.trim() || name.endsWith('.')) return { valid: false, message: '名称不能以空格或句点开头或结尾' }
  if (name === '.' || name === '..') return { valid: false, message: '名称不能是 . 或 ..' }
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(name)) return { valid: false, message: '名称包含 Windows 不允许的字符' }
  if (WINDOWS_RESERVED_NAMES.has(name.split('.')[0].toUpperCase())) return { valid: false, message: '名称使用了 Windows 保留名称' }
  return { valid: true, message: '' }
}
