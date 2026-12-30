import type { SearchFile, SearchMatch, SearchSort } from '../services/searchPages'
import { parseSearchQuery } from './searchQuery.ts'
import { sameWorkspacePath } from './savedCollections.ts'

export interface SearchDraft { path: string; title: string; content: string; objectType?: string; saved?: boolean; modifiedNanos?: number }

// Unsaved edits change the hit, not the file's modification time. Keep the
// native order (including sub-millisecond ties) for paths already on the page.
export function overlayDraftHits(results: SearchMatch[], drafts: readonly SearchDraft[], live: readonly SearchMatch[],
  sort: SearchSort, files: readonly Pick<SearchFile, 'path' | 'modifiedAtMs'>[]): SearchMatch[] {
  if (!drafts.length) return results
  const owner = (hit: SearchMatch) => drafts.find(d => sameWorkspacePath(d.path, hit.path))
  if (sort !== 'modified') return [...live, ...results.filter(hit => !owner(hit))]

  const remaining = new Map(live.map(hit => [hit.path, hit]))
  const ordered: SearchMatch[] = []
  for (const hit of results) {
    const draft = owner(hit)
    if (!draft) ordered.push(hit)
    else {
      const replacement = remaining.get(draft.path)
      if (replacement) ordered.push(replacement)
      remaining.delete(draft.path)
    }
  }
  if (!remaining.size) return ordered

  // New matches may exist only in memory. Use the last file snapshot and
  // leave undated buffers after dated files, without changing the page cursor.
  const times = new Map(files.map(file => [file.path, file.modifiedAtMs ?? 0]))
  for (const hit of live) {
    const file = files.find(f => sameWorkspacePath(f.path, hit.path))
    times.set(hit.path, file?.modifiedAtMs ?? Math.floor((owner(hit)?.modifiedNanos ?? 0) / 1_000_000))
  }
  return [...ordered, ...remaining.values()].sort((a, b) => (times.get(b.path) ?? 0) - (times.get(a.path) ?? 0))
}

// Match the current buffer instead of supplementing it with stale body hits.
// No draft text goes to the index, native search session or recent queries.
export function matchDrafts(query: string, drafts: readonly SearchDraft[]): SearchMatch[] {
  if (!drafts.length) return []
  let terms
  try { terms = parseSearchQuery(query) } catch { return [] }
  const { positive, negative } = terms
  if (!positive.length) return []
  const results: SearchMatch[] = []
  for (const { path, title, content, objectType = 'markdown', saved } of drafts) {
    const name = title.toLowerCase(), body = content.toLowerCase()
    const includes = (term: string) => name.includes(term) || body.includes(term)
    if (!positive.every(includes) || negative.some(includes)) continue
    const index = Math.min(...positive.map(term => body.indexOf(term)).filter(i => i >= 0))
    const hit = Number.isFinite(index)
    results.push({
      path, title, objectType, draft: !saved, matchKind: hit ? 'body' : 'title',
      context: hit ? content.slice(Math.max(0, index - 32), index + 88) : title,
      score: 1, extractionFailed: false,
      locationLabel: hit ? '第 ' + ((body.slice(0, index).match(/\n/g)?.length ?? 0) + 1) + ' 行' : undefined,
    })
  }
  return results
}
