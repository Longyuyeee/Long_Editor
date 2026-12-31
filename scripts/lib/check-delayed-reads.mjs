import assert from 'node:assert/strict'
import { appendFile, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pauseTextReplies } from './check-delayed-writes.mjs'

const call = '客户回访.md', meeting = '完整会议记录.md'
const original = '# 客户回访\n\n周五上午回电话。\n'
const block = '记录 2026 年 12 月 每天回访一次。'.repeat(30) + '\n\n'
const large = '# 会议第一天\n\n' + block.repeat(510) + '\n\n## 第二天摘要\n\n' + block.repeat(18000)
export async function seedDelayedReads(root) {
  await writeFile(path.join(root, call), original)
  await writeFile(path.join(root, meeting), large)
}

export async function checkDelayedReads({page, root, file, tab, editor, markdown, screenshot}) {
  const disk = name => readFile(path.join(root, name), 'utf8')
  const key = k => page.keyboard.press(k)
  const messages = page.locator('.n-message')
  const menu = async label => {
    await page.getByTestId('library-document-menu').click()
    await page.locator('.document-menu-content').getByText(label, {exact:true}).click()
  }
  const encoding = async () => {
    await menu('编码与换行')
    await page.getByText('按编码重新读取', {exact:true}).hover()
    await page.getByText('UTF-8', {exact:true}).last().click()
  }
  const load = page.getByRole('button', {name:'继续加载', exact:true})
  const draft = '方案.md'
  let expected = await disk(draft)
  await file(draft).click()
  await editor().getByText('攻击力记录').waitFor()
  for (const [name, command, extra] of [
    [call, 'read_text_document', '，周五再校对。'],
    [meeting, 'read_text_document_range', '记得带样稿。'],
  ]) {
    await file(name).click()
    if (name === call) await editor().getByText('周五上午回电话。').waitFor()
    else await load.waitFor({timeout:28000})
    await pauseTextReplies(page, command, async ({ received, release }) => {
      if (name === call) await encoding()
      else await load.click()
      await received(1)
      await tab('方案').click()
      await editor().getByText('攻击力记录', {exact:false}).click()
      await key('End')
      await page.keyboard.insertText(extra)
      expected = expected.trimEnd() + extra + '\n'
      await release(1)
      await delay(550)
      assert.equal((await markdown()).trimEnd(), expected.trimEnd())
      await key('Control+s')
      await page.locator('.document-save-state').filter({hasText:'已保存'}).waitFor()
      assert.equal(await disk(draft), expected)
      assert.equal(await disk(call), original)
      assert.ok(await disk(meeting) === large)
    })
  }
  await tab('客户回访').click()
  await editor().getByText('周五上午回电话。').click()
  await key('End')
  await page.keyboard.insertText('先问是否方便。')
  await encoding()
  const warning = page.locator('.n-dialog').filter({hasText:'重新读取会覆盖未保存内容'})
  await warning.getByRole('button', {name:'取消'}).click()
  await warning.waitFor({state:'hidden'})
  assert.ok((await markdown()).includes('先问是否方便。'))
  assert.equal(await disk(call), original)
  await tab('完整会议记录').click()
  await load.waitFor()
  const body = page.locator('#vditor-lib .vditor-wysiwyg:visible > pre').first()
  const status = page.locator('.document-status')
  assert.match(await status.innerText(), /只读.*分段预览.*UTF-8/s)
  assert.doesNotMatch(await status.innerText(), /完整编辑|已保存/)
  assert.deepEqual(await body.evaluate(el => [el.isContentEditable, getComputedStyle(el).opacity]), [false,'1'])
  assert.ok(await page.getByTestId('library-explicit-save').first().isDisabled())
  await key('Control+s')
  await messages.filter({hasText:'大文件范围预览为只读模式'}).waitFor()
  await body.focus()
  await key('PageDown')
  await delay(450)
  const top = () => body.evaluate(el => el.scrollTop)
  const start = await top()
  assert.ok(start > 0)
  const progress = () => page.locator('.text-snapshot-badge').getAttribute('data-app-tooltip')
  assert.match(await progress(), /524288 \/ 24470261/)
  await load.click()
  await page.locator('#vditor-lib h2:visible').filter({hasText:/^第二天摘要$/}).waitFor()
  await delay(450)
  const saved = await markdown()
  assert.ok(saved.startsWith('# 会议第一天') && !saved.includes('�'))
  assert.ok(Math.abs(await top() - start) < 2)
  assert.match(await progress(), /1048575 \/ 24470261/)
  const addition = '\n\n会后补充：详见附件。\n'
  await appendFile(path.join(root, meeting), addition)
  await load.click()
  await messages.filter({hasText:'文件已在外部变化'}).waitFor()
  assert.equal(await messages.count(), 1)
  assert.ok(await markdown() === saved)
  await screenshot('range-updated')
  await menu('重新读取文件')
  await messages.filter({hasText:'已同步磁盘最新内容'}).waitFor()
  assert.match(await progress(), /524288 \/ 24470294/)
  assert.ok(!(await markdown()).includes('第二天摘要'))
  assert.ok(await disk(meeting) === large + addition)
  console.log('OK delayed encoding and range reads, cancel, readonly, scroll, external append and reload')
}
