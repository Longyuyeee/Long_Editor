import type { LocationQueryRaw, RouteLocationRaw, Router } from 'vue-router'

import type { SourceSearchHit } from './searchPages'

export interface ManagedObjectLocator {
  kind?: string | null
  objectId?: string | null
  page?: number | null
}

export interface ManagedObjectTarget {
  path: string
  objectType: string
  locator?: ManagedObjectLocator | null
  page?: number | null
  annotationId?: string | null
  locationLabel?: string | null
  sourceHit?: SourceSearchHit
  workbookCell?: { address: string; term: string }
  matchKind?: string | null
}

let managedLocatorSequence = 0
const nextManagedLocatorToken = () => `${Date.now()}-${++managedLocatorSequence}`

const stringValue = (value: string | null | undefined) => value || undefined
const pageValue = (target: ManagedObjectTarget) => target.locator?.page ?? target.page ?? undefined

export const managedObjectQuery = (
  target: ManagedObjectTarget,
  locatorToken = nextManagedLocatorToken(),
): LocationQueryRaw => {
  const kind = target.locator?.kind || ''
  const objectId = stringValue(target.locator?.objectId)
  const page = pageValue(target)

  if (target.objectType === 'pdf' || target.objectType === 'pdf_annotation' || kind === 'pdf_annotation') {
    return {
      ...(page ? { page: String(page) } : {}),
      ...(target.annotationId || ((target.objectType === 'pdf_annotation' || kind === 'pdf_annotation') && objectId)
        ? { annotation: target.annotationId || objectId }
        : {}),
    }
  }
  if ((target.objectType === 'json' || target.objectType === 'jsonc') && target.sourceHit) {
    const hit = target.sourceHit
    return {
      sourceLine: String(hit.line), sourceColumn: String(hit.column), sourceTerm: hit.term,
      ...(hit.jsonPath ? { sourcePath: hit.jsonPath } : {}), locatorToken,
    }
  }
  if (target.objectType === 'workbook' || kind === 'workbook-sheet') {
    const cell = target.workbookCell
    return {
      ...(objectId ? { sheet: objectId } : {}),
      ...(objectId && cell?.term && /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(cell.address)
        ? { searchCell: cell.address, cellTerm: cell.term } : {}),
      locatorToken,
    }
  }
  if (kind === 'table-row') return { ...(objectId ? { row: objectId } : {}), locatorToken }
  if (target.objectType === 'table_view' || kind === 'table-view' || kind === 'table_view') {
    return { ...(objectId ? { view: objectId } : {}), locatorToken }
  }
  if (target.objectType === 'canvas_node' || kind === 'canvas-node' || kind === 'canvas_node') {
    return { ...(objectId ? { node: objectId } : {}), locatorToken }
  }
  if (target.objectType === 'opml_node' || kind === 'opml-node' || kind === 'opml_node') {
    return { ...(objectId ? { node: objectId } : {}), locatorToken }
  }
  if (target.objectType === 'pptx' || target.objectType === 'pptx_slide' || kind.startsWith('pptx-')) {
    return {
      ...(page ? { slide: String(page) } : {}),
      ...(kind ? { locatorKind: kind } : {}),
      ...(objectId ? { locator: objectId } : {}),
      ...(target.locationLabel ? { locationLabel: target.locationLabel } : {}),
      ...(target.matchKind ? { matchKind: target.matchKind } : {}),
      locatorToken,
    }
  }
  if (
    ['docx', 'odt', 'ods', 'odp'].includes(target.objectType)
    || /^(?:docx|odt|ods|odp)-/.test(kind)
  ) {
    return { ...(objectId ? { locator: objectId } : {}), locatorToken }
  }
  return {}
}

export const managedFileLocation = (path: string, query: LocationQueryRaw = {}): RouteLocationRaw => ({
  name: 'LibraryMode',
  query: { ...query, path },
})

export const openManagedFile = (
  router: Router,
  path: string,
  query: LocationQueryRaw = {},
  mode: 'push' | 'replace' = 'push',
) => router[mode](managedFileLocation(path, query))

// Only standalone tables have an external file grant. A library copy must
// stay inside the managed shell, with its tabs and current library intact.
export const openTableDraftCopy = (router: Router, path: string, external: boolean) =>
  external ? router.push({ name: 'Table', query: { path, external: '1' } }) : openManagedFile(router, path)

export const managedObjectLocation = (target: ManagedObjectTarget): RouteLocationRaw => (
  managedFileLocation(target.path, managedObjectQuery(target))
)

export const openManagedObject = (
  router: Router,
  target: ManagedObjectTarget,
  mode: 'push' | 'replace' = 'push',
) => router[mode](managedObjectLocation(target))
