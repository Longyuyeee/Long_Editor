import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

// Recreate the exact slow sample without committing a 64 MiB document.
export const trailingPdfSha = '41865c3f2ba86c5aeda86466f85d10cd7b87f04640a3e9e5ce8182eb701d8837'

export function trailingCommentsPdf() {
  const content = 'BT /F1 26 Tf 46 694 Td (Budget USD 480) Tj ET\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream',
  ]
  let body = '%PDF-1.4\n'
  let xref = 'xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((object, index) => {
    xref += String(body.length).padStart(10, '0') + ' 00000 n \n'
    body += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
  })
  const id = 'de8bc85352af63b408183e70398ef127'
  const padding = Buffer.alloc(64 * 1024 * 1024, '%' + 'x'.repeat(1022) + '\n')
  const tail = xref + 'trailer\n<< /Size 6 /Root 1 0 R /ID [<' + id + '> <' + id + '>] >>\nstartxref\n' +
    (body.length + padding.length) + '\n%%EOF\n'
  const bytes = Buffer.concat([Buffer.from(body), padding, Buffer.from(tail)])
  assert.equal(createHash('sha256').update(bytes).digest('hex'), trailingPdfSha)
  return bytes
}
