import { h } from 'vue'
import type { DialogApi } from 'naive-ui'
import { confirmAppAction } from './appDialog'
import { projectMarkdownEdit, type MarkdownSource } from '../utils/markdownSourceSave'

// Tabs stay alive across workbench/settings navigation. The disk source must
// outlive the mounted editor, but never a closed tab with the same path.
export const markdownSources = new WeakMap<object, MarkdownSource>()

// The tab strip can outlive LibraryMode. Expose Save only for the exact tab
// currently owned by a mounted editor; never route a close through a hotkey.
export const activeMarkdownSaves = new WeakMap<object, () => Promise<void>>()


// A source edit may be invisible in the rendered Markdown (e.g. a trailing
// space, a hard break or a link title). Its anchor is NOT a disk receipt.
export const sourceDrafts = new WeakMap<object, MarkdownSource>()

export function rememberSourceDraft(tab: object, raw: string, display: string) {
  const saved = markdownSources.get(tab)
  if (saved && saved.raw.replace(/\r\n?/g, '\n') === raw && saved.display === display) {
    sourceDrafts.delete(tab)
  } else {
    sourceDrafts.set(tab, { raw, display })
  }
}

// Conflict copies and history must use the same mapping as a normal save.
// This helper is read-only: a backup is never an acknowledgement of a write.
export function projectEditorDraft(source: MarkdownSource | undefined, display: string, editor: any) {
  if (!source) return display
  return projectMarkdownEdit(source, display, editor.vditor?.undo?.dmp, editor.getCurrentMode() === 'wysiwyg')
}

export function sourceDraftForDisplay(tab: object, display: string, editor: any) {
  const draft = sourceDrafts.get(tab)
  if (!draft) return undefined
  if (draft.display === display) return draft.raw
  // Continue an explicit source edit from the rendered side. If the mapping
  // is ambiguous, keep the old anchor for the existing save comparison.
  const raw = projectEditorDraft(draft, display, editor)
  if (raw !== undefined) rememberSourceDraft(tab, raw, display)
  return raw
}


export async function markdownForSave(dialog: DialogApi, source: MarkdownSource | undefined, value: string, editor: any) {
  if (!source) return value
  const projected = projectEditorDraft(source, value, editor)
  if (projected !== undefined) return projected
  const sample = (label: string, text: string) => h('div', [
    h('strong', label),
    h('pre', { style: 'max-height:18vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;background:var(--theme-bg);padding:8px' }, text),
  ])
  const confirmed = await confirmAppAction(dialog, {
    title: '这次保存可能改变原文格式',
    content: () => h('div', [
      '无法确定部分换行或链接的原始写法。取消会保留草稿。',
      sample('原文', source.raw), sample('保存后', value),
    ]),
    positiveText: '按编辑器内容保存', danger: true,
  })
  return confirmed ? value : undefined
}
