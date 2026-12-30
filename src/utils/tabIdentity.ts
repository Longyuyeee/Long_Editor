interface Tab { id: string; path: string; title: string }

// A short title stays unchanged until another open file needs the same label.
export function tabLabels(tabs: readonly Tab[]) {
  const groups = new Map<string, Tab[]>()
  for (const tab of tabs) {
    const key = tab.title.toLowerCase()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(tab)
  }
  const labels = new Map<string, { name: string; parent: string; shortParent: string; label: string }>()
  for (const group of groups.values()) {
    const rows = group.map(tab => {
      const dirs = tab.path.replace(/\\/g, '/').replace(/^\/\/\?\//, '').split('/')
      const file = dirs.pop() || tab.title
      return { tab, dirs, file }
    })
    for (const { tab, dirs, file } of rows) {
      const peers = rows.filter(row => row.tab !== tab && row.file.toLowerCase() === file.toLowerCase())
      let parent = ''
      if (peers.length) {
        for (let depth = 1; depth <= dirs.length; depth++) {
          parent = dirs.slice(-depth).join('/')
          if (peers.every(row => row.dirs.slice(-depth).join('/').toLowerCase() !== parent.toLowerCase())) break
        }
      }
      const name = group.length === 1 || peers.length === group.length - 1 ? tab.title : file
      let shortParent = parent
      if (parent) {
        const depth = parent.split('/').length
        const part = dirs[dirs.length - depth]
        const others = peers.map(row => row.dirs[row.dirs.length - depth] ?? '')
        if (part && others.every(other => other.toLowerCase() !== part.toLowerCase())) {
          // Keep meaningful labels ("设计", "运营"); trim a shared prefix
          // only when it obscures the part that differs ("方案一", "方案二").
          const letters = Array.from(part)
          let shared = 0
          while (shared < letters.length - 1 && others.every(other => Array.from(other)[shared] === letters[shared])) shared++
          shortParent = shared >= 2 ? letters.slice(shared).join('') : part
        }
      }
      labels.set(tab.id, { name, parent, shortParent, label: parent ? name + ' · ' + parent : name })
    }
  }
  return labels
}

// Keep every directory needed to identify a file in a destructive prompt.
// The tiny strip's abbreviated parent can be ambiguous without its siblings.
export function tabCloseLabel(path: string, parent?: string) {
  const file = path.split(/[\\/]/).pop() || path
  return parent ? [...parent.split('/'), file].join(' / ') : file
}

interface Owner { path: string; content?: string }
interface TabSearch { root: string; path: string; needle: string; index: number; content?: string }
const positions = new WeakMap<Owner, TabSearch>()
let resume = 0
export function rememberTabSearch(tab: Owner | undefined, root: string, needle: string, index: number) {
  if (!tab) return
  if (!needle) positions.delete(tab)
  else positions.set(tab, { root, needle, index, path: tab.path, content: tab.content })
}
export function resumeTabSearch(tab: Owner, root: string) {
  const hit = positions.get(tab)
  if (!hit || hit.root !== root || hit.path !== tab.path || hit.content !== tab.content) return {}
  return { searchNeedle: hit.needle, searchLocator: 'resume-' + ++resume, searchIndex: String(hit.index) }
}

// Keep recency when the tab strip moves or remounts without retaining closed documents.
const visits = new WeakMap<object, number>()
let sequence = 0
export function recordTabVisit(tab: object) { visits.set(tab, ++sequence) }
export function tabVisit(tab: object) { return visits.get(tab) || 0 }
