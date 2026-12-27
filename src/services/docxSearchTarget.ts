interface BlockTarget { id: string; blockId: string; kind?: string; carrier?: string }

// A search hit identifies a paragraph, not a cell, link label or run within it.
export function docxSearchTarget(targets: readonly BlockTarget[], blockId: string) {
  if (!blockId) return ''
  const matches = targets.filter(target => target.blockId === blockId)
  if (matches.length !== 1 || matches[0].kind === 'table-cell' || matches[0].carrier === 'hyperlink-label') return ''
  return matches[0].id
}
