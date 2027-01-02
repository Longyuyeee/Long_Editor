// This runs on Windows WebView2 in a temporary library. Do not use the
// user's clipboard to test a destructive selection.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const fileName = '01 客户.csv'
const original = '姓名,城市,跟进,备注\r\n小李,长沙,待办,未联系\r\n小王,上海,已完成,已签收\r\n小张,广州,待办,准备合同\r\n小吴,广州,跟进,周五\r\n'

export async function seedTableSelection(root) {
  await writeFile(path.join(root, fileName), original)
}

export async function checkTableSelection({ page, root, file, button, screenshot, viewport }) {
  const press = key => page.keyboard.press(key)
  const cells = page.locator('.data-cell input')
  const at = i => cells.nth(i)
  const values = () => cells.evaluateAll(inputs => inputs.map(input => input.value))
  const header = page.locator('.header-cell input').first()
  const selected = page.locator('.data-cell.range-selected')
  const read = () => readFile(path.join(root, fileName), 'utf8')
  const rectangle = async () => {
    await at(0).click()
    await at(5).click({ modifiers: ['Shift'] })
    assert.equal(await selected.count(), 4)
  }
  const focus = async label => page.waitForFunction(
    name => document.activeElement?.getAttribute('aria-label') === name, label)
  const undo = async () => {
    await press('Control+z')
    assert.deepEqual(await values(), before)
  }
  assert.equal(await read(), original)
  await file(fileName).click()
  await at(15).waitFor()
  const before = original.trimEnd().split('\r\n').slice(1).flatMap(row => row.split(','))
  assert.deepEqual(await values(), before)
  await viewport.send('Emulation.setDeviceMetricsOverride', {width:1080, height:627, deviceScaleFactor:1, mobile:false})
  await page.waitForFunction(() => innerWidth === 1080)
  await rectangle()
  await page.waitForFunction(() => {
    const color = s => getComputedStyle(document.querySelector(s)).backgroundColor
    return color('.data-cell.frozen.range-selected') === color('.data-cell:not(.frozen).range-selected')
      && color('.data-cell.frozen.range-selected') !== color('.data-cell.frozen:not(.range-selected)')
  })
  await screenshot('01-selected')
  await header.click()
  await press('End')
  await press('Backspace')
  assert.equal(await header.inputValue(), '姓')
  assert.equal(await selected.count(), 0)
  assert.deepEqual(await values(), before)
  await screenshot('02-header-safe')
  await undo()
  assert.equal(await header.inputValue(), '姓名')
  console.log('OK frozen selection and header editing')

  await rectangle()
  await page.keyboard.insertText('新')
  assert.equal(await selected.count(), 1)
  await press('Backspace')
  assert.deepEqual(await values(), before)
  await rectangle()
  await press('Tab')
  await focus('城市，第 1 行')
  await press('Control+a')
  await press('Delete')
  const one = [...before]
  one[1] = ''
  assert.deepEqual(await values(), one)
  await undo()

  await rectangle()
  await press('Control+a')
  assert.equal(await selected.count(), 1)
  const cut = await at(0).evaluate(input => {
    const data = new DataTransfer()
    const allowed = input.dispatchEvent(new ClipboardEvent('cut', { bubbles:true, cancelable:true, clipboardData:data }))
    return { allowed, text:data.getData('text/plain') }
  })
  assert.deepEqual(cut, { allowed:true, text:'' })
  assert.deepEqual(await values(), before)
  await rectangle()
  await press('Delete')
  const four = [...before]
  for (const i of [0,1,4,5]) four[i] = ''
  assert.deepEqual(await values(), four)
  await undo()
  assert.equal(await read(), original)
  console.log('OK typed correction, Tab, text cut and deliberate range clear with one undo')

  await viewport.send('Emulation.setDeviceMetricsOverride', {width:840, height:540, deviceScaleFactor:1, mobile:false})
  await page.waitForFunction(() => innerWidth === 840)
  await page.getByPlaceholder('筛选所有字段').fill('待办')
  await page.waitForFunction(() => document.querySelectorAll('.table-row').length === 2)
  await at(2).click()
  await press('Control+a')
  await page.keyboard.insertText('已发送')
  await press('Enter')
  await focus('跟进，第 3 行')
  assert.equal(await page.evaluate(() => {
    const input = document.activeElement
    return input.value.slice(input.selectionStart, input.selectionEnd)
  }), '待办')
  await screenshot('03-next-match')
  await button('清除筛选').click()
  await at(15).waitFor()
  await at(10).click()
  await press('Shift+Enter')
  await focus('跟进，第 2 行')
  assert.equal(await read(), original)
  await press('Control+s')
  await button('已保存').waitFor()
  assert.equal(await read(), original.replace('长沙,待办', '长沙,已发送'))
  console.log('OK filtered Enter, reverse navigation and CRLF file saved exactly')
  await checkTableToolbar({page, viewport, screenshot})
}

export async function checkTableToolbar({page, viewport, screenshot}) {
  for (const width of [826, 994, 1236]) {
    await viewport.send('Emulation.setDeviceMetricsOverride', {width, height:565, deviceScaleFactor:1, mobile:false})
    await page.waitForFunction(expected => innerWidth === expected, width)
    await page.waitForFunction(() => {
      const layout = document.querySelector('.table-toolbar')
      const title = layout.querySelector('.table-title')
      const metadata = title.querySelector('span')
      const bar = layout.querySelector('.table-tools')
      const save = layout.querySelector('.save-button').getBoundingClientRect()
      const text = metadata.getBoundingClientRect()
      const box = title.getBoundingClientRect()
      return metadata.scrollWidth <= metadata.clientWidth + 1 && text.width > 0 &&
        text.left >= box.left - 1 && text.right <= box.right + 1 &&
        bar.scrollWidth <= bar.clientWidth + 1 && save.right <= innerWidth && save.width > 0
    })
    await screenshot('toolbar-' + width)
  }
  console.log('OK table dimensions, encoding, actions and save at widths 826, 994, 1236')
}
