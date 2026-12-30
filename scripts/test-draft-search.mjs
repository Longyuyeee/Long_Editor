import assert from 'node:assert/strict'
import test from 'node:test'
import { matchDrafts, overlayDraftHits } from '../src/utils/searchDrafts.ts'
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

test('modified sort replaces a disk hit in place without duplicating or promoting a dirty tab', () => {
  const dirty={path:'C:/笔记/旧.md',title:'旧.md',content:'预算未定'}
  const saved={path:'C:/笔记/新.md',title:'新.md',content:'外部更新预算'}
  const [first,old]=matchDrafts('预算',[saved,{...dirty,path:'\\\\?\\C:\\笔记\\旧.md'}])
  const live=matchDrafts('预算',[dirty])
  const hits=[first,old,{...old,context:'过期记录'}]
  const merged=overlayDraftHits(hits,[dirty],live,'modified',[])
  assert.deepEqual(merged,[first,live[0]])
  assert.equal(merged[1],live[0])
  assert.deepEqual(overlayDraftHits(hits,[dirty],[],'modified',[]),[first])
  assert.deepEqual(overlayDraftHits(hits,[dirty],live,'relevance',[]),[live[0],first])
  assert.equal(hits.length,3)
})

test('draft-only matches use disk nanoseconds, respect native ties and move into place on page load', () => {
  const [a,b,c]=matchDrafts('预算',['A','B','C'].map(title=>({title,path:title,content:'预算'})))
  const dirty=[{path:'C',title:'C',content:'预算计划',modifiedNanos:99000000},{path:'D',title:'D',content:'预算'},{path:'E',title:'E',content:'预算',modifiedNanos:15000000}]
  const live=matchDrafts('预算',dirty)
  const files=[{path:'B',modifiedAtMs:20},{path:'A',modifiedAtMs:20}]
  assert.deepEqual(overlayDraftHits([b,a],dirty,live,'modified',files),[live[0],b,a,live[2],live[1]])
  const later=[...files,{path:'C',modifiedAtMs:10}]
  assert.deepEqual(overlayDraftHits([b,a,c],dirty,live,'modified',later),[b,a,live[2],live[0],live[1]])
})
