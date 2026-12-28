import { h, onScopeDispose } from 'vue'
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

export function useFileMoveReview() {
  const dialog = useDialog()
  const message = useMessage()
  let disposed = false
  let cancel: (() => void) | undefined
  onScopeDispose(() => { disposed = true; cancel?.() })

  return async (request: ReviewRequest): Promise<MoveReview | null> => {
    if (disposed || cancel) return null
    let pending: ReturnType<typeof message.loading> | undefined
    const timer = setTimeout(() => {
      if (!disposed) pending = message.loading('正在检查图片和链接…', { duration: 0 })
    }, 350)
    let review: MoveReview
    try {
      review = await invoke<MoveReview>('preview_library_move_impact', request)
    } catch (error) {
      if (!disposed) message.error(String(error))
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
