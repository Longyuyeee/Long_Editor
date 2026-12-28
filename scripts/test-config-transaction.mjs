import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { test } from 'node:test'
const source = fs.readFileSync('src/store/app.ts', 'utf8')
const start = source.indexOf('    async updateConfig(patch:')
const end = source.indexOf('    async saveNoteTemplate(', start)
assert.ok(start >= 0 && end > start)
const load = source.indexOf('    async loadConfig() {')
assert.ok(load >= 0 && load < start)
const method = source.slice(load, end)
const displayExports = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/config/displayPreferences.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, { exports: displayExports })
const { normalizeDisplayPreferences } = displayExports
const tick = () => new Promise(resolve => setImmediate(resolve))
function setup() {
  const pending = [], autostart = []
  const ctx = vm.createContext({
    normalizeDisplayPreferences,
    isTauriRuntime: () => true,
    enable: async () => autostart.push(true), disable: async () => autostart.push(false),
    invoke: (command, args) => new Promise((resolve, reject) => pending.push({ command, args, resolve, reject })),
  })
  vm.runInContext(ts.transpile('let configLoadPromise, configWritePromise = Promise.resolve(); globalThis.actions = ({' + method + '});', { target: ts.ScriptTarget.ES2022 }), ctx)
  const store = { configReady: true, activeLibraryPath: 'A', tabs: [{ path: 'A/note.md', isDirty: true, content: '未保存正文' }], activeTabId: 'A/note.md', relationObjectFocus: { path: 'A/note.md' }, libraries: [{ path: 'A' }, { path: 'B' }], savedSearches: [], theme: 'white', displayPreferences: normalizeDisplayPreferences(undefined), isAutostart: false, cleared: 0,
    get $state() { return this }, $patch(patch) { Object.assign(this, patch) }, clearTabsState() { this.cleared++ }, saveTabsState() {}, restoreTabsState() {},
  }
  return { ctx, store, pending, autostart, update: patch => ctx.actions.updateConfig.call(store, patch), load: () => ctx.actions.loadConfig.call(store) }
}
test('failed library persistence preserves tabs, drafts, active path and persisted tab state', async () => {
  const x = setup(), originalTabs = x.store.tabs
  const writing = x.update({ activeLibraryPath: 'B' })
  await tick(); assert.equal(x.store.activeLibraryPath, 'A'); assert.equal(x.store.tabs, originalTabs)
  x.pending[0].reject(Error('disk full'))
  await assert.rejects(writing, /disk full/)
  assert.equal(x.store.activeLibraryPath, 'A'); assert.equal(x.store.tabs[0].content, '未保存正文'); assert.equal(x.store.cleared, 0)
  const retry = x.update({ activeLibraryPath: 'B' }); await tick(); x.pending[1].resolve(); await retry
  assert.equal(x.store.activeLibraryPath, 'B'); assert.equal(x.store.tabs.length, 0); assert.equal(x.store.cleared, 0)
})
test('config snapshots are immutable and writes are ordered, failures do not poison queue', async () => {
  const x = setup(), patch = { theme: 'dark' }
  const first = x.update(patch); patch.theme = 'mutated'
  const second = x.update({ theme: 'white', codeTheme: 'new-theme' })
  await tick(); assert.equal(x.pending.length, 1); assert.equal(x.pending[0].args.config.theme, 'dark')
  x.pending[0].reject(Error('failed')); await assert.rejects(first)
  await tick(); assert.equal(x.pending.length, 2); assert.equal(x.store.theme, 'white')
  x.pending[1].resolve(); await second; assert.equal(x.store.codeTheme, 'new-theme')
})
test('autostart side effect is restored when persistence fails', async () => {
  const x = setup(), writing = x.update({ isAutostart: true })
  await tick(); assert.deepEqual(x.autostart, [true])
  x.pending[0].reject(Error('disk')); await assert.rejects(writing)
  assert.deepEqual(x.autostart, [true, false]); assert.equal(x.store.isAutostart, false)
})

test('a later partial write serializes the latest committed configuration', async () => {
  const x = setup()
  const first = x.update({ theme: 'dark' })
  const second = x.update({ codeTheme: 'new-theme' })
  await tick(); x.pending[0].resolve(); await first; await tick()
  assert.equal(x.pending[1].args.config.theme, 'dark')
  assert.equal(x.pending[1].args.config.codeTheme, 'new-theme')
  x.pending[1].resolve(); await second
  assert.equal(x.store.theme, 'dark')
})

test('display changes retain an immutable snapshot, preserve preferences on failure and survive a later partial write', async () => {
  const x = setup(), original = x.store.displayPreferences
  const choice = { documentStyle: 'paper', documentFont: 'serif', documentFontSize: 22, fileDensity: 'compact' }
  const patch = { displayPreferences: { ...choice } }
  const first = x.update(patch)
  patch.displayPreferences.documentFontSize = 28
  await tick()
  assert.equal(x.pending[0].args.config.displayPreferences.documentFontSize, 22)
  assert.equal(x.store.displayPreferences, original)
  x.pending[0].reject(Error('disk full'))
  await assert.rejects(first, /disk full/)
  assert.equal(x.store.displayPreferences, original)
  const retry = x.update({ displayPreferences: choice })
  const later = x.update({ theme: 'dark' })
  await tick(); x.pending[1].resolve(); await retry; await tick()
  assert.equal(x.pending[2].args.config.displayPreferences.documentFontSize, 22)
  assert.equal(x.pending[2].args.config.displayPreferences.documentFont, 'serif')
  assert.equal(x.pending[2].args.config.displayPreferences.fileDensity, 'compact')
  x.pending[2].resolve(); await later
  assert.equal(x.store.displayPreferences.documentFontSize, 22)
  assert.equal(x.store.theme, 'dark')
})


function startup(failures) {
  const x = setup()
  let reads = 0, restores = 0
  Object.assign(x.store, { configReady: false, activeLibraryPath: '', restoreTabsState() { restores++ } })
  Object.assign(x.ctx, {
    normalizeThemeName: () => 'white', normalizeFileDisplayStyles: () => ({}),
    isEnabled: async () => false, withTimeout: value => value,
    invokeWithTimeout: async command => {
      if (command === 'get_ai_credential_status') return false
      assert.equal(command, 'get_config')
      if (++reads <= failures) throw Error('get_config timed out')
      return { libraries: [{ path: 'A' }], activeLibraryPath: 'A' }
    },
  })
  return { ...x, reads: () => reads, restores: () => restores }
}
test('concurrent startup callers share one retry and do not replace an open draft', async () => {
  const x = startup(1)
  await Promise.all([x.load(), x.load(), x.load()])
  assert.equal(x.reads(), 2)
  assert.equal(x.store.configReady, true)
  assert.equal(x.store.configReadFailed, false)
  assert.equal(x.store.activeLibraryPath, 'A')
  assert.equal(x.restores(), 0)
  assert.equal(x.store.tabs[0].content, '未保存正文')
})
test('a failed config read prevents blank writes and a manual retry restores the session once', async () => {
  const x = startup(2)
  x.store.tabs = []
  await x.load()
  assert.equal(x.store.configReady, false)
  assert.equal(x.store.configReadFailed, true)
  assert.equal(x.store.configLoading, false)
  await assert.rejects(x.update({ libraries: [], isAutostart: true }), /重新读取/)
  assert.equal(x.pending.length, 0)
  assert.deepEqual(x.autostart, [])
  await x.load()
  assert.equal(x.reads(), 3)
  assert.equal(x.store.configReady, true)
  assert.equal(x.store.configReadFailed, false)
  assert.equal(x.restores(), 1)
})
