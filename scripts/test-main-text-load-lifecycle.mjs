import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { ref } from 'vue'

const source = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
const ownership = fs.readFileSync('src/utils/mainTextSaveOwnership.ts', 'utf8').replaceAll('export ', '')
const readOnly = fs.readFileSync('src/utils/vditorReadOnly.ts', 'utf8').replaceAll('export ', '')
function harness(viewSource = source) {
  const tab = { path: 'note.md', content: '保存前缓存', isDirty: false }
  const timers = [], writes = []
  let enabled = true
  const ctx = vm.createContext({
    tabs: { value: [tab] }, activeTabId: { value: tab.path }, lastLoadedPath: '',
    suppressEditorInput: false, editorDisplayBaseline: null, referenceBookmark: null,
    ref, pendingEditorSaveLoad: ref(false), rangeLoading: ref(false), cursorPosition: ref(''), lastPromptedExternalSignature: '',
    takeNewNoteFocus: () => false, takeReadingInsertion: () => undefined, markdownSources: new WeakMap(), sourceDrafts: new WeakMap(),
    document: { querySelectorAll: () => [] }, onBeforeUnmount() {}, clearTimeout() {}, route: { query: {} }, recallWorkspaceViewState() {},
    store: { libraryPath: 'library' }, findFileFormat: () => ({ id: 'markdown', routeName: 'LibraryMode' }),
    linkReturn: { invalidate() {} }, markdownSessions: new WeakMap(), pendingLinkReturn: undefined,
    loadedMarkdownTab: undefined, loadedMarkdownRoot: '', rememberMarkdownSession() {}, preserveReferenceSyntax() {},
    revealEvidence() {}, openRequestedReadingUpdate() {}, useWindowDraftSnapshot() {},
    vditor: { vditor: { wysiwyg: { element: { removeAttribute() {}, setAttribute() {} } } }, getCurrentMode: () => 'wysiwyg',
      setValue: value => writes.push(value), getValue: () => writes.at(-1), disabled: () => { enabled = false }, enable: () => { enabled = true } },
    setTimeout: (callback, delay) => timers.push({ callback, delay }), nextTick: callback => callback(),
    startAdaptiveMotion() {}, fetchHistory() {}, refreshVisibleOutline() {}, updateWordCount() {}, fixEditorImages() {}, revealLinkedHeading() {},
    revealSearchMatch() {}, scheduleWorkspaceTaskReveal() {}, scheduleRelationEvidenceReveal() {},
  })
  // Select only the loader and its scroll helpers. Attachment and link UI
  // now live between the generation counter and the loader in LibraryMode.
  const start = viewSource.includes('let readingPositionTimer:')
    ? viewSource.indexOf('let readingPositionTimer:') : viewSource.indexOf('const loadFileToEditor =')
  const end = viewSource.indexOf('const updateTabFromTextSnapshot', start)
  assert.ok(start > 0 && end > start)
  vm.runInContext(ts.transpileModule(ownership + '\n' + readOnly + '\nlet editorLoadGeneration = 0;\n' + viewSource.slice(start, end) + `
    globalThis.load = loadFileToEditor;
    globalThis.acquire = tryAcquireMainTextSave;
    globalThis.invalidate = () => { editorLoadGeneration++; vditor = null };
  `, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx)
  return { ctx, tab, writes, timers, enabled: () => enabled }
}

test('reopening waits for receipt reconciliation before reading cached content', async () => {
  const h = harness(); const release = h.ctx.acquire('note.md')
  const loading = h.ctx.load('note.md')
  assert.equal(h.enabled(), false); assert.deepEqual(h.writes, [])
  assert.equal(h.ctx.pendingEditorSaveLoad.value, true)
  h.tab.content = '回执归一化后的正文'; release(); await loading
  assert.deepEqual(h.writes, ['回执归一化后的正文'])
  assert.equal(h.ctx.pendingEditorSaveLoad.value, false)
  h.timers.find(t => t.delay === 0).callback(); assert.equal(h.enabled(), true)
})

test('failed save release restores retained dirty draft, including empty text', async () => {
  const h = harness(); const release = h.ctx.acquire('note.md')
  h.tab.content = ''; h.tab.isDirty = true
  const loading = h.ctx.load('note.md'); release(); await loading
  assert.deepEqual(h.writes, ['']); assert.equal(h.tab.isDirty, true)
})

test('navigation or destruction invalidates a waiting load', async () => {
  for (const invalidate of [h => { h.ctx.activeTabId.value = 'other.md' }, h => h.ctx.invalidate()]) {
    const h = harness(); const release = h.ctx.acquire('note.md'); const loading = h.ctx.load('note.md')
    invalidate(h); release(); await loading; assert.deepEqual(h.writes, [])
  }
})

test('post-load callbacks cannot clear newer dirty state or enable a destroyed editor', async () => {
  const h = harness(); await h.ctx.load('note.md')
  h.timers.find(t => t.delay === 0).callback()
  h.tab.content = '用户刚写的新内容'; h.tab.isDirty = true
  h.timers.find(t => t.delay === 50).callback(); assert.equal(h.tab.isDirty, true)
  const disposed = harness(); await disposed.ctx.load('note.md'); disposed.ctx.invalidate()
  for (const timer of disposed.timers) assert.doesNotThrow(timer.callback)
})

test('previous code demonstrates early stale restoration and delayed dirty reset', async () => {
  const old = execFileSync('git', ['show', '68e1c18f:src/views/LibraryMode.vue'], { encoding: 'utf8' })
  const h = harness(old); const release = h.ctx.acquire('note.md')
  await h.ctx.load('note.md'); assert.deepEqual(h.writes, ['保存前缓存']); release()
  h.timers.find(t => t.delay === 0).callback()
  h.tab.isDirty = true; h.timers.find(t => t.delay === 50).callback()
  assert.equal(h.tab.isDirty, false)
})

test('an encoding request can only update the exact tab and library that requested it', async () => {
  for (const change of ['library', 'reopen', 'none']) {
    const h = harness()
    h.tab.textReadEncoding = 'gbk'
    let resolve
    h.ctx.invoke = (cmd, args) => {
      assert.equal(cmd, 'read_text_document')
      assert.equal(args.readOptions.encoding, 'utf-8')
      return new Promise(done => { resolve = done })
    }
    const loading = h.ctx.load('note.md', true, 'utf-8')
    if (change === 'library') h.ctx.store.libraryPath = 'another library'
    if (change === 'reopen') h.ctx.tabs.value = [{ ...h.tab }]
    resolve({content:'重新读取的正文', signature:'disk-2'})
    const result = await loading
    if (change === 'none') {
      assert.equal(result, true)
      assert.equal(h.tab.textReadEncoding, 'utf-8')
      assert.deepEqual(h.writes, ['重新读取的正文'])
    } else {
      assert.equal(result, undefined)
      assert.equal(h.tab.textReadEncoding, 'gbk')
      assert.equal(h.tab.content, '保存前缓存')
      assert.deepEqual(h.writes, [])
    }
  }
})

test('leaving during a large file read discards the first range and its read-only metadata', async () => {
  const h = harness()
  let resolve
  h.ctx.invoke = async () => { throw { code: 'read-too-large' } }
  h.ctx.readLargeTextPreview = (tab, offset, encoding) => {
    assert.equal(encoding, 'gb18030')
    return new Promise(done => { resolve = done })
  }
  h.ctx.applyTextRangeSnapshot = () => assert.fail('a stale first range cannot update the tab')
  const loading = h.ctx.load('note.md', true, 'gb18030')
  await new Promise(done => setImmediate(done))
  h.ctx.activeTabId.value = 'other.md'
  resolve({content:'旧文档的首段', readOnlyReason:'large-file-range'})
  await loading
  assert.equal(h.tab.content, '保存前缓存')
  assert.equal(h.tab.textReadOnlyReason, undefined)
  assert.deepEqual(h.writes, [])
})

test('failed explicit reload retains dirty content and disk identity, including an empty draft', async () => {
  for (const draft of ['用户刚写的正文', '']) {
    const h = harness(), failures = []
    h.tab.content = draft; h.tab.isDirty = true; h.tab.textSignature = 'previous-disk'
    h.ctx.store = { libraryPath: 'library' }
    h.ctx.findFileFormat = () => ({ id: 'markdown', routeName: 'LibraryMode' })
    h.ctx.invoke = async () => { throw { code: 'path-outside-workspace', message: 'path not found' } }
    h.ctx.handleError = (...args) => failures.push(args)
    assert.equal(await h.ctx.load('note.md', true), false)
    assert.equal(h.tab.content, draft)
    assert.equal(h.tab.isDirty, true)
    assert.equal(h.tab.textSignature, 'previous-disk')
    assert.equal(h.tab.textLoadError, undefined)
    assert.deepEqual(h.writes, [draft])
    assert.equal(failures.length, 1)
    h.timers.find(t => t.delay === 0).callback()
    assert.equal(h.enabled(), true)
  }
})

test('explicit reload applies only successful disk content; late results cannot overwrite another editor', async () => {
  for (const navigates of [false, true]) {
    const h = harness()
    h.tab.isDirty = true
    h.ctx.store = { libraryPath: 'library' }
    h.ctx.findFileFormat = () => ({ id: 'markdown', routeName: 'LibraryMode' })
    let resolve
    h.ctx.invoke = () => new Promise(done => { resolve = done })
    const work = h.ctx.load('note.md', true)
    assert.equal(h.tab.content, '保存前缓存')
    if (navigates) h.ctx.activeTabId.value = 'other.md'
    resolve({ content: '磁盘新正文', signature: 'new-disk', contentDigest: 'digest' })
    const success = await work
    if (navigates) {
      assert.equal(success, undefined)
      assert.equal(h.tab.content, '保存前缓存')
      assert.equal(h.tab.isDirty, true)
      assert.deepEqual(h.writes, [])
    } else {
      assert.equal(success, true)
      assert.equal(h.tab.content, '磁盘新正文')
      assert.equal(h.tab.isDirty, false)
      assert.equal(h.tab.textSignature, 'new-disk')
      assert.deepEqual(h.writes, ['磁盘新正文'])
    }
  }
})
