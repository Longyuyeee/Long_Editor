import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = fs.readFileSync('src/main.ts', 'utf8')
const bootstrap = source.slice(source.indexOf('const bootstrap ='), source.indexOf('void bootstrap().catch'))
const runtime = fs.readFileSync('src/services/tauriRuntime.ts', 'utf8')
const timeout = ts.transpile(runtime.slice(runtime.indexOf('export class OperationTimeoutError'), runtime.indexOf('export const isTauriRuntime')),
  { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 })

// Drive the production deadline with a controlled clock, retaining the original
// router promise so the late-success and late-failure paths are both exercised.
async function start() {
  const events = [], ready = Promise.withResolvers()
  let expire
  const route = { name: 'LibraryMode', query: {} }
  const context = vm.createContext({
    exports: {}, document: { querySelector: () => null },
    window: { setTimeout(fn, ms) { events.push(ms); expire = fn }, clearTimeout() {} },
    app: { use() {}, mount() { events.push('mount') } },
    store: { activeTabId: '草稿.md', loadConfig() { events.push('config') } },
    router: { currentRoute: { value: route }, isReady() { events.push('ready'); return ready.promise }, replace: path => events.push(path) },
    managedFileLocation: path => path,
    reportRuntimeError(error) { events.push(error.message); return () => events.push('dismiss') },
    console: { error() {} },
  })
  vm.runInContext(timeout, context)
  Object.assign(context, context.exports)
  const done = vm.runInContext(bootstrap + '\nbootstrap()', context)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(events, ['mount', 'config', 'ready', 8000])
  return { ready, done, route, events, expire }
}
test('normal startup restores the last file exactly once without a warning', async () => {
  const s = await start()
  s.ready.resolve(); await s.done
  assert.deepEqual(s.events.slice(4), ['草稿.md'])
})
for (const outcome of ['success', 'navigated', 'failure']) test('slow startup: ' + outcome, async () => {
  const s = await start()
  s.expire()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(s.events.length, 5)
  assert.match(s.events[4], /启动仍在进行/)
  if (outcome === 'navigated') s.route.query.path = '已打开.md'
  if (outcome === 'failure') s.ready.reject(new Error('navigation failed'))
  else s.ready.resolve()
  await s.done
  assert.deepEqual(s.events.slice(5), ['dismiss', ...(
    outcome === 'success' ? ['草稿.md'] : outcome === 'failure' ? ['navigation failed'] : []
  )])
})
