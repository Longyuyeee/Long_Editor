import assert from 'node:assert/strict'
import { test } from 'node:test'
import { docxSearchTarget } from '../src/services/docxSearchTarget.ts'

const paragraphs = [1, 2, 3].map(n => ({ blockId: 'docx-block-' + n, id: 'target-' + n, kind: 'paragraph' }))
test('searching paragraph three selects its editable object even when order changes', () => {
  assert.equal(docxSearchTarget(paragraphs, 'docx-block-3'), 'target-3')
  assert.equal(docxSearchTarget([paragraphs[1], paragraphs[2], paragraphs[0]], 'docx-block-3'), 'target-3')
})
test('missing, ambiguous and partial targets never fall back to the first editable paragraph', () => {
  assert.equal(docxSearchTarget(paragraphs, 'docx-block-99'), '')
  assert.equal(docxSearchTarget([], 'docx-block-1'), '')
  const third = paragraphs[2]
  for (const targets of [[...paragraphs, { ...third, id: 'second' }], [{ ...third, kind: 'table-cell' }], [{ ...third, carrier: 'hyperlink-label' }]]) {
    assert.equal(docxSearchTarget(targets, third.blockId), '')
  }
})
