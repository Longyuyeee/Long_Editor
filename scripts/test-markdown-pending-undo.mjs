import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bindMarkdownUndo } from '../src/utils/markdownEditorSession.ts'

function fixture() {
  const listeners = new Map()
  const root = { contains: target => target === root }
  const host = {
    addEventListener: (key, fn) => listeners.set(key, fn),
    removeEventListener: (key, fn) => { assert.equal(listeners.get(key), fn); listeners.delete(key) },
  }
  let content = '初稿', reads = 0
  const undo = {
    wysiwyg: { lastText: '初稿<wbr>' }, steps: [],
    addToUndoStack() { this.steps.push(content); this.wysiwyg.lastText = content },
  }
  const editor = {
    getCurrentMode: () => 'wysiwyg', getValue: () => { reads++; return content },
    vditor: { wysiwyg: { element: root }, undo, lute: { VditorDOM2Md: text => text } },
  }
  const stop = bindMarkdownUndo(editor, host)
  return {
    undo, stop, reads: () => reads, input: text => { content = text; listeners.get('input')?.({ target: root }) },
    shortcut: (event = {}) => listeners.get('keydown')?.({ target: root, key: 'z', ctrlKey: true, ...event }),
    pointer: () => listeners.get('pointerdown')?.({ target: { closest: () => true } }),
  }
}

test('immediate undo captures the pending batch once and idle keys do no serialization', () => {
  const h = fixture()
  h.shortcut()
  h.input('初稿改')
  h.input('初稿改完')
  h.shortcut({ isComposing: true })
  h.shortcut({ target: {} })
  h.shortcut({ key: 'y' })
  assert.equal(h.reads(), 0)
  h.shortcut()
  h.shortcut()
  assert.deepEqual(h.undo.steps, ['初稿改完'])
  assert.equal(h.reads(), 1)
  h.input('初稿改完')
  h.pointer()
  assert.equal(h.undo.steps.length, 1)
  h.input('最新')
  h.pointer()
  assert.deepEqual(h.undo.steps, ['初稿改完','最新'])
  h.stop()
  h.input('关闭后')
  h.shortcut()
  assert.equal(h.undo.steps.length, 2)
})

test('an input on the previous document cannot add an undo step on the next one', () => {
  const h = fixture()
  h.input('昨日记录')
  h.undo.wysiwyg = { lastText: '今日记录' }
  h.shortcut()
  assert.deepEqual(h.undo.steps, [])
  assert.equal(h.reads(), 0)
  h.stop()
})
