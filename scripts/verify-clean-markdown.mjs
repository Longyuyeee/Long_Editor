import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { assertProtectedDraft } from './lib/installed-save-shortcuts.mjs'
import { connect } from './lib/installed-continuity.mjs'

assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted')
assert.equal(process.env.SCENARIO, 'clean')
const stage = process.argv[2]
assert.ok(['edit','reopen'].includes(stage))
const errors = []
const page = await connect('http://127.0.0.1:9343', true, errors, 'http://tauri.localhost')
const file = path.join(process.env.RUNNER_TEMP, 'Continuity-Library', '出差安排.markdown')
const read = () => fs.readFile(file, 'utf8')
const title = '出差安排'
const suffix = '，已改签'
const heading = '#vditor .vditor-wysiwyg h1'
const headingText = 'document.querySelector("' + heading + '")?.textContent'
const saved = '# ' + title + suffix + '\n\n周五出发，请核实车次。\n'
try {
  await page.waitFor(headingText + ' === "' + title + (stage === 'edit' ? '' : suffix) + '"', 'external heading')
  assert.equal(await page.evaluate('document.querySelector(".temp-header .file-name").textContent'), path.basename(file))
  const shownPath = await page.waitFor('document.querySelector(".temp-header .file-name").dataset.appTooltip', 'shown file path')
  assert.equal(await fs.realpath(shownPath), await fs.realpath(file))
  if (stage === 'edit') {
    await page.click(heading)
    await page.key('End','End',35)
    await page.send('Input.insertText', { text:suffix })
    await page.waitFor(headingText + ' === "' + title + suffix + '" && !!document.querySelector(".temp-info .dirty-dot")', 'modified note')
    assert.equal(await read(), saved.replace(suffix, ''))
    await assertProtectedDraft(page, read, saved.replace(suffix, ''), title + suffix, () => page.evaluate(headingText))
    await page.capture('continuity-proof/protected-markdown.png')
    await page.clickText('.temp-header button', '保存')
    await page.waitFor('!document.querySelector(".temp-info .dirty-dot")', 'save acknowledgement')
  }
  assert.equal(await read(), saved)
  assert.deepEqual(errors, [])
  await page.capture('continuity-proof/' + stage + '.png')
} catch (error) {
  await page.capture('continuity-proof/failure.png').catch(() => {})
  throw error
} finally { page.disconnect() }
