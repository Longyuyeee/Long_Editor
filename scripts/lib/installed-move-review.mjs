import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

const original = '# 价格\n'
const reference = '[原件](price.md)\n'
export async function prepareMoveReview(root) {
  await fs.writeFile(path.join(root, 'price.md'), original, { flag: 'wx' })
  await fs.writeFile(path.join(root, '引用.md'), reference, { flag: 'wx' })
}

// Native pointer/keyboard input only. Modify the referring note from outside
// the editor during the second review to exercise the time-of-use check.
export async function verifyMoveReview({ main, root, output }) {
  const source = path.join(root, 'price.md')
  const note = path.join(root, '引用.md')
  const target = path.join(root, 'archive', 'price.md')
  const tree = "document.querySelector('.library-file-tree')"
  await main.waitFor('!!document.querySelector(".app-navigation")', 'navigation')
  if (!await main.evaluate('!!' + tree)) await main.click('.app-navigation [aria-label="资料库"]')
  const row = "document.querySelector('[data-drop-path$=\"price.md\"]')"
  await main.waitFor('!!'+row, 'move fixture')
  await main.clickTarget(row, 'right')
  await main.clickText('.n-dropdown-option-body__label', '移动到…')
  const input = '.file-operation-dialog input[aria-label="目标文件夹"]'
  await main.fill(input, 'archive')
  const preview = async () => {
    await main.clickText('.file-operation-dialog button', '移动')
    await main.waitFor('document.querySelector(".move-impact")?.innerText.includes("引用.md")', 'affected note')
    const summary = await main.evaluate('document.querySelector(".move-impact").innerText')
    assert.ok(summary.includes('archive/price.md') && summary.includes('1 处'), summary)
  }
  const approve = () => main.clickText('.n-dialog button', '移动并更新')
  await preview()
  await main.capture(path.join(output, 'review-move.png'))
  await main.key('Escape', 'Escape', 27)
  await main.waitFor('!document.querySelector(".move-impact")', 'cancel review')
  assert.equal(await main.evaluate('document.querySelector(' + JSON.stringify(input) + ')?.value'), 'archive')
  await assert.rejects(fs.stat(path.dirname(target)), { code: 'ENOENT' })
  assert.equal(await fs.readFile(source, 'utf8'), original)
  assert.equal(await fs.readFile(note, 'utf8'), reference)
  await preview()
  const updated = reference + '外部补充\n'
  await fs.writeFile(note, updated)
  await approve()
  await main.waitFor('document.querySelector(".file-operation-dialog")?.innerText.includes("引用已变化")', 'stale review refused')
  assert.equal(await fs.readFile(source, 'utf8'), original)
  await assert.rejects(fs.stat(target), { code: 'ENOENT' })
  assert.equal(await fs.readFile(note, 'utf8'), updated)
  await main.capture(path.join(output, 'stale-reference.png'))
  await main.clickText('.file-operation-dialog button', '重试未执行的 1 项')
  await main.waitFor('document.querySelector(".move-impact")?.innerText.includes("引用.md")', 'fresh preview before retry')
  await approve()
  await main.waitFor('!document.querySelector(".file-operation-dialog")', 'move completed')
  assert.equal(await fs.readFile(target, 'utf8'), original)
  assert.equal(await fs.readFile(note, 'utf8'), updated.replace('price.md', 'archive/price.md'))
  await assert.rejects(fs.stat(source), { code: 'ENOENT' })
  return { cancelledWithoutWrites: true, staleRejected: true, recheckedOnRetry: true, externalEditIntact: true, linkUpdated: true }
}
