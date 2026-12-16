import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'
import { test } from 'node:test'

// Each module instance represents a fresh window. Only retained picks use storage.
const bundle = buildSync({
  entryPoints: ['src/services/filePicks.ts'], platform: 'node', format: 'cjs',
  bundle: true, write: false, external: ['vue'],
}).outputFiles[0].text
function windowWith(storage) {
  const module = { exports: {} }
  new Function('module', 'exports', 'require', 'localStorage', bundle)(
    module, module.exports, createRequire(import.meta.url), storage,
  )
  return module.exports
}
function memory() {
  const saved = new Map()
  return { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }
}
const root = 'D:/Library', folder = root + '/任务', first = folder + '/目录.md', second = root + '/任务二/目录.md'

test('collection is scoped to the library and temporary picks are never persisted', () => {
  const storage = memory(), api = windowWith(storage)
  assert.equal(api.collectFiles(root, [first, first, second]), 2)
  assert.equal(api.collectFiles(root, ['d:/library/任务/目录.md']), 0)
  assert.deepEqual(api.filePicks('D:/Other').temporary, [])
  assert.throws(() => api.collectFiles(root, ['D:/Library2/目录.md']))
  api.toggleFolder(root, folder)
  assert.deepEqual(windowWith(storage).filePicks(root), { temporary: [], folders: [folder], lists: [] })
  api.saveFileList(root, ' 资料 ')
  api.collectFiles(root, [second])
  assert.throws(() => api.saveFileList(root, '资料'))
  assert.deepEqual(api.filePicks(root).temporary, [second])
  api.removePick(root, '')
  assert.deepEqual(windowWith(storage).filePicks(root).lists, [{name: '资料', paths: [first, second]}])
  api.removePick(root, '资料', first)
  assert.deepEqual(api.filePicks(root).lists[0].paths, [second])
  api.removePick(root, '资料')
  assert.deepEqual(windowWith(storage).filePicks(root).lists, [])
})

test('moves follow complete directory boundaries for favorites and both kinds of picks', () => {
  const storage = memory(), api = windowWith(storage)
  api.toggleFolder(root, folder)
  api.collectFiles(root, [first, second])
  api.saveFileList(root, '阅读')
  api.collectFiles(root, [first])
  const moved = root + '/归档/任务', renamed = root + '/归档/新名称.md'
  api.moveFilePicks(root, folder, moved)
  api.moveFilePicks(root, moved + '/目录.md', renamed)
  api.moveFilePicks(root, folder, moved)
  assert.deepEqual(api.filePicks(root).temporary, [renamed])
  assert.deepEqual(windowWith(storage).filePicks(root), {
    temporary: [], folders: [moved], lists: [{name: '阅读', paths: [renamed, second]}],
  })
})

test('failed persistence keeps the selection and does not overwrite unreadable records', () => {
  const storage = memory(), api = windowWith(storage)
  api.collectFiles(root, [first])
  storage.setItem = () => { throw Error('quota') }
  assert.throws(() => api.saveFileList(root, '保留'), /无法保存/)
  assert.deepEqual(api.filePicks(root).temporary, [first])
  const broken = windowWith({getItem: () => 'invalid', setItem: () => assert.fail()})
  assert.throws(() => broken.toggleFolder(root, folder), /原记录已保留/)
})
