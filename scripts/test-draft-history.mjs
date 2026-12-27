import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDraftHistory } from '../src/services/draftHistory.ts'

test('idle cycles do not read or submit acknowledged text, including empty drafts', async () => {
  const history = createDraftHistory(), tab = {}, other = {}, writes = []
  const capture = (owner, text) => history.capture(owner, 'note', text, () => text, async s => writes.push(s), () => true)
  await capture(tab, 'A')
  for (let i = 0; i < 3; i++) {
    assert.equal(await history.capture(tab, 'note', 'A', assert.fail, assert.fail, () => true), false)
  }
  await capture(other, 'A')
  await capture(tab, '')
  await capture(tab, 'A')
  history.reset(tab)
  await capture(tab, 'A')
  assert.deepEqual(writes, ['A','A','','A','A'])
})

test('pending, rejected and stale acknowledgements never confirm new input', async () => {
  const history = createDraftHistory(), tab = {}
  let finish
  const capture = (revision, write, current = () => true) =>
    history.capture(tab, 'note', revision, () => revision, write, current)
  const old = capture('A', () => new Promise(r => { finish = r }), () => false)
  assert.equal(await capture('B', assert.fail), false)
  finish()
  assert.equal(await old, false)
  await assert.rejects(capture('B', async () => { throw Error('disk full') }), /disk full/)
  assert.equal(await capture('B', async () => {}), true)
  assert.equal(await capture('B', assert.fail), false)
})

test('a save or discard invalidates a pending snapshot even when the user types the same text again', async () => {
  const history = createDraftHistory(), tab = {}
  let finish
  const capture = write => history.capture(tab, 'note', 'repeat', () => 'repeat', write, () => true)
  const pending = capture(() => new Promise(resolve => { finish = resolve }))
  history.reset(tab)
  finish()
  assert.equal(await pending, false)
  assert.equal(await capture(async () => {}), true)
})
