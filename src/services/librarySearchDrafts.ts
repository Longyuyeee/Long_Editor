import { findFileFormat } from '../config/fileFormats'
import type { TabInfo } from '../store/app'
import { sameWorkspacePath, toCollectionRelativePath } from '../utils/savedCollections'
import type { SearchDraft } from '../utils/searchDrafts'

// Both search surfaces must hide stale disk matches even when the edited
// document is empty or no longer matches the query.
export function librarySearchDrafts(root: string, tabs: readonly TabInfo[], awaiting: readonly string[] = []): SearchDraft[] {
  const drafts: SearchDraft[] = []
  for (const tab of tabs) {
    if ((!tab.isDirty && !awaiting.includes(tab.path)) || tab.external || tab.content === undefined) continue
    const objectType = findFileFormat(tab.path)?.id
    if (objectType !== 'markdown' && objectType !== 'plain-text') continue
    try { toCollectionRelativePath(root, tab.path) } catch { continue }
    if (!drafts.some(item => sameWorkspacePath(item.path, tab.path))) {
      drafts.push({ path: tab.path, objectType, saved: !tab.isDirty, title: tab.path.split(/[\\/]/).pop() || tab.title, content: tab.content, modifiedNanos: tab.textModified })
    }
  }
  return drafts
}
