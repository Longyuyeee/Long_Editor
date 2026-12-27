import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// The same native input client is used by the disposable NSIS/MSI runs.
// Form edits remain in the actual WebView. Never call an editor or save handler.
export async function assertProtectedDraft(page, read, original, expected, draft) {
  // CDP modifier bits: Ctrl=2, Shift=8, Alt=1.
  for (const [key, modifiers] of [['S', 10], ['s', 3]]) {
    await page.key(key, 'KeyS', 83, modifiers)
    await delay(500)
    assert.equal(await read(), original, 'Modified shortcut wrote the original')
    assert.equal(await draft(), expected, 'Modified shortcut lost the draft')
  }
}

export async function exerciseSaveShortcuts({ main, root, output, checkpoint }) {
  const file = path.join(root, '差旅报销.json')
  const original = '{"金额":480,"出发":"周四"}'
  const changed = '{"金额":480,"出发":"周五"}'
  const selector = '.cm-content[contenteditable="true"]'
  const text = () => main.evaluate(`document.querySelector('${selector}')?.innerText`)
  const read = () => fs.readFile(file, 'utf8')
  await fs.writeFile(file, original, { flag: 'wx' })
  await main.click('[aria-label="刷新列表"]')
  await main.clickText('.library-file-tree .n-tree-node-content__text', path.basename(file))
  await main.waitFor(`document.querySelector('${selector}')?.innerText === ${JSON.stringify(original)}`, 'original JSON')
  await main.fill(selector, changed)
  await assertProtectedDraft(main, read, original, changed, text)
  await main.key('p', 'KeyP', 80, 2)
  const field = '.command-palette-overlay input'
  await main.fill(field, '>保存')
  await main.key('s', 'KeyS', 83, 2)
  await delay(500)
  assert.equal(await main.evaluate(`document.activeElement.matches('${field}')`), true)
  assert.equal(await read(), original, 'Palette leaked a save')
  assert.equal(await text(), changed)
  await main.capture(path.join(output, 'protected-draft.png'))
  await main.key('Escape', 'Escape', 27)
  await main.waitFor('!document.querySelector(".command-palette-overlay")', 'closed command palette')
  await main.click(selector)
  await main.key('s', 'KeyS', 83, 2)
  for (let n = 0; n < 80 && await read() === original; n++) await delay(125)
  assert.equal(await read(), changed)
  await main.clickText('.library-file-tree .n-tree-node-content__text', '项目交接.md')
  await main.waitFor('document.querySelectorAll("#vditor-lib .vditor-wysiwyg h2").length === 225', 'return to long document')
  await main.clickText('.library-file-tree .n-tree-node-content__text', path.basename(file))
  await main.waitFor(`document.querySelector('${selector}')?.innerText === ${JSON.stringify(changed)}`, 'saved JSON')
  assert.equal(await read(), changed)
  await main.capture(path.join(output, 'saved-json.png'))
  await checkpoint('protected-json-save', { modifiedShortcuts: 2, palettePreserved: true, diskAndTabMatch: true })
}
