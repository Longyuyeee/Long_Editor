import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { markdownPerformanceFixture } from './markdown-performance-fixture.mjs'

const name = '使用手册.md'
export async function seedHighlightedNote(root) {
  await writeFile(path.join(root, name), markdownPerformanceFixture())
}

export async function checkDelayedHighlight({page, root, file, editor, screenshot}) {
  // Keep the real bundled script and body. Only delay its first load.
  const requests = []
  const script = '**/highlight.js/highlight.min.js*'
  const hold = route => { requests.push(route) }
  const position = () => editor().evaluate(el => ({
    top: el.scrollTop, height: el.scrollHeight,
    y: el.querySelectorAll('h2')[24].getBoundingClientRect().top - el.getBoundingClientRect().top,
  }))
  let before
  await page.route(script, hold)
  try {
    await file(name).click()
    await editor().locator('h2').nth(224).waitFor()
    await delay(600)
    await editor().hover()
    await page.mouse.wheel(0, (await position()).y - 50)
    await delay(720)
    before = await position()
    assert.ok(requests.length && before.top > 0 && Math.abs(before.y - 50) < 2)
    assert.equal(await editor().locator('pre > code.hljs').count(), 0)
    await screenshot('plain')
  } finally {
    await Promise.all(requests.map(route => route.continue()))
    await page.unroute(script, hold)
  }
  await page.waitForFunction(() => document.querySelectorAll('#vditor-lib .vditor-wysiwyg pre > code.hljs').length === 71)
  await delay(620)
  await screenshot('colored')
  assert.deepEqual(await position(), before)
  assert.equal(await readFile(path.join(root, name), 'utf8'), markdownPerformanceFixture())
  console.log('OK section 24, document height and scroll position unchanged across 71 highlighted blocks')
}
