// Run with scripts/test-v140-native-workflows.mjs --ime-enter on the throwaway library.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export async function checkImeEnter({root, page, file, editor, button, screenshot}) {
  const session = await page.context().newCDPSession(page)
  const read = name => readFile(path.join(root, name), 'utf8')
  const choose = async (input, word, pinyin) => {
    assert.ok(await input.evaluate(el => document.activeElement === el))
    await input.evaluate(el => {
      el.addEventListener('keydown', e => {
        el.dataset.imeKey = String(e.keyCode === 229 && e.isComposing)
      }, {once:true})
    })
    for (let n = 1; n <= pinyin.length; n++) {
      await session.send('Input.imeSetComposition', {text:pinyin.slice(0,n),selectionStart:n,selectionEnd:n})
    }
    // Windows can report Process while picking a candidate and Enter after composition ends.
    await session.send('Input.dispatchKeyEvent', {type:'rawKeyDown', key:'Process', code:'Enter', windowsVirtualKeyCode:229})
    await session.send('Input.insertText', {text:word})
    await session.send('Input.dispatchKeyEvent', {type:'keyUp', key:'Enter', code:'Enter', windowsVirtualKeyCode:13})
    await delay(650)
    assert.ok(await input.isVisible() && await input.isEnabled(), 'Choosing a word must keep the input editable')
    assert.equal(await input.getAttribute('data-ime-key'), 'true')
  }
  const links = await read('参考.md')
  const original = await read('方案.md')
  for (const [name, title, word] of [['参考.md','参考','会议'],['方案.md','攻击力记录','出差']]) {
    await file(name).click()
    await editor().getByText(title,{exact:true}).waitFor()
    await button('重命名当前文档').click()
    const input = page.locator('.rename-editor input')
    await input.click()
    await input.press('Home')
    await input.press('Shift+ArrowRight')
    await input.press('Shift+ArrowRight')
    await choose(input, word, word === '会议' ? 'huiyi' : 'chuchai')
    assert.equal(await input.inputValue(), word+'.md')
    assert.ok(!(await readdir(root)).includes(word+'.md'))
    assert.equal(await read(name), name === '参考.md' ? links : original)
    await screenshot('candidate-'+word)
    await input.press('Enter')
    if (name === '方案.md') {
      await button('改名并更新').waitFor()
      assert.equal(await read('会议.md'), links)
      await screenshot('rename-review')
      await button('改名并更新').click()
    }
    await input.waitFor({state:'hidden'})
    await file(word+'.md').waitFor()
    assert.ok(!(await readdir(root)).includes(name))
  }
  assert.equal(await read('出差.md'), original)
  assert.equal(await read('会议.md'), links.replaceAll('方案.md',encodeURIComponent('出差.md')))
  await file('配置.json').click()
  const item = page.locator('.path-item:visible,.tree-row:visible').filter({hasText:'hp'}).last()
  await item.waitFor()
  await item.click({button:'right'})
  await page.getByText('重命名字段…',{exact:true}).last().click()
  const input = page.getByPlaceholder('输入新的对象键')
  await input.click()
  await input.press('Control+a')
  await choose(input, '血量', 'xueliang')
  assert.equal(await input.inputValue(), '血量')
  await screenshot('json-candidate')
  await input.press('Enter')
  await input.waitFor({state:'hidden'})
  await delay(500)
  const diff = page.locator('.structured-change-dialog')
  const json = '{"roles":[{"id":"knight","hp":120}]}'
  await diff.getByText(json.replace('"hp"', '"血量"'), {exact:true}).waitFor()
  await screenshot('json-preview')
  await diff.getByText('取消',{exact:true}).click()
  await diff.waitFor({state:'hidden'})
  await item.click({button:'right'})
  await page.getByText('复制为新字段…',{exact:true}).last().click()
  const copy = page.locator('input[aria-label="副本字段名"]')
  await copy.click()
  await copy.press('Control+a')
  await choose(copy, '上限', 'shangxian')
  assert.equal(await copy.inputValue(),'上限')
  await copy.press('Enter')
  await diff.waitFor()
  const result = await diff.innerText()
  assert.match(result, /"hp":120,\s*"上限":\s*120/)
  await screenshot('json-copy')
  await diff.getByText('取消',{exact:true}).click()
  await diff.waitFor({state:'hidden'})
  assert.equal(await read('配置.json'),json)
  await page.getByText('设置',{exact:true}).first().click()
  await page.locator('.settings-navigation button').filter({hasText:'AI'}).click()
  const secret = page.locator('input[type=password]').first()
  await secret.waitFor()
  await screenshot('settings-ai')
  // Never write to the machine credential store. Count calls at the UI boundary only.
  await page.evaluate(() => {
    window.testSaveCount = 0
    window.testStore.saveAiCredential = async () => { window.testSaveCount++ }
  })
  await secret.click()
  await secret.press('Enter')
  assert.equal(await page.evaluate(() => window.testSaveCount),0)
  await secret.fill('fixture-only')
  await secret.dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true,bubbles:true})
  await secret.dispatchEvent('keyup',{key:'Enter',code:'Enter',bubbles:true})
  assert.equal(await page.evaluate(() => window.testSaveCount),0)
  await secret.press('Enter')
  assert.equal(await page.evaluate(() => window.testSaveCount),1)
  console.log('OK IME Enter, rename both references, JSON key and copy previews, settings visible')
}
