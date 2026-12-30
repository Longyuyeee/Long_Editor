import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { test } from 'node:test'
import { rememberTabSearch, resumeTabSearch } from '../src/utils/tabIdentity.ts'
import { installMarkdownDrafts } from './lib/markdown-draft-fixture.mjs'

// Run the actual production notification callback, not a reimplemented model.
const source = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
const start = source.indexOf('      input: (val) => {')
const end = source.indexOf('\n      after:', start)
assert.ok(start >= 0 && end > start)
const callback = source.slice(start, end).trim().replace(/^input:\s*/, '').replace(/,\s*$/, '')
function harness(content, dirty = false) {
  const tab = { id: 'C:/notes/draft.md', path: 'C:/notes/draft.md', content, isDirty: dirty }
  const context = vm.createContext({
    loadedMarkdownTab: tab, hasPendingMainTextSave: () => false,
    vditor: { getValue: () => tab.content, getCurrentMode: () => 'wysiwyg' },
    activeEmbeddedEditor: { value: null }, lastLoadedPath: tab.path,
    rememberTabSearch, tabs: { value: [tab] }, activeTabId: { value: tab.id },
    searchMatchCount: { value: 1 }, suppressEditorInput: false, editorDisplayBaseline: content + '\n', wordCount: { value: 0 },
    store: { libraryPath: 'C:/notes', updateTabContent(path, value) { assert.equal(path, tab.path); tab.content = value } },
  })
  installMarkdownDrafts(context, source)
  if (!dirty) context.markdownSources.set(tab, { raw: content, display: context.editorDisplayBaseline })
  vm.runInContext('globalThis.notify = ' + callback, context)
  return { tab, notify: context.notify, context }
}

test('undo to the acknowledged display restores the exact Markdown but cannot clear a pending write', () => {
  const raw = '预算  \r\n明细\r\n', h = harness(raw)
  const display = '预算明细\n'
  h.context.markdownSources.set(h.tab, { raw, display })
  h.context.editorDisplayBaseline = display
  h.notify('预算明细 200\n')
  assert.equal(h.tab.isDirty, true)
  h.notify(display)
  assert.equal(h.tab.content, raw)
  assert.equal(h.tab.isDirty, false)
  h.notify('预算明细 300\n')
  h.context.hasPendingMainTextSave = () => true
  h.notify(display)
  assert.equal(h.tab.isDirty, true)
})

test('a hidden editor cannot replace an appended draft before its tab is restored', () => {
  const h = harness('周五出差\n\n追加的阅读笔记\n', true)
  h.context.activeEmbeddedEditor.value = 'PdfView'
  h.notify('周五出差\n')
  assert.equal(h.tab.content, '周五出差\n\n追加的阅读笔记\n')
  h.context.activeEmbeddedEditor.value = null
  h.context.lastLoadedPath = ''
  h.notify('周五出差\n')
  assert.equal(h.tab.content, '周五出差\n\n追加的阅读笔记\n')
  assert.equal(h.tab.isDirty, true)
})

test('a delayed notification keeps the selected occurrence, an edit invalidates it even after undo', () => {
  const h = harness('金额 金额')
  rememberTabSearch(h.tab, 'C:/notes', '金额', 1)
  h.notify('金额 金额')
  assert.equal(resumeTabSearch(h.tab, 'C:/notes').searchIndex, '1')
  h.notify('金额 金额变更')
  h.notify('金额 金额')
  assert.deepEqual(resumeTabSearch(h.tab, 'C:/notes'), {})
})

test('an identical delayed Markdown notification cannot dirty a completed save', () => {
  const content = '# 用户刚输入的未保存预算草稿\n', h = harness(content)
  h.notify(content)
  assert.equal(h.tab.isDirty, false, 'a repeated editor notification is not new user input')
  assert.equal(h.tab.content, content)
})

test('real subsequent edits stay dirty and duplicate notifications never clear drafts', () => {
  const h = harness('# 已保存\n')
  h.notify('# 保存期间新增输入\n')
  assert.equal(h.tab.isDirty, true); assert.equal(h.tab.content, '# 保存期间新增输入\n')
  h.notify('# 保存期间新增输入\n')
  assert.equal(h.tab.isDirty, true)
})

test('the display newline produced by setValue does not become a new unsaved edit', () => {
  const content='# 已保存\n', h=harness(content)
  h.notify(content+'\n');assert.equal(h.tab.isDirty,false);assert.equal(h.tab.content,content)
  h.notify(content+'\n\n');assert.equal(h.tab.isDirty,true,'a further user newline is still an edit')
})

function externalHarness() {
  const source = fs.readFileSync('src/views/TempMode.vue', 'utf8')
  const start = source.indexOf('    input:')
  const end = source.indexOf('\n    after:', start)
  assert.ok(start >= 0 && end > start)
  const context = vm.createContext({ externalFindRevision: { value: '' }, isDirty: { value: false }, originalExternalContent: '# 已保存\n' })
  vm.runInContext('globalThis.notify = ' + source.slice(start, end).trim().replace(/^input:\s*/, '').replace(/,\s*$/, ''), context)
  return context
}
test('external Markdown repeated saved-content notifications do not block storing the saved file', () => {
  const h = externalHarness(); h.notify('# 已保存\n')
  assert.equal(h.isDirty.value, false)
})
test('external Markdown genuine edits during a save remain dirty against its acknowledged baseline', () => {
  const h = externalHarness(); h.notify('# 新编辑\n'); assert.equal(h.isDirty.value, true)
  h.originalExternalContent = '# 已提交\n'
  h.notify('# 新编辑\n'); assert.equal(h.isDirty.value, true)
  h.notify('# 已提交\n'); assert.equal(h.isDirty.value, false)
})
