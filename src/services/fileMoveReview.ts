import { h, inject, onScopeDispose, provide, type InjectionKey } from 'vue'
import { useAppStore } from '../store/app'
import { fileStylePathKey } from '../utils/fileDisplayStyles'
import { snapshotWindowDrafts, dirtyDocumentPaths } from './windowDrafts'
import { confirmAppAction } from './appDialog'
import { useDialog, useMessage } from 'naive-ui'
import { invoke } from './tauriRuntime'
import FileMoveReviewDetails from '../components/FileMoveReviewDetails.vue'

export interface MoveWarning {
  path: string
  line: number
  reason: string
  target: string
  snapshot: string
}
export interface MoveImpactRow {
  source: string
  target: string
  documents: Array<{ path: string; count: number; snapshot: string }>
  warnings: MoveWarning[]
}
interface MoveReview { rows: MoveImpactRow[] }
type ReviewRequest = { libraryRoot: string; paths: string[] } & (
  { targetDir: string; newNames?: never } | { targetDir?: never; newNames: string[] }
)

interface MoveDraftEditor {
  canSave(path: string): boolean
  save(path: string): Promise<void>
}
const moveDraftEditor: InjectionKey<MoveDraftEditor> = Symbol('moveDraftEditor')

export function useFileMoveReview(editor?: MoveDraftEditor) {
  const store = useAppStore()
  const draft = editor ?? inject(moveDraftEditor, undefined)
  if (editor) provide(moveDraftEditor, editor)
  function affectedDrafts(rows: MoveImpactRow[], root: string) {
    snapshotWindowDrafts()
    const keys = new Set([...store.tabs.filter(tab => tab.isDirty).map(tab => tab.path), ...dirtyDocumentPaths()].map(fileStylePathKey))
    // The preview uses library-relative names, while tabs carry absolute Windows paths.
    const relative = rows.flatMap(row => row.documents.map(doc => doc.path))
    return [...new Set(relative)].map(path => root + '/' + path).filter(path => keys.has(fileStylePathKey(path)))
  }
  const dialog = useDialog()
  const message = useMessage()
  let disposed = false
  let cancel: (() => void) | undefined
  onScopeDispose(() => { disposed = true; cancel?.() })

  return async function check(request: ReviewRequest, onError?: (detail: string) => void, saved = false): Promise<MoveReview | null> {
    if (disposed || cancel) return null
    let pending: ReturnType<typeof message.loading> | undefined
    const timer = setTimeout(() => {
      if (!disposed) pending = message.loading('正在检查图片和链接…', { duration: 0 })
    }, 350)
    let review: MoveReview
    try {
      review = await invoke<MoveReview>('preview_library_move_impact', request)
    } catch (error) {
      if (!disposed) {
        if (onError) onError(String(error))
        else message.error(String(error))
      }
      return null
    } finally {
      clearTimeout(timer)
      pending?.destroy()
    }
    if (disposed || cancel) return null
    const affected = review.rows.filter(row => row.documents.length || row.warnings.length)
    if (!affected.length) return review

    const blocked = affected.some(row => row.warnings.length)
    const action = request.newNames ? '改名' : '移动'
    // Only documents that will be rewritten need a clean baseline.
    // Other drafts can move with their tab. The native transaction still checks all windows.
    const drafts = blocked ? [] : affectedDrafts(affected, request.libraryRoot)
    if (drafts.length) {
      const path = drafts[0]
      const name = path.split(/[\\/]/).pop() || path
      if (saved || drafts.length > 1 || !draft?.canSave(path)) {
        message.warning('请先保存「' + name + '」' + (drafts.length > 1 ? '等 ' + drafts.length + ' 份文稿' : '') + '，再' + action + '并更新引用。')
        return null
      }
      const confirmed = await confirmAppAction(dialog, {
        title: '先保存，再' + action + '？',
        content: '「' + name + '」有未保存的修改。保存后会重新检查图片和链接。',
        positiveText: '保存并继续',
      })
      if (!confirmed || disposed || !draft.canSave(path)) return null
      await draft.save(path)
      if (disposed || affectedDrafts(affected, request.libraryRoot).length || fileStylePathKey(store.libraryPath) !== fileStylePathKey(request.libraryRoot)) return null
      // Saving changes both the signature and possibly the set of references.
      return check(request, onError, true)
    }
    return new Promise(resolve => {
      const finish = (value: MoveReview | null) => { cancel = undefined; resolve(value) }
      const modal = dialog.create({
        title: blocked ? '请先核对引用' : action + '并更新引用？',
        showIcon: false,
        style: { width: 'min(480px, calc(100vw - 32px))' },
        content: () => h(FileMoveReviewDetails, { rows: affected, blocked, libraryRoot: request.libraryRoot }),
        positiveText: blocked ? '返回检查' : action + '并更新',
        negativeText: blocked ? undefined : '取消',
        onPositiveClick: () => finish(blocked ? null : review),
        onNegativeClick: () => finish(null),
        onAfterLeave: () => { if (cancel === dismiss) finish(null) },
      })
      const dismiss = () => { modal.destroy(); finish(null) }
      cancel = dismiss
    })
  }
}
