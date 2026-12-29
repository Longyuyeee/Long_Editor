interface Tab { id: string; path: string; title: string }

// A short title stays unchanged until another open file needs the same label.
export function tabLabels(tabs: readonly Tab[]) {
  const groups = new Map<string, Tab[]>()
  for (const tab of tabs) {
    const key = tab.title.toLowerCase()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(tab)
  }
  const labels = new Map<string, { name: string; parent: string; label: string }>()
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
      labels.set(tab.id, { name, parent, label: parent ? name + ' · ' + parent : name })
    }
  }
  return labels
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
