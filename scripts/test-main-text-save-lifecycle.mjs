import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { execFileSync } from 'node:child_process'
import ts from 'typescript'
import { installMarkdownDrafts } from './lib/markdown-draft-fixture.mjs'
import { test } from 'node:test'

// Execute the production save action, replacing only its environment/IPC.
const source = fs.readFileSync('src/views/LibraryMode.vue', 'utf8')
const receipt = fs.readFileSync('src/utils/textSaveReceipt.ts', 'utf8').replaceAll('export ', '')
const helpers = ['services/backgroundTextNotice', 'utils/textSourceConflict']
  .map(name => fs.readFileSync('src/' + name + '.ts', 'utf8').replace(/^import .*$/gm, '').replaceAll('export ', ''))
const service = fs.readFileSync('src/services/markdownForSave.ts', 'utf8')
assert.ok(service.includes('export async function markdownForSave'))
helpers.push(service.slice(service.indexOf('export async function markdownForSave')).replace('export ', ''))
const ownershipSource = fs.readFileSync('src/utils/mainTextSaveOwnership.ts', 'utf8').replaceAll('export ', '')
const ownershipContext = vm.createContext({})
vm.runInContext(ts.transpileModule(ownershipSource + '\nglobalThis.acquire = tryAcquireMainTextSave; globalThis.pending = hasPendingMainTextSave', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText, ownershipContext)
function harness(viewSource = source) {
  const tab = { id: 'note.md', path: 'note.md', title: '会议记录', content: '周五交付', isDirty: true, textSignature: 'old' }
  const requests = [], errors = [], messages = [], writes = []
  let guards = 0
  const editor = { getValue: () => tab.content, setValue: value => writes.push(value), getCurrentMode: () => 'wysiwyg' }
  const notice = (value, kind) => (kind === 'error' ? errors : messages).push(value)
  const ctx = vm.createContext({
    nextTick: callback => callback(), dialog: {}, activeEmbeddedEditor: { value: false }, externalChange: { show: false },
    activeIsMarkdown: { value: true }, lastLoadedPath: tab.path,
    loadedMarkdownTab: tab, markdownSessions: new WeakMap(), editorLoadGeneration: 1,
    hasPendingMainTextSave: ownershipContext.pending, fileNameWithExtension: path => path.split('/').pop(),
    showTextNotice: notice, dismissTextNotice() {},
    vditor: editor, activeTabId: { value: tab.id }, tabs: { value: [tab] },
    store: { libraryPath: 'library-a' }, currentLibGitEnabled: { value: false },
    currentFileReloadBusy: { value: false },
    savingTextTabs: new Set(), suppressEditorInput: false, editorDisplayBaseline: null, lastPromptedExternalSignature: '',
    tryAcquireMainTextSave: ownershipContext.acquire,
    beginWindowSave: () => { guards++; return () => { guards-- } },
    normalizeTextSaveOptions: value => value && typeof value === 'object' ? value : {},
    findFileFormat: () => ({ id: 'markdown', routeName: 'LibraryMode' }), isFormatCapabilitySupported: () => true,
    invoke: (command, args) => new Promise((resolve, reject) => requests.push({ command, args, resolve, reject })),
    updateTabFromTextSnapshot: (t, snapshot) => { t.content = snapshot.content; t.isDirty = false; t.textSignature = snapshot.signature },
    message: { success: notice, warning: notice, error: value => notice(value, 'error') },
    fetchAllTags: async () => {},
    handleError: error => errors.push(error), setTimeout: callback => callback(),
  })
  ctx.activeTextTab = { get value() { return ctx.tabs.value.find(t => t.id === ctx.activeTabId.value) } }
  installMarkdownDrafts(ctx, source)
  const start = viewSource.indexOf('const saveCurrentFile = async')
  const end = viewSource.indexOf('const syncUserSelectedVditorMode', start)
  assert.ok(start > 0 && end > start)
  vm.runInContext(ts.transpileModule([receipt, ...helpers, viewSource.slice(start, end), 'globalThis.save = saveCurrentFile'].join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, ctx)
  const resolve = (index = 0) => requests[index].resolve({ content: requests[index].args.content, signature: `disk-${index}` })
  // Markdown projection is asynchronous. Exercise edits after IPC dispatch,
  // separately from navigation during the initial projection below.
  async function submit() {
    const index = requests.length
    const done = ctx.save()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(requests[index]?.command, 'write_text_document')
    assert.equal(requests[index].args.path, tab.path)
    return { done }
  }
  return { tab, ctx, requests, errors, messages, writes, resolve, submit, guards: () => guards }
}

test('a successful save with a history warning advances identity and retains subsequent input', async () => {
  const x = harness(), {done: save} = await x.submit(), submitted = x.tab.content
  x.tab.content += '，随后补充'
  x.requests[0].resolve({content:submitted,signature:'disk-with-warning',historyWarning:'文件已保存，但新历史未追加'})
  await save
  assert.equal(x.tab.textSignature,'disk-with-warning'); assert.equal(x.tab.isDirty,true)
  assert.match(x.tab.content,/随后补充/);assert.equal(x.errors.length,0)
  assert.equal(x.messages.length,1);assert.match(x.messages[0],/新增编辑尚未保存/)
})

test('pre-fix code reproduces lost subsequent typing and cross-tab overwrite', async () => {
  const old = execFileSync('git', ['show', '5251c5d7:src/views/LibraryMode.vue'], { encoding: 'utf8' })
  const typing = harness(old); const first = typing.ctx.save(); typing.tab.content += '，价格还要确认'
  typing.resolve(); await first
  assert.equal(typing.tab.content, '周五交付'); assert.equal(typing.tab.isDirty, false)
  const switching = harness(old); const second = switching.ctx.save()
  switching.ctx.activeTabId.value = 'budget.md'
  switching.ctx.vditor = { getValue: () => '预算 3000', setValue: value => switching.writes.push(value) }
  switching.resolve(); await second; assert.deepEqual(switching.writes, ['周五交付'])
})

test('saving during a disk reload is blocked until the read completes', async () => {
  const h = harness()
  h.ctx.currentFileReloadBusy.value = true
  await h.ctx.save()
  assert.equal(h.requests.length, 0)
  assert.equal(h.tab.isDirty, true)
  assert.equal(h.tab.textSignature, 'old')
  assert.equal(h.guards(), 0)
  h.ctx.currentFileReloadBusy.value = false
  const {done: retry} = await h.submit(); h.resolve(); await retry
  assert.equal(h.tab.isDirty, false)
})

test('Ctrl+S on read-only content reports the actual reason without attempting a write', async () => {
  for (const reason of ['readonly', 'large-file-range']) {
    const h = harness()
    h.tab.textReadOnlyReason = reason
    h.ctx.activeSaveTitle = { value: reason === 'readonly' ? '文件为只读，不能覆盖保存' : '大文件范围预览为只读模式' }
    await h.ctx.save()
    assert.deepEqual(h.messages, [h.ctx.activeSaveTitle.value])
    assert.equal(h.guards(), 0)
    assert.equal(h.requests.length, 0)
    assert.equal(h.ctx.textWrites.has(h.tab), false)
    assert.equal(h.tab.textSignature, 'old')
  }
})

test('switching or editing during Markdown projection aborts the stale submission and releases the guard', async () => {
  for (const action of ['switch', 'type']) {
    const h = harness()
    const saving = h.ctx.save()
    assert.equal(h.guards(), 1)
    if (action === 'switch') h.ctx.activeTabId.value = 'other.md'
    else h.tab.content += '，刚才那条先别发'
    const draft = h.tab.content
    await saving
    assert.equal(h.requests.length, 0)
    assert.equal(h.tab.content, draft)
    assert.equal(h.tab.textSignature, 'old')
    assert.equal(h.tab.isDirty, true)
    assert.equal(h.guards(), 0)
    assert.equal(h.ctx.textWrites.has(h.tab), false)
    assert.deepEqual(h.errors, [])
    h.ctx.activeTabId.value = h.tab.id
    const { done } = await h.submit()
    assert.equal(h.requests[0].args.content, draft)
    h.resolve()
    await done
    assert.equal(h.tab.isDirty, false)
  }
})

test('slow save retains subsequent typing and advances signature for the next save', async () => {
  const h = harness(); const {done: first} = await h.submit()
  assert.equal(h.guards(), 1)
  h.tab.content += '，价格还要确认'
  h.resolve(); await first
  assert.equal(h.tab.content, '周五交付，价格还要确认'); assert.equal(h.tab.isDirty, true)
  assert.equal(h.tab.textSignature, 'disk-0'); assert.deepEqual(h.writes, []); assert.equal(h.guards(), 0)
  const {done: second} = await h.submit(); assert.equal(h.requests[1].args.expectedSignature, 'disk-0')
  assert.equal(h.requests[1].args.content, h.tab.content)
  h.resolve(1); await second; assert.equal(h.tab.isDirty, false)
})

test('deleting all text during a pending save retains the empty dirty draft', async () => {
  const h = harness(); const {done: saving} = await h.submit(); h.tab.content = ''
  h.resolve(); await saving; assert.equal(h.tab.content, ''); assert.equal(h.tab.isDirty, true)
})

test('switching tabs never writes an old receipt into the newly active editor', async () => {
  const h = harness(); const {done: saving} = await h.submit()
  h.ctx.activeTabId.value = 'budget.md'; h.ctx.vditor = { getValue: () => '预算 3000', setValue: v => h.writes.push(v) }
  h.resolve(); await saving; assert.deepEqual(h.writes, []); assert.equal(h.tab.isDirty, false)
})

test('A → B → A before the receipt never reads B as the current draft of A', async () => {
  for (const later of [undefined, '', '周五交付，开票日期待确认']) {
    const h = harness()
    const {done} = await h.submit()
    const submitted = h.requests[0].args.content
    if (later !== undefined) h.tab.content = later
    h.ctx.editorLoadGeneration += 2
    h.ctx.lastLoadedPath = ''
    h.ctx.loadedMarkdownTab = {path:'other.md'}
    let reads = 0
    h.ctx.vditor.getValue = () => { reads++; return '其他文件的内容' }
    h.resolve()
    await done
    assert.equal(reads, 0)
    assert.equal(h.tab.content, later ?? submitted)
    assert.equal(h.tab.isDirty, later !== undefined)
    assert.equal(h.tab.textSignature, 'disk-0')
    assert.deepEqual(h.errors, [])
    assert.equal(h.guards(), 0)
  }
})

test('a conflict arriving during a return is actionable without comparing another document', async () => {
  const h = harness()
  const {done} = await h.submit()
  h.ctx.editorLoadGeneration += 2
  h.ctx.lastLoadedPath = ''
  h.ctx.openTextConflict = () => assert.fail('cannot compare an editor still showing the other tab')
  h.requests[0].reject({code:'external-modified', message:'文件已在外部修改'})
  await done
  assert.equal(h.tab.content, '周五交付')
  assert.equal(h.tab.textSignature, 'old')
  assert.equal(h.tab.isDirty, true)
  assert.equal(h.ctx.textWrites.get(h.tab), 'failed')
  assert.deepEqual(h.errors, ['note.md 保存失败 · 文件已在外部修改'])
})

test('return and retry remove only the old tab receipt, including delayed errors', async () => {
  const h = harness()
  const live = new Set()
  const show = (content, options) => {
    const ref = { content, leave: options.onLeave, destroy: () => live.delete(ref) }
    live.add(ref)
    return ref
  }
  h.ctx.message = { success: show, error: show }
  const other = { path:'other.md' }
  h.ctx.showBackgroundReceipt(h.ctx.message, other, 'other.md 保存失败', 'error')
  const {done} = await h.submit()
  h.ctx.activeTabId.value = 'other.md'
  h.tab.content += '，补充'
  h.resolve(); await done
  assert.equal(live.size, 2)
  const late = [...live].find(item => item.content.includes('新增编辑尚未保存'))
  assert.ok(late)
  h.ctx.dismissBackgroundReceipt(h.tab)
  assert.deepEqual([...live].map(item => item.content), ['other.md 保存失败'])
  h.ctx.activeTabId.value = h.tab.id
  const {done: second} = await h.submit()
  h.ctx.activeTabId.value = 'other.md'
  h.requests[1].reject(new Error('磁盘写入失败')); await second
  late.leave()
  assert.deepEqual([...live].map(item => item.content), ['other.md 保存失败', 'note.md 保存失败 · 磁盘写入失败'])
  h.ctx.activeTabId.value = h.tab.id
  const {done: retry} = await h.submit()
  h.resolve(2); await retry
  assert.deepEqual([...live].map(item => item.content), ['other.md 保存失败'])
  assert.equal(h.tab.isDirty, false)
})

test('destroying or replacing the editor while saving does not access the old view', async () => {
  for (const replacement of [null, { getValue: () => '新工作面', setValue: () => assert.fail('old receipt touched replacement') }]) {
    const h = harness(); const {done: saving} = await h.submit(); h.ctx.vditor = replacement
    h.resolve(); await saving; assert.deepEqual(h.errors, []); assert.equal(h.guards(), 0)
  }
})

test('failed native save preserves draft and signature and permits an explicit retry', async () => {
  const h = harness(); const {done: first} = await h.submit(); h.requests[0].reject(new Error('磁盘写入失败')); await first
  assert.equal(h.tab.isDirty, true); assert.equal(h.tab.textSignature, 'old'); assert.equal(h.guards(), 0)
  assert.deepEqual(h.errors, ['note.md 保存失败 · 磁盘写入失败'])
  assert.equal(h.ctx.textWrites.get(h.tab), 'failed')
  const {done: retry} = await h.submit(); h.resolve(1); await retry; assert.equal(h.tab.isDirty, false)
  assert.equal(h.ctx.textWrites.has(h.tab), false)
})

test('repeated save while pending does not submit a second stale request', async () => {
  const h = harness(); const {done: first} = await h.submit(); h.tab.content += '，补充'
  await h.ctx.save(); assert.equal(h.requests.length, 1); assert.equal(h.guards(), 1)
  assert.ok(h.messages.some(value => value.includes('正在保存')))
  h.resolve(); await first; assert.equal(h.tab.isDirty, true)
})

test('switching libraries does not retarget the follow-up Git commit', async () => {
  const h = harness(); h.ctx.currentLibGitEnabled.value = true
  const {done: first} = await h.submit(); h.ctx.store.libraryPath = 'library-b'; h.resolve(); await first
  assert.equal(h.requests[1].command, 'git_commit'); assert.equal(h.requests[1].args.libraryPath, 'library-a')
  h.requests[1].resolve()
})

test('a recreated component cannot resubmit the same path until the old receipt settles', async () => {
  const oldView = harness(); const {done: saving} = await oldView.submit(); oldView.ctx.vditor = null
  const newView = harness(); await newView.ctx.save()
  assert.equal(newView.requests.length, 0); assert.equal(newView.guards(), 0)
  assert.ok(newView.messages.some(value => value.includes('正在保存')))
  oldView.resolve(); await saving
  const {done: retry} = await newView.submit(); assert.equal(newView.requests.length, 1)
  newView.resolve(); await retry
})

test('failure releases cross-instance ownership; different documents do not block one another', async () => {
  const first = harness(); const {done: saving} = await first.submit()
  const other = harness(); other.ctx.lastLoadedPath = other.tab.path = 'other.md'
  const {done: otherSave} = await other.submit(); assert.equal(other.requests.length, 1)
  first.requests[0].reject(new Error('写入失败')); await saving
  const reopened = harness(); const {done: retry} = await reopened.submit(); assert.equal(reopened.requests.length, 1)
  reopened.resolve(); await retry; other.resolve(); await otherSave
})

test('releasing an old owner twice cannot release a newer owner', () => {
  const releaseOld = ownershipContext.acquire('ownership-check.md'); assert.ok(releaseOld)
  releaseOld()
  const releaseNew = ownershipContext.acquire('ownership-check.md'); assert.ok(releaseNew)
  releaseOld(); assert.equal(ownershipContext.acquire('ownership-check.md'), undefined)
  releaseNew()
})
