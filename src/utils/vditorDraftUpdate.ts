// Render an explicit draft transaction without scheduling a delayed input/history
// job. Preserve the previous DOM and history until exact Markdown is verified.
export function applyVditorDraftUpdate(editor: any, before: string, after: string, restoreSyntax?: (editor:any, source:string)=>void) {
  renderDraft(editor, before, after, false, restoreSyntax)
}

// Only the source textarea has an independent, lossless copy of the input.
// All other transformations still require an exact editor round trip.
export function renderMarkdownSource(editor: any, before: string, raw: string, restoreSyntax: (editor:any, source:string)=>void) {
  renderDraft(editor, before, raw, true, restoreSyntax)
  return editor.getValue() as string
}

function renderDraft(editor: any, before: string, after: string, sourceOwned: boolean, restoreSyntax?: (editor:any, source:string)=>void) {
  if (editor.getValue() !== before) throw Error('笔记已有变化，请重新预览；未修改草稿')
  const mode = editor.getCurrentMode(), root = editor.vditor[mode]?.element as HTMLElement|undefined
  if (!root || !['wysiwyg','ir','sv'].includes(mode)) throw Error('编辑器尚未准备好，请稍后重试')
  const undo = editor.vditor.undo, state = undo[mode], history = {...state, undoStack:[...state.undoStack], redoStack:[...state.redoStack]}, html = root.innerHTML
  const caret = () => {
    const selection = window.getSelection()
    if (!selection) return
    if (selection.rangeCount && root.contains(selection.getRangeAt(0).startContainer)) return
    const range = document.createRange(); range.selectNodeContents(root); range.collapse(false)
    selection.removeAllRanges(); selection.addRange(range)
  }
  try {
    caret()
    undo.addToUndoStack(editor.vditor)
    root.innerHTML = mode === 'wysiwyg' ? editor.vditor.lute.Md2VditorDOM(after) : mode === 'ir' ? editor.vditor.lute.Md2VditorIRDOM(after) : `<div data-block="0">${editor.vditor.lute.SpinVditorSVDOM(after)}</div>`
    // Source mode may normalize whitespace in and around HTML comments.
    // Keep Lute's syntax highlighting on unchanged lines. For any rewritten
    // lines use literal text nodes, never parse source text as HTML.
    if (mode === 'sv' && editor.getValue() !== after) {
      const block = root.firstElementChild
      const tokens = Array.from(block?.childNodes ?? [])
      if (block) {
        const lines = after.split('\n')
        const fragment = document.createDocumentFragment()
        let index = 0
        for (const [i, text] of lines.entries()) {
          const start = index
          while (index < tokens.length && !(tokens[index] as Element).matches?.('[data-type="newline"]')) index++
          const line = tokens.slice(start, index)
          if (line.map(n => n.textContent).join('') === text) fragment.append(...line)
          else fragment.append(document.createTextNode(text))
          if (i === lines.length - 1) break
          const newline = tokens[index++]
          if (newline?.textContent === '\n') fragment.append(newline)
          else {
            const token = document.createElement('span')
            token.dataset.type = 'newline'
            token.innerHTML = '<br><span style="display: none">\n</span>'
            fragment.append(token)
          }
        }
        block.replaceChildren(fragment)
      }
    }
    restoreSyntax?.(editor,after)
    if (!sourceOwned && editor.getValue() !== after) throw Error('当前模式无法准确保留全部原文，草稿和撤销记录已恢复；可切换源码模式后重试')
    // Both checkpoints need a cursor bookmark: Vditor's redo expects one even
    // when the update was confirmed from a modal rather than the editor.
    window.getSelection()?.removeAllRanges(); caret()
    undo.addToUndoStack(editor.vditor)
    editor.vditor.preview?.render(editor.vditor)
  } catch (cause) {root.innerHTML = html; Object.assign(state,history); undo.resetIcon(editor.vditor); throw cause}
  // WYSIWYG and IR/source modes use different pending history timers.
  clearTimeout(editor.vditor[mode].afterRenderTimeoutId)
  clearTimeout(editor.vditor[mode].processTimeoutId)
  const popover = editor.vditor[mode].popover as HTMLElement|undefined
  if (popover) popover.style.display = 'none'
}
