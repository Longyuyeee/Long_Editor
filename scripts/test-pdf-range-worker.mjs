import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { boundPdfLookahead } from './lib/pdf-worker.mjs'
import { trailingCommentsPdf } from './lib/pdf-range-fixture.mjs'

const source = readFileSync(new URL(import.meta.resolve('pdfjs-dist/build/pdf.worker.mjs')), 'utf8')
const worker = boundPdfLookahead(source)

test('worker packaging rejects an unknown version or changed parser', () => {
  for (const changed of [
    source.replace('6.2.108', '6.2.109'),
    source.replace('this.buf2.cmd === "ID"', 'false'),
    worker,
  ]) assert.throws(() => boundPdfLookahead(changed), /PDF.js worker changed/)
  assert.match(worker, /Copyright 2024 Mozilla Foundation/)
})

test('extract page text without reading the gap after its final object', async () => {
  GlobalWorkerOptions.workerSrc = 'data:text/javascript;base64,' + Buffer.from(worker).toString('base64')
  const bytes = trailingCommentsPdf()
  const chunk = 256 * 1024
  const requests = []
  class ExactRange extends PDFDataRangeTransport {
    requestDataRange(begin, end) {
      requests.push([begin, end])
      assert.ok(begin >= bytes.length - chunk * 2, 'unexpected read inside the comment gap')
      this.onDataRange(begin, new Uint8Array(bytes.subarray(begin, end)))
    }
  }
  const task = getDocument({
    range: new ExactRange(bytes.length, new Uint8Array(bytes.subarray(0, chunk)), true),
    rangeChunkSize: chunk, disableStream: true, disableAutoFetch: true, useWasm: false, verbosity: 0,
  })
  try {
    const document = await task.promise
    const page = await document.getPage(1)
    const { items } = await page.getTextContent()
    assert.deepEqual(items.map(i => i.str), ['Budget USD 480'])
    assert.deepEqual(requests, [[255 * chunk, bytes.length]])
  } finally {
    await task.destroy()
  }
})
