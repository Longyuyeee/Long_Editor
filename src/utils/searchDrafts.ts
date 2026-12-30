import type { SearchMatch } from '../services/searchPages'
import { parseSearchQuery } from './searchQuery.ts'

export interface SearchDraft { path: string; title: string; content: string; objectType?: string; saved?: boolean }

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
