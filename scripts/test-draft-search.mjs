import assert from 'node:assert/strict'
import test from 'node:test'
import { matchDrafts } from '../src/utils/searchDrafts.ts'
const drafts = [
  { path:'A/记录.md', title:'记录.md', content:'场地准备\r\nNorth hall 音响\n未核对' },
  { path:'B/记录.md', title:'记录.md', content:'场地准备\nNorth hall 音响\n已核对' },
]
test('uncommitted Markdown matches phrases, negatives, filename and content together', () => {
  const results = matchDrafts('记录 "north hall" 音响 -未核对', drafts)
  assert.equal(results.length, 1)
  assert.equal(results[0].path, 'B/记录.md')
  assert.equal(results[0].draft, true)
  assert.equal(results[0].locationLabel, '第 2 行')
  assert.equal(matchDrafts('记录',drafts)[0].matchKind,'title')
  assert.equal(matchDrafts('音响', drafts).length, 2)
})
test('partial or invalid queries do not surface a draft', () => {
  for (const q of ['', '   ', '"待', '-核对', '无内容', 'a'.repeat(501)]) assert.deepEqual(matchDrafts(q,drafts), [])
})


test('plain text stays searchable as it changes from a draft to a saved buffer', () => {
  const text = { path:'A/计划.txt', title:'计划.txt', content:'临时排练', objectType:'plain-text' }
  const [draft] = matchDrafts('排练', [text])
  const [saved] = matchDrafts('排练', [{ ...text, saved:true }])
  assert.equal(draft.objectType, 'plain-text')
  assert.equal(draft.draft, true)
  assert.deepEqual(saved, { ...draft, draft:false })
  assert.equal(matchDrafts('排练 -临时', [text]).length, 0)
})
