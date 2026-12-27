import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installSaveShortcutGuard, isPlainSave, takeSaveShortcut } from '../src/services/saveShortcut.ts'

const mac = /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform)
function key(overrides = {}) {
  return Object.assign(new Event('keydown', { cancelable: true }), {
    ctrlKey: !mac, metaKey: mac, key: 's', shiftKey: false, altKey: false, ...overrides
  })
}

test('save is a single platform binding, independent of letter case', () => {
  for (const mac of [true, false]) {
    for (const label of ['s', 'S']) {
      assert.ok(isPlainSave(key({ key: label, ctrlKey: !mac, metaKey: mac }), mac))
      assert.equal(isPlainSave(key({ key: label, ctrlKey: mac, metaKey: !mac }), mac), false)
    }
  }
})

test('capture before embedded editors, suppress invalid chords and detach without leaking', () => {
  const host = new EventTarget()
  let overlay = null
  host.document = {body: {inert: false}, querySelector: () => overlay}
  const remove = installSaveShortcutGuard(host)
  const received = []
  host.addEventListener('keydown', event => received.push(event))
  for (const change of [{shiftKey: true}, {shiftKey: true, key: 'S'}, {altKey: true},
    {getModifierState: name => name === 'AltGraph'}, {ctrlKey: true, metaKey: true},
    {isComposing: true}, {keyCode: 229}, {repeat: true}, {ctrlKey: mac, metaKey: !mac}]) {
    const event = key(change)
    host.dispatchEvent(event)
    assert.ok(event.defaultPrevented)
  }
  const consumed = key()
  consumed.preventDefault()
  host.dispatchEvent(consumed)
  overlay = {}
  host.dispatchEvent(key())
  overlay = null
  host.document.body.inert = true
  host.dispatchEvent(key())
  assert.deepEqual(received, [])
  host.document.body.inert = false
  for (const change of [{}, {key:'p'}, {ctrlKey:false, metaKey:false}]) {
    const event = key(change)
    assert.ok(host.dispatchEvent(event))
    assert.equal(received.at(-1), event)
  }
  remove()
  assert.ok(host.dispatchEvent(key({shiftKey:true})))
  assert.equal(received.length, 4)
})

test('a completed shortcut cannot be claimed twice', () => {
  const event = key()
  assert.equal(takeSaveShortcut(event), true)
  assert.equal(takeSaveShortcut(event), false)
  assert.equal(takeSaveShortcut(key({shiftKey:true})), false)
})
