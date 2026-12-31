import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { computed, shallowRef } from 'vue'
import { installMarkdownDrafts } from './lib/markdown-draft-fixture.mjs'
import { test } from 'node:test'
const source = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
const code = source.slice(source.indexOf('const fetchHistory = async'), source.indexOf('const clearAllHistory ='))
function setup() {
  const requests = [], values = [], messages = []
  const tab = { id: 'A', path: 'A', content: '当前草稿', isDirty: false }
  let display = tab.content
  const ctx = vm.createContext({
    computed, activeEmbeddedEditor: shallowRef(null),
    historyGeneration: 0, historyList: { value: [] }, historyLoading:{value:false}, historyError:{value:''}, activeTabId: { value: 'A' }, store: { libraryPath: 'root', updateTabContent: () => {} }, wordCount: { value: 0 },
    vditor: { setValue: value => { display = value; values.push(value) }, getValue: () => display, getCurrentMode: () => 'wysiwyg' },
    isVditorReady: true, lastLoadedPath: 'A', tabs: { value: [tab] }, loadedMarkdownTab: tab, suppressEditorInput: false,
    editorDisplayBaseline: display, preserveReferenceSyntax: () => {}, syncOutlineManual: () => {},
    recordWindowDraftActivity: () => {}, renderMarkdownSource(editor, before, raw) {
      assert.equal(editor.getValue(), before)
      editor.setValue(raw)
      return editor.getValue()
    },
    historyComparison: { value: null }, historyActionBusy: { value: false }, historyActionError: { value: '' }, comparisonGeneration: 0,
    closeHistoryComparison: () => { ctx.comparisonGeneration++; ctx.historyComparison.value = null }, confirmAppAction: async () => true,
    activeFormatCanEdit: { value: true }, hasPendingMainTextSave: () => false,
    showTextNotice: value => messages.push({ type: 'success', value }),
    message: Object.fromEntries(['error', 'success', 'warning'].map(type => [type, value => messages.push({ type, value })])),
    invoke: (command, args) => new Promise((resolve, reject) => requests.push({ command, args, resolve, reject })),
    dialog: {},
  })
  ctx.activeTextTab = { get value() { return ctx.tabs.value.find(t => t.id === ctx.activeTabId.value) } }
  installMarkdownDrafts(ctx, source)
  ctx.markdownSources.set(tab, { raw: tab.content, display })
  vm.runInContext(ts.transpile(code + '\nglobalThis.actions = { fetchHistory, restoreHistory, recoverHistory }', { target: ts.ScriptTarget.ES2022 }), ctx)
  return { ctx, requests, values, messages, ...ctx.actions }
}
test('late history of A cannot populate B, even when timestamps collide', async () => {
  const x = setup(), a = x.fetchHistory()
  x.ctx.activeTabId.value = 'B'; const b = x.fetchHistory()
  x.requests[1].resolve([[1, 'B正文']]); await b
  x.requests[0].resolve([[1, 'A正文']]); await a
  assert.equal(x.ctx.historyList.value[0].content, 'B正文')
  assert.equal(x.ctx.historyList.value[0].path, 'B')
})
test('closed file and late failures cannot change the new context', async () => {
  const x = setup(), a = x.fetchHistory()
  x.ctx.activeTabId.value = null; await x.fetchHistory()
  x.requests[0].reject(Error('old failure')); await a
  assert.equal(x.messages.length, 0); assert.equal(x.ctx.historyList.value.length, 0)
})
test('refresh keeps the compared version only if its file, timestamp and content still match', async () => {
  const x = setup()
  async function load(content) {
    const pending = x.fetchHistory()
    x.requests.at(-1).resolve([[1, content]])
    await pending
  }
  await load('旧稿')
  const entry = x.ctx.historyList.value[0]
  await load('旧稿')
  assert.equal(x.ctx.historyList.value[0], entry)
  await load('另一个版本')
  assert.notEqual(x.ctx.historyList.value[0], entry)
  await x.restoreHistory(entry)
  assert.equal(x.requests.length, 3)
  assert.equal(x.values.length, 0)
})
test('restore rejects stale entries, loading editors, read-only and pending writes', async () => {
  const x = setup(), load = x.fetchHistory(); x.requests[0].resolve([[1, '历史正文']]); await load
  const entry = x.ctx.historyList.value[0]
  x.ctx.lastLoadedPath = 'B'; x.restoreHistory(entry)
  x.ctx.lastLoadedPath = 'A'; x.ctx.activeFormatCanEdit.value = false; x.restoreHistory(entry)
  x.ctx.activeFormatCanEdit.value = true; x.ctx.hasPendingMainTextSave = () => true; x.restoreHistory(entry)
  x.ctx.hasPendingMainTextSave = () => false; x.restoreHistory({ ...entry })
  assert.equal(x.values.length, 0)
  const preview = x.restoreHistory(entry)
  assert.equal(x.requests[1].command, 'compare_history_version')
  x.requests[1].resolve({ content: '历史正文', disk: '磁盘正文', diskSignature: 'disk', historySignature: 'history' }); await preview
  assert.equal(x.values.length, 0)
  const recovery = x.recoverHistory('replace'); await new Promise(resolve => setImmediate(resolve))
  assert.equal(x.requests[2].command, 'prepare_history_restore')
  assert.equal(x.requests[2].args.currentDraft, '当前草稿')
  x.requests[2].resolve('历史正文'); await recovery
  assert.deepEqual(x.values, ['历史正文'])
  assert.equal(x.ctx.markdownAnchor(x.ctx.loadedMarkdownTab).raw, '历史正文')
  assert.equal(x.ctx.tabs.value[0].isDirty, true)
  assert.match(x.messages.at(-1).value, /尚未保存/)
  assert.equal(x.requests[3].command, 'list_history')
})
test('a source-only edit during history protection preserves the new draft even when the display is unchanged', async () => {
  const x = setup(), load = x.fetchHistory()
  x.requests[0].resolve([[1, '历史正文']]); await load
  const tab = x.ctx.loadedMarkdownTab, display = x.ctx.vditor.getValue()
  x.ctx.rememberSourceDraft(tab, '当前  \n草稿', display)
  const preview = x.restoreHistory(x.ctx.historyList.value[0])
  x.requests[1].resolve({ content: '历史正文', diskSignature: 'd', historySignature: 'h' }); await preview
  const recovery = x.recoverHistory('replace'); await new Promise(resolve => setImmediate(resolve))
  assert.equal(x.requests[2].args.currentDraft, '当前  \n草稿')
  x.ctx.rememberSourceDraft(tab, '当前\n草稿', display)
  x.requests[2].resolve('历史正文'); await recovery
  assert.equal(x.ctx.markdownAnchor(tab).raw, '当前\n草稿')
  assert.equal(x.values.length, 0)
  assert.match(x.ctx.historyActionError.value, /未替换/)
})

test('delete is bound to its source and cannot refresh a different document', async () => {
  const component = fs.readFileSync('src/components/HistoryVersionList.vue','utf8')
  const code = component.slice(component.indexOf('const selectAction ='),component.indexOf('const saveNote ='))
  const requests=[], emitted=[]
  const ctx=vm.createContext({menu:{timestamp:1,show:true},metadata:{value:{}},props:{path:'A',libraryRoot:'root'},generation:1,disposed:false,dialog:{},confirmAppAction:async()=>true,emit:(...a)=>emitted.push(a),message:{error:()=>{}},invoke:(command,args)=>new Promise(resolve=>requests.push({command,args,resolve}))})
  vm.runInContext(ts.transpile(code+'\nglobalThis.run=selectAction',{target:ts.ScriptTarget.ES2022}),ctx)
  const deletion=ctx.run('delete'); await new Promise(resolve=>setImmediate(resolve))
  ctx.props.path='B'; ctx.generation++
  requests[0].resolve(); await deletion
  assert.equal(requests[0].args.path,'A'); assert.equal(requests[0].args.libraryRoot,'root'); assert.deepEqual(emitted,[])
})

test('draft changes during protection and protection errors never replace the editor', async () => {
  const x = setup(), load = x.fetchHistory(); x.requests[0].resolve([[1, '历史正文']]); await load
  const entry = x.ctx.historyList.value[0], preview = x.restoreHistory(entry)
  x.requests[1].resolve({ content: '历史正文', disk: '磁盘', diskSignature: 'd', historySignature: 'h' }); await preview
  let recovery = x.recoverHistory('replace'); await new Promise(resolve => setImmediate(resolve))
  x.requests[2].reject(Error('保护失败')); await recovery
  assert.equal(x.values.length, 0); assert.match(x.ctx.historyActionError.value, /保护失败/)
  recovery = x.recoverHistory('replace'); await new Promise(resolve => setImmediate(resolve))
  x.ctx.vditor.getValue = () => '刚新增的草稿'
  x.requests[3].resolve('历史正文'); await recovery
  assert.equal(x.values.length, 0); assert.match(x.ctx.historyActionError.value, /未替换/)
})
