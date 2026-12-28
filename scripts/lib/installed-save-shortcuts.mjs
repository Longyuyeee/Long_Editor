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

// reliable_write moves the original to a backup before renaming the new file.
// Only read once the active tab acknowledges the write. A missing file, stale
// bytes, a different active tab or a timeout must still fail this scenario.
async function saveAndVerify(main, read, changed) {
  const active = 'document.querySelector(".workspace-tab.active")?.getAttribute("aria-label")'
  const label = await main.evaluate(active)
  const suffix = '，有未保存的修改'
  assert.ok(label?.endsWith(suffix), 'Expected an unsaved active tab')
  await main.key('s', 'KeyS', 83, 2)
  await main.waitFor(active + ' === ' + JSON.stringify(label.slice(0, -suffix.length)), 'save receipt for ' + label)
  assert.equal(await read(), changed)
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
  await saveAndVerify(main, read, changed)
  await main.clickText('.library-file-tree .n-tree-node-content__text', '项目交接.md')
  await main.waitFor('document.querySelectorAll("#vditor-lib .vditor-wysiwyg h2").length === 225', 'return to long document')
  await main.clickText('.library-file-tree .n-tree-node-content__text', path.basename(file))
  await main.waitFor(`document.querySelector('${selector}')?.innerText === ${JSON.stringify(changed)}`, 'saved JSON')
  assert.equal(await read(), changed)
  await main.capture(path.join(output, 'saved-json.png'))
  await checkpoint('protected-json-save', { modifiedShortcuts: 2, palettePreserved: true, diskAndTabMatch: true })
}

// Keep the public release comparison out of the clean install and upgrade data.
// The old behavior is observed on disposable samples. Only the candidate must
// protect all three drafts. Never overwrite the evidence with a second attempt.
export async function compareSaveChords({ main, root, output, baseline }) {
  const cases = [
    ['清单.txt', '周四出发', '周五出发'],
    ['费用.json', '{"金额":480}', '{"金额":620}'],
    ['回执.csv', '姓名,交通\n小李,火车\n', '姓名,交通\n小李,飞机\n'],
  ]
  const results = []
  for (const [name, original, changed] of cases) {
    await fs.writeFile(path.join(root, name), original, { flag: 'wx' })
  }
  await main.waitFor('document.querySelector(".app-navigation")', 'navigation')
  if (!await main.evaluate('!!document.querySelector(".library-file-tree")')) {
    await main.click('.app-navigation [aria-label="资料库"]')
  }
  await main.click('[aria-label="刷新列表"]')
  for (const [name, original, changed] of cases) {
    const file = path.join(root, name)
    const csv = name.endsWith('.csv')
    const selector = csv ? '.data-cell:nth-last-child(1) input' : '.cm-content[contenteditable="true"]'
    const expr = 'document.querySelector(' + JSON.stringify(selector) + ')?.' + (csv ? 'value' : 'innerText')
    const read = () => fs.readFile(file, 'utf8')
    const expected = csv ? '飞机' : changed
    await main.clickText('.library-file-tree .n-tree-node-content__text', name)
    await main.waitFor(expr + ' === ' + JSON.stringify(csv ? '火车' : original), 'load ' + name)
    await main.fill(selector, expected)
    await main.waitFor(expr + ' === ' + JSON.stringify(expected), 'edit ' + name)
    assert.equal(await read(), original)
    await main.key('S', 'KeyS', 83, 10)
    await delay(1250)
    const observed = await read()
    assert.ok(observed === original || observed === changed, 'Unexpected original bytes for ' + name)
    assert.equal(await main.evaluate(expr), expected)
    await main.capture(path.join(output, 'ctrl-shift-s-' + name.split('.')[1] + '.png'))
    if (!baseline) {
      assert.equal(observed, original, 'Ctrl+Shift+S changed ' + name)
      await saveAndVerify(main, read, changed)
    }
    results.push({ name, shiftWrote: observed !== original, plainSaveVerified: !baseline })
  }
  return results
}
