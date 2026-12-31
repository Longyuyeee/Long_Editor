import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const a = '回款安排.md', b = '供应商对账.md'
const original = '# 回款安排\r\n\r\n周四到账。\r\n'
const other = '# 供应商对账\r\n\r\n上次结算日期待核对。\r\n'
export async function seedDelayedWrites(root) {
  await writeFile(path.join(root, a), original)
  await writeFile(path.join(root, b), other)
}

// Pause delivery of real native responses. No request, status, body or
// on-disk result is substituted, including when a read or write fails.
export async function pauseTextReplies(page, command, run) {
  const session = await page.context().newCDPSession(page)
  const replies = []
  session.on('Fetch.requestPaused', event => {
    if (event.request.method === 'POST') replies.push(event)
    else void session.send('Fetch.continueRequest', { requestId: event.requestId })
  })
  await session.send('Fetch.enable', { patterns: [{ urlPattern: '*://ipc.localhost/' + command, requestStage: 'Response' }] })
  const received = async count => {
    for (let i = 0; i < 100 && replies.length < count; i++) await delay(50)
    assert.equal(replies.length, count)
    assert.equal(replies[count - 1].responseStatusCode, 200)
  }
  const release = count => session.send('Fetch.continueRequest', { requestId: replies[count - 1].requestId })
  try { await run({ replies, received, release }) }
  finally { await session.send('Fetch.disable'); await session.detach() }
}

export async function checkDelayedWrites({ page, root, file, tab, editor, screenshot, markdown }) {
  const disk = name => readFile(path.join(root, name), 'utf8')
  const first = '财务说下午三点。', second = '刚接到电话，改为四点。', third = '下周补发票。'
  const expected = extra => original.replace('到账。', '到账。' + extra)
  const key = k => page.keyboard.press(k), type = s => page.keyboard.insertText(s)
  const state = page.locator('.document-save-state'), notices = page.locator('.n-message')
  await file(b).click()
  await editor().getByText('上次结算日期待核对。').waitFor()
  await file(a).click()
  await editor().getByText('周四到账。').click()
  await key('End')
  // Vditor may replace the paragraph on each keystroke. Check immediately
  // after each edit so a repeated fade cannot finish before the assertion.
  let line = '周四到账。'
  for (const ch of first) {
    await type(ch)
    line += ch
    const visual = await editor().getByText(line, {exact:true}).evaluate(el => {
      const style = getComputedStyle(el)
      return [el.isContentEditable, style.opacity, style.transform]
    })
    assert.deepEqual(visual, [true, '1', 'none'], line)
    assert.match(await state.innerText(), /未保存/)
    assert.match(await tab('回款安排').getAttribute('aria-label'), /未保存/)
    await delay(80)
  }
  assert.equal(await disk(a), original)
  await screenshot('typing-receipt')
  await pauseTextReplies(page, 'write_text_document', async ({ replies, received, release }) => {
    await key('Control+s')
    await received(1)
    assert.equal(await disk(a), expected(first))
    assert.match(await state.innerText(), /保存中/)
    await type(second)
    await key('Control+s')
    await notices.filter({hasText:'这篇文档正在保存'}).waitFor()
    assert.equal(replies.length, 1)
    await release(1)
    await notices.filter({hasText:'新增编辑尚未保存'}).waitFor()
    assert.doesNotMatch((await notices.allInnerTexts()).join(' '), /正在保存/)
    assert.ok((await markdown()).includes(first + second))
    await key('Control+s')
    await received(2)
    assert.equal(await disk(a), expected(first + second))
    await type(third)
    await tab('供应商对账').click()
    await editor().getByText('上次结算日期待核对。').click()
    await key('End')
    await type('上月十五号。')
    await tab('回款安排').click()
    await page.locator('.editor-loading').waitFor()
    assert.equal(await markdown(), null)
    await screenshot('pending-return')
    await release(2)
    await editor().getByText(first + second + third, {exact:false}).waitFor()
    assert.equal((await markdown()).trimEnd(), expected(first + second + third).replaceAll('\r', '').trimEnd())
    assert.match(await state.innerText(), /未保存/)
    assert.equal(await disk(b), other)
    await screenshot('returned-draft')
    await key('Control+s')
    await received(3)
    await release(3)
    await state.filter({hasText:'已保存'}).waitFor()
    await tab('供应商对账').click()
    await editor().getByText('待核对。上月十五号。').waitFor()
    await key('Control+s')
    await received(4)
    await release(4)
    await state.filter({hasText:'已保存'}).waitFor()
    assert.equal(replies.length, 4)
    assert.equal(await disk(a), expected(first + second + third))
    assert.equal(await disk(b), other.replace('待核对。', '待核对。上月十五号。'))
    await notices.filter({hasText:a}).waitFor({state:'hidden', timeout:1200})
    assert.deepEqual(await notices.allInnerTexts(), [b + ' · 已安全保存'])
    await screenshot('both-saved')
  })
  console.log('OK four real writes, repeated shortcut, both drafts retained across A → B → A')
}
