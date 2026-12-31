import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as Vue from 'vue'
import { test } from 'node:test'
const queryModule = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/utils/searchQuery.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, queryModule)
const { searchQueryNeedle } = queryModule.exports
const source = fs.readFileSync('src/components/SearchDocumentPreview.vue', 'utf8')
const script = source.split('<script setup lang="ts">')[1].split('</script>')[0]
function setup() {
  const requests = [], cleanups = [], copied = [], emitted = []
  const props = Vue.reactive({ libraryRoot: '/library', query: '预算', result: { title: 'a', path: '/library/a.md', matchKind: 'body' } })
  const scope = Vue.effectScope()
  const box = { exports: {}, setTimeout, clearTimeout, navigator: { clipboard: { writeText: async text => copied.push(text) } }, defineProps: () => props, defineEmits: () => (...args) => emitted.push(args),
    require: name => name === 'vue' ? { ...Vue, onMounted: () => {}, onBeforeUnmount: fn => cleanups.push(fn) }
      : name === '@tauri-apps/api/core' ? { invoke: (command, args) => new Promise((resolve, reject) => requests.push({ command, args, resolve, reject })) }
      : name.includes('searchQuery') ? queryModule.exports
      : name.includes('sourceExcerpt') ? { sourceExcerpt: (text, source) => `${text}\n来源：${source.path}` }
      : name.includes('searchResultPath') ? { searchResultPath: path => path } : {},
  }
  scope.run(() => vm.runInNewContext(ts.transpileModule(script + '\nglobalThis.state = { preview, loading, error, load, selectedText, copyExcerpt, insertExcerpt, copyStatus, unavailable }', { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, box))
  return { props, requests, copied, emitted, clipboard: box.navigator.clipboard, state: box.state, stop: () => { cleanups.forEach(fn => fn()); scope.stop() } }
}
const settle = async () => { await Promise.resolve(); await Vue.nextTick(); await Promise.resolve() }
test('reference follows the latest draft, drops late disk reads and cancels pending refresh on close', async () => {
  const h = setup()
  h.props.draft = '旧预算'
  await settle()
  h.props.draft = '前言'.repeat(3200) + '预算已改'
  await settle()
  await new Promise(resolve => setTimeout(resolve, 220))
  h.requests[0].resolve({ text: '磁盘旧值' })
  await settle()
  assert.match(h.state.preview.value.text, /预算已改/)
  assert.equal(h.state.preview.value.label, '未保存草稿')
  assert.match(h.state.unavailable.value, /保存来源文档/)
  h.props.draft = undefined
  await settle()
  h.stop()
  await new Promise(resolve => setTimeout(resolve, 220))
  assert.equal(h.requests.length, 1)
})

test('switching results never displays late content from the previous file', async () => {
  const h = setup()
  assert.equal(h.requests[0].command, 'preview_search_document')
  h.props.result = { title: 'b', path: '/library/b.pdf', page: 4, matchKind: 'body' }
  await Vue.nextTick()
  assert.equal(h.requests[1].args.page, 4)
  h.requests[1].resolve({ text: '正确页面', label: '第4页', matchFound: true, truncated: false })
  await settle()
  h.requests[0].resolve({ text: '旧文档' }); await settle()
  assert.equal(h.state.preview.value.text, '正确页面')
  assert.equal(h.state.loading.value, false)
  h.stop()
})
test('failed preview can retry; closing discards pending responses', async () => {
  const h = setup()
  h.requests[0].reject('文件已移动'); await settle()
  assert.match(h.state.error.value, /文件已移动/)
  const retry = h.state.load()
  assert.equal(h.state.error.value, '')
  h.stop()
  h.requests[1].resolve({ text: '迟到结果' }); await retry
  assert.equal(h.state.preview.value, null)
})


test('excerpt uses selected text and resets on a different source', async () => {
  const h = setup()
  h.requests[0].resolve({ text: '整段内容', label: 'Markdown', matchFound: true, truncated: false })
  await settle()
  h.state.selectedText.value = '选中部分'
  await h.state.copyExcerpt()
  assert.equal(h.copied[0], '选中部分\n来源：/library/a.md')
  h.props.result = { path: '/library/b.md', title: 'b', matchKind: 'body' }
  await settle()
  assert.equal(h.state.selectedText.value, '')
  assert.equal(h.state.copyStatus.value, '')
  h.stop()
})


test('clipboard failure keeps the selection for retry', async () => {
  const h = setup()
  h.state.selectedText.value = '保留摘录'
  h.clipboard.writeText = async () => { throw new Error('denied') }
  await h.state.copyExcerpt()
  assert.match(h.state.copyStatus.value, /复制失败/)
  assert.equal(h.state.selectedText.value, '保留摘录')
  h.clipboard.writeText = async text => h.copied.push(text)
  await h.state.copyExcerpt()
  assert.match(h.state.copyStatus.value, /已复制/)
  h.stop()
})

test('explicit side reference docks immediately, survives searches and clears on library change', async () => {
  const source = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
  const handler = source.slice(source.indexOf('const referencePinned ='), source.indexOf('const openSearchPreview ='))
  const scope = Vue.effectScope()
  const entries = new Map()
  const localStorage = { getItem: key => entries.get(key) || null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) }
  const moduleAt = (path, dependencies = {}) => {
    const exports = {}
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
      { exports, localStorage, require: name => dependencies[name] })
    return exports
  }
  const reference = moduleAt('src/services/workspaceReference.ts', { '../utils/workSessions': moduleAt('src/utils/workSessions.ts') })
  const capturedBefore = []
  const context = { captureLiveMarkdown: () => capturedBefore.push(context.searchPreviewResult.value?.path),
    searchQueryNeedle, ref: Vue.ref, shallowRef: Vue.shallowRef, computed: Vue.computed, watch: Vue.watch, searchQuery: Vue.ref('预算'), searchObjectTypes: Vue.ref([]),
    activeSidebarTab: Vue.ref('files'), searchPreviewResult: Vue.ref(null), store: Vue.reactive({ libraryPath: '/a' }),
    findFileFormat: () => ({ id: 'markdown' }), ...reference }
  scope.run(() => vm.runInNewContext(ts.transpileModule(handler + '\nglobalThis.state = { referencePinned, searchPreviewQuery, showSearchPreview }', { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context))
  const result = { path: '/a/note.md', title: 'note', matchKind: 'body' }
  context.state.showSearchPreview(result)
  assert.equal(context.state.referencePinned.value, true)
  context.searchQuery.value = '计划'
  context.activeSidebarTab.value = 'outline'
  await Vue.nextTick()
  assert.equal(context.searchPreviewResult.value.path, result.path)
  assert.equal(context.state.searchPreviewQuery.value, '预算')
  context.state.showSearchPreview({ path: '/a/other.md', title: 'other', matchKind: 'body' })
  assert.deepEqual(capturedBefore, [undefined, result.path])
  assert.equal(context.searchPreviewResult.value.path, '/a/other.md')
  assert.equal(context.state.searchPreviewQuery.value, '计划')
  context.store.libraryPath = '/b'
  await Vue.nextTick()
  assert.equal(context.searchPreviewResult.value, null)
  assert.equal(context.state.referencePinned.value, false)
  context.store.libraryPath = '/a'
  await Vue.nextTick()
  assert.equal(context.searchPreviewResult.value.path, '/a/other.md')
  assert.equal(context.state.searchPreviewQuery.value, '计划')
  scope.stop()
})

test('normal result opens use main document navigation and never replace the reference', () => {
  const library = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
  const handler = library.slice(library.indexOf('const openKnowledgeSearchResult ='), library.indexOf('const handleLoadChildren ='))
  const calls = []
  const reference = { path: '/a/reference.md' }
  const context = { searchQueryNeedle, searchReturn: { remember: key => calls.push(['remember', key]) }, searchMatchKey: r => r.path,
    supportsBodySearchLocation: id => id === 'markdown',
    router: {}, searchQuery: { value: '预算' }, searchNavigationSequence: 0, searchPreviewResult: { value: reference },
    openManagedFile: (...args) => calls.push(['file', ...args]), openManagedObject: (...args) => calls.push(['object', ...args]),
    routeForFile: () => null, opensInLibraryShell: () => true, findFileFormat: () => 'markdown', handleNodeSelect: paths => calls.push(['select', paths]),
  }
  vm.runInNewContext(ts.transpileModule(handler + '\nglobalThis.open = openKnowledgeSearchResult', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context)
  context.open({ path: '/a/note.md', objectType: 'markdown', matchKind: 'body' })
  assert.equal(calls.at(-1)[0], 'file'); assert.equal(calls.at(-1)[2], '/a/note.md')
  assert.equal(calls.at(-1)[3].searchNeedle, '预算')
  context.open({ path: '/a/data.pdf', objectType: 'pdf', page: 4 })
  assert.equal(calls.at(-1)[0], 'object'); assert.equal(calls.at(-1)[2].page, 4)
  context.open({ path: '/a/title.md', objectType: 'markdown', matchKind: 'filename' })
  assert.equal(calls.at(-1)[0], 'select')
  assert.equal(context.searchPreviewResult.value, reference)
  assert.doesNotMatch(handler, /showSearchPreview|searchPreviewResult\s*\./)
})

test('main open and side reference remain distinct accessible actions', () => {
  const library = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
  const card = fs.readFileSync('src/components/SearchFileCard.vue','utf8')
  assert.ok(library.includes('@open="openSearchCard(file, $event)" @reference="openSearchCard(file, $event, true)"'))
  assert.match(library, /if \(reference\) showSearchPreview\(result\)\s+else openKnowledgeSearchResult\(result\)/)
  assert.match(card, /:aria-label="`打开 \$\{file.title\}`" @click="\$emit\('open', first\)"/)
  assert.match(card, /:aria-label="`在侧边参考 \$\{file.title\}`" @click="\$emit\('reference', first\)"><PanelRightOpen :size="16" aria-hidden="true"/)
  assert.doesNotMatch(source, /固定为参考|取消固定|\$emit\('pin'\)/)
  assert.match(source, /在主编辑区打开/)
  assert.match(source, /返回编辑/)
  assert.match(source, /关闭参考/)
})

test('arrow keys move between main-open actions without opening files or swallowing Enter', () => {
  const library = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
  const start = library.indexOf('const navigateSearchResults =')
  const handler = library.slice(start, library.indexOf('const knowledgeSearchRunning =', start))
  const context = {}
  vm.runInNewContext(ts.transpileModule(handler + '\nglobalThis.navigate = navigateSearchResults', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context)
  let focused = -1, prevented = 0
  const buttons = [0, 1, 2].map(index => ({ closest: () => null, getClientRects:()=>[{}], focus: () => { focused = index } }))
  const event = (key, index, matches = true) => ({ key, currentTarget: { querySelectorAll: () => buttons }, target: {
    matches: () => matches, closest: () => ({ querySelector: () => buttons[index] }),
  }, preventDefault: () => { prevented++ } })
  context.navigate(event('ArrowDown', 0)); assert.equal(focused, 1)
  context.navigate(event('ArrowUp', 1)); assert.equal(focused, 0)
  context.navigate(event('ArrowUp', 0)); assert.equal(focused, 0)
  context.navigate(event('ArrowDown', 2)); assert.equal(focused, 2)
  assert.equal(prevented, 4)
  context.navigate(event('Enter', 1))
  context.navigate(event('ArrowDown', 1, false))
  context.navigate({ ...event('ArrowDown', 1), isComposing: true })
  context.navigate({ ...event('ArrowDown', 1), ctrlKey: true })
  assert.equal(prevented, 4)
})

test('explicit return hides the reference, retains its source and focuses a visible writable editor after rendering', async () => {
  const library = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
  const handler = library.slice(library.indexOf('const returnToEditorFromReference ='), library.indexOf('const showSearchPreview ='))
  const order = []
  const hidden = { getClientRects: () => [], matches: () => false, focus: () => assert.fail('hidden editor') }
  const readonly = { getClientRects: () => [1], matches: () => true, focus: () => assert.fail('readonly editor') }
  const writable = { getClientRects: () => [1], matches: () => false, focus: () => order.push('focus') }
  const editor = { querySelectorAll: () => [hidden, readonly, writable], focus: () => order.push('fallback') }
  const reference = { path: 'source.md', title: '参考资料' }
  const context = {
    searchPreviewResult: { value: reference }, nextTick: async () => order.push('render'), document: { querySelector: () => editor },
    activeIsMarkdown: { value: false }, activeFormatCanEdit: { value: true }, documentPreviewActive: { value: false },
    lastLoadedPath: 'draft.md', activeTabId: { value: 'draft.md' }, focusAfterSearch: () => order.push('markdown'),
  }
  vm.runInNewContext(ts.transpileModule(handler + '\nglobalThis.run = returnToEditorFromReference', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context)
  await context.run()
  assert.equal(context.searchPreviewResult.value, reference)
  assert.deepEqual(order, ['render', 'focus'])
  editor.querySelectorAll = () => []
  await context.run()
  assert.equal(editor.tabIndex, -1)
  assert.equal(order.at(-1), 'fallback')
  context.activeIsMarkdown.value = true
  await context.run()
  assert.deepEqual(order.slice(-2), ['render', 'markdown'])
  context.lastLoadedPath = 'different.md'
  await context.run()
  assert.deepEqual(order.slice(-2), ['render', 'fallback'])
  assert.match(source, /@click="\$emit\('returnToEditor'\)"/)
  assert.match(library, /@return-to-editor="referenceVisible = false; returnToEditorFromReference\(\)"/)
  assert.match(library, /@close="referenceVisible = false"/)
  assert.match(library, /@clear-source="referenceVisible = false; searchPreviewResult = null"/)
})

test('direct excerpt insertion requires a live bookmark in the current writable Markdown note', () => {
  const library = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
  const handler = library.slice(library.indexOf('let referenceBookmark:'), library.indexOf('const externalChange ='))
  const calls = [], node = {}
  const range = { startContainer: node, endContainer: node, cloneRange: () => ({ ...range }), collapse: end => calls.push(['collapse', end]) }
  const root = { contains: n => n === node, focus: () => calls.push(['focus']) }
  const selection = { rangeCount: 1, anchorNode: node, focusNode: node, getRangeAt: () => range, removeAllRanges() {}, addRange() {} }
  const context = {
    vditor: { getCurrentMode: () => 'wysiwyg', vditor: { wysiwyg: { element: root }, undo: { addToUndoStack: () => calls.push(['undo']) } }, insertMD: text => calls.push(['insert', text]) },
    isVditorReady: true, lastLoadedPath: '/lib/note.md', watch: () => {}, activeIsMarkdown: { value: true }, activeFormatCanEdit: { value: true }, activeTabId: { value: '/lib/note.md' },
    searchPreviewResult: { value: { path: '/lib/source.md' } }, store: { libraryPath: '/lib' },
    showTextNotice: text => calls.push(['notice',text]),
    sourceExcerpt: text => `> ${text}`, window: { getSelection: () => selection }, message: { warning: () => calls.push(['warning']), success() {} },
  }
  vm.runInNewContext(ts.transpileModule(handler + '\nglobalThis.run = insertReferenceExcerpt; globalThis.remember = rememberReferenceInsertionPoint', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context)
  context.run('摘录'); assert.equal(calls.at(-1)[0], 'warning')
  context.remember(); context.activeTabId.value = '/lib/other.md'
  context.run('摘录'); assert.equal(calls.at(-1)[0], 'warning')
  context.activeTabId.value = '/lib/note.md'; context.activeFormatCanEdit.value = false
  context.run('摘录'); assert.equal(calls.filter(x => x[0] === 'insert').length, 0)
  context.activeFormatCanEdit.value = true; context.run('摘录')
  assert.equal(calls.filter(x => x[0] === 'insert').length, 1)
  assert.match(calls.find(x => x[0] === 'notice')[1], /摘录.*尚未保存/)
  assert.equal(calls.filter(x => x[0] === 'undo').length, 2)
  assert.equal(calls.find(x => x[0] === 'collapse')[1], false)
})

test('manual reference refresh clears selection and ignores an older read', async () => {
  const h = setup()
  h.requests[0].resolve({ text: '原文' }); await settle()
  h.state.selectedText.value = '旧摘录'
  const pending = h.state.load()
  assert.equal(h.state.selectedText.value, '')
  assert.equal(h.state.preview.value, null)
  h.requests[1].resolve({ text: '保存后的新内容' }); await pending
  assert.equal(h.state.preview.value.text, '保存后的新内容')
  h.stop()
})

async function pdfPreview(kind, verified = true) {
  const h = setup()
  h.props.result = { title: '预算', path: '/library/预算.pdf', page: 1, matchKind: kind,
    ...(kind === 'annotation' ? { annotationId: 'comment-1' } : {}) }
  h.props.insertTarget = '安排.md'
  await Vue.nextTick()
  h.requests[1].resolve({ text: '旧预算', label: '批注', sourceDigest: 'a'.repeat(64),
    companionRevision: verified ? 'b'.repeat(64) : undefined })
  await settle()
  h.state.selectedText.value = '预算'
  return h
}

for (const kind of ['annotation', 'ocr']) {
  test('unverified PDF ' + kind + ' is readable but cannot become a current citation', async () => {
    const h = await pdfPreview(kind, false)
    assert.equal(h.state.preview.value.text, '旧预算')
    await h.state.copyExcerpt()
    await h.state.insertExcerpt()
    assert.equal(h.requests.length, 2)
    assert.equal(h.copied.length + h.emitted.length, 0)
    assert.match(h.state.unavailable.value, /核对/)
    h.stop()
  })
  test('recheck PDF and ' + kind + ' at use, including a replacement after preview', async () => {
    const h = await pdfPreview(kind)
    const insertion = h.state.insertExcerpt()
    const verify = h.requests[2]
    assert.equal(verify.command, 'verify_pdf_reference')
    assert.equal(verify.args.sourceDigest, 'a'.repeat(64))
    assert.equal(verify.args[kind === 'ocr' ? 'expectedOcrRevision' : 'expectedRevision'], 'b'.repeat(64))
    assert.equal(h.emitted.length, 0)
    verify.resolve({})
    await insertion
    assert.deepEqual(h.emitted[0], ['insertExcerpt', '预算', 'a'.repeat(64)])
    const copy = h.state.copyExcerpt()
    h.requests[3].reject('changed')
    await copy
    assert.equal(h.copied.length, 0)
    assert.match(h.state.unavailable.value, /刷新/)
    h.stop()
  })
}
test('a delayed verification cannot insert into another note with the same name', async () => {
  const h = await pdfPreview('annotation')
  h.props.insertPath = '/library/甲/安排.md'
  const insertion = h.state.insertExcerpt()
  h.props.insertPath = '/library/乙/安排.md'
  h.requests[2].resolve({})
  await insertion
  assert.equal(h.emitted.length, 0)
  h.stop()
})
