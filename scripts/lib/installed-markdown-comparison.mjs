import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {nativeUserInput} from './v118-native-user-input.mjs'

// Source mode may require a format decision before the normal save or
// conflict handling. Never confirm an unknown dialog or an unexpected edit.
export async function checkMarkdownComparison({send,evaluate,waitFor}, {next,file,disk,before=disk,after}) {
  const dialog='!!document.querySelector(".n-dialog")?.getClientRects().length'
  await waitFor(`${dialog} || (${next})`,'expected save state or Markdown comparison')
  if(!await evaluate(dialog))return
  const title=await evaluate('document.querySelector(".n-dialog .n-dialog__title")?.textContent.trim()')
  assert.equal(title,'这次保存可能改变原文格式')
  const samples=await evaluate('[...document.querySelectorAll(".n-dialog pre")].map(e=>e.textContent)')
  assert.deepEqual(samples,[before,after])
  assert.equal(await fs.readFile(file,'utf8'),disk)
  await nativeUserInput({send,evaluate}).clickText('.n-dialog button','按编辑器内容保存')
  await waitFor('!document.querySelector(".n-dialog")','format comparison closed')
}
