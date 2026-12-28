import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSearchOpenGuard } from '../src/services/searchOpen.ts'

const file = { path: 'C:/库/华东/方案.md', sourceRevision: '43:1798356216167235100' }
const stats = { is_file: true, source_revision: file.sourceRevision }
const current = () => true
test('same size and mtime are insufficient for a replaced file or a row missing its revision', async () => {
  const gate = createSearchOpenGuard(async () => ({ ...stats, source_revision: stats.source_revision + ':file2' }))
  assert.equal(await gate.check('C:/库', { path: file.path }, current), 'changed')
  assert.equal(await gate.check('C:/库', { ...file, sourceRevision: file.sourceRevision + ':file1' }, current), 'changed')
  assert.equal(await gate.check('C:/库', { ...file, sourceRevision: file.sourceRevision + ':file2' }, current), 'ready')
})
test('reject missing source, folder and old path reused by a different document, even with same size and millisecond', async () => {
  for (const value of [null, { ...stats, is_file: false }, { ...stats, source_revision: '43:1798356216167235200' }]) {
    const gate = createSearchOpenGuard(async () => {
      if (!value) throw new Error('missing')
      return value
    })
    assert.equal(await gate.check('C:/库', file, current), 'changed')
  }
})

test('pending main or reference opens are cancelled by a newer click, query change, move or library switch', async () => {
  let complete
  const gate = createSearchOpenGuard(() => new Promise(done => { complete = done }))
  const first = gate.check('C:/库', file, current), finishFirst = complete
  const second = gate.check('C:/库', file, current)
  complete(stats)
  assert.equal(await second, 'ready')
  finishFirst(stats)
  assert.equal(await first, 'cancelled')
  let same = true
  const old = gate.check('C:/库', file, () => same)
  same = false
  complete(stats)
  assert.equal(await old, 'cancelled')
  const moved = gate.check('C:/库', file, current)
  gate.cancel()
  complete(stats)
  assert.equal(await moved, 'cancelled')
})
