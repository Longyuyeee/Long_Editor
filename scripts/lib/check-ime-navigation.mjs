// WebView2 composition events, independent of the OS candidate UI.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export async function checkImeNavigation({page, file, editor, tab, markdown, root, screenshot}) {
  const session = await page.context().newCDPSession(page)
  const compose = text => session.send('Input.imeSetComposition',
    {text, selectionStart:text.length, selectionEnd:text.length})
  const choose = text => session.send('Input.insertText', {text})
  const key = async (input, name, vk) => {
    assert.ok(await input.evaluate(el => el === document.activeElement))
    await input.evaluate(el => {
      delete el.dataset.imeProbe
      el.addEventListener('keydown', event => {
        // Measure after dispatch, including listeners further up the tree.
        setTimeout(() => { el.dataset.imeProbe = JSON.stringify([
          event.key,event.isTrusted,event.isComposing,event.defaultPrevented
        ]) }, 0)
      }, {once:true})
    })
    const fields = {key:name, code:name, windowsVirtualKeyCode:vk}
    await session.send('Input.dispatchKeyEvent', {type:'rawKeyDown', ...fields})
    await session.send('Input.dispatchKeyEvent', {type:'keyUp', ...fields})
    await delay(120)
    assert.deepEqual(JSON.parse(await input.getAttribute('data-ime-probe', {timeout:1200})),
      [name,true,true,false])
    assert.ok(await input.evaluate(el => el === document.activeElement))
  }

  const note = path.join(root,'方案.md'), original = await readFile(note,'utf8')
  await file('方案.md').click()
  await editor().getByText('攻击力记录').click()
  await page.keyboard.press('End')
  const extra = '，等我查完资料再补充。'
  await page.keyboard.insertText(extra)
  const draft = original.replace('攻击力记录','攻击力记录'+extra)
  const input = page.getByLabel('搜索资料或命令',{exact:true})
  const active = page.locator('.command-palette-container .result-item.active')
  await page.keyboard.press('Control+p')
  await input.fill('参')
  await active.filter({hasText:'参考.md'}).waitFor()
  await compose('kao')
  await key(input,'Escape',27)
  await compose('')
  assert.equal(await input.inputValue(), '参')
  await compose('kao')
  await key(input,'Enter',13)
  assert.equal(await markdown(), draft)
  await choose('考')
  assert.equal(await input.inputValue(), '参考')
  await active.filter({hasText:'参考.md'}).waitFor()
  await screenshot('ime-palette')
  await input.press('Enter')
  await input.waitFor({state:'hidden'})
  await editor().getByText('来源一',{exact:true}).waitFor()
  await tab('方案').click()
  await editor().getByText('攻击力记录'+extra,{exact:true}).waitFor()
  assert.equal(await markdown(), draft)
  assert.equal(await readFile(note,'utf8'), original)

  // Real multiple choices, so incorrect arrow handling cannot wrap to itself.
  await page.keyboard.press('Control+p')
  await input.waitFor()
  await page.locator('.command-palette-container .result-item').nth(1).waitFor()
  const first = await active.innerText()
  await compose('can')
  await key(input,'ArrowDown',40)
  assert.equal(await active.innerText(), first)
  await key(input,'ArrowUp',38)
  assert.equal(await active.innerText(), first)
  await compose('')
  await input.press('ArrowDown')
  assert.notEqual(await active.innerText(), first)
  await input.press('ArrowUp')
  assert.equal(await active.innerText(), first)
  await input.press('Escape')
  await input.waitFor({state:'hidden'})
  assert.equal(await markdown(), draft)

  const book = path.join(root,'角色属性.xlsx'), bytes = await readFile(book)
  await file('角色属性.xlsx').click()
  const cell = page.locator('.workbook-cell[data-row="8"][data-column="3"]:visible').first()
  const formula = page.locator('.formula-bar input:visible')
  await cell.dblclick()
  assert.equal(await formula.inputValue(),'120')
  await formula.fill('123')
  await compose('wan')
  await key(formula,'Escape',27)
  await compose('')
  assert.equal(await formula.inputValue(),'123')
  assert.equal((await cell.innerText()).trim(),'120')
  await compose('wan')
  await key(formula,'Enter',13)
  await choose('万')
  assert.equal(await formula.inputValue(),'123万')
  assert.equal((await cell.innerText()).trim(),'120')
  await screenshot('ime-formula')
  await formula.press('Enter')
  assert.equal((await cell.innerText()).trim(),'123万')
  await formula.fill('暂不采用')
  await formula.press('Escape')
  assert.equal(await formula.inputValue(),'123万')
  assert.equal((await cell.innerText()).trim(),'123万')
  assert.deepEqual(await readFile(book),bytes)
  assert.equal(await readFile(note,'utf8'),original)
  console.log('OK IME selection, cancellation, result navigation, unsaved writing and XLSX formula entry')
}
