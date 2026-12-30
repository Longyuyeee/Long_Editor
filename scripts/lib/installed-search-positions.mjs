import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

// Use real files and UI controls in a disposable installation. No IPC mocks.
export async function verifySearchPositions({ main, root, output }) {
  const input = '.shell-search-area input[placeholder="搜索文件与正文"]'
  // The first hit contains both a location and a preview. Match the entire
  // visible location AND the owning button's accessible name exactly.
  const hitLabel = label => '.knowledge-search-results button.search-match-open[aria-label='
    + JSON.stringify(label) + '] > span:first-child'
  const address = 'document.querySelector(".formula-bar output")?.textContent'
  const book = path.join(root,'本月报销.xlsx')
  const config = path.join(root,'字段核对.jsonc')
  const original = await fs.readFile(book)
  const term = 'LE145Station'
  const screenshot = name => main.capture(path.join(output, name + '.png'))
  await main.waitFor('document.querySelector(".app-navigation")', 'navigation')
  if (!await main.evaluate('!!document.querySelector(".library-file-tree")')) {
    await main.click('.app-navigation [aria-label="资料库"]')
  }
  const search = async (query, label) => {
    await main.fill(input, query)
    const match = hitLabel(label)
    await main.waitFor('Array.from(document.querySelectorAll(' + JSON.stringify(match)
      + ')).some(e=>e.innerText.trim()===' + JSON.stringify(label) + ')', label)
    await main.clickText(match,label)
  }
  await search('1250.5','B2 · Summary')
  await main.waitFor(address + ' === "B2"', 'workbook search selection')
  await screenshot('workbook-cell')
  await search(term, '$.items[0].name')
  await main.waitFor('window.getSelection().toString() === ' + JSON.stringify(term), 'JSONC field selection')
  await screenshot('json-field')
  await main.clickTarget('document.querySelector(\'.workspace-tab[aria-label*="本月报销"]\')')
  await main.waitFor('!!document.querySelector(".formula-bar output")', 'back to workbook')
  assert.equal(await main.evaluate('document.querySelector(' + JSON.stringify(input) + ').value'), term)
  const updated = '// 备注\n{"items":[{"city":"LE145Station"}]}\n'
  await fs.writeFile(config,updated)
  const refresh = 'button[aria-label="刷新搜索结果"]'
  await main.waitFor('document.querySelector(' + JSON.stringify(refresh) + ')?.disabled === false', 'refresh enabled')
  await main.click(refresh)
  await main.waitFor('document.querySelector(' + JSON.stringify(hitLabel('$.items[0].city')) + ')?.innerText.trim() === "$.items[0].city"', 'refresh current JSONC path')
  assert.equal(await main.evaluate('document.querySelector(' + JSON.stringify(hitLabel('$.items[0].name')) + ') === null'), true)
  await screenshot('refreshed-results')
  // A normal tab switch must neither write the XLSX nor force a split.
  const formula = '.workbook-view .formula-bar input'
  const value = 'document.querySelector(' + JSON.stringify(formula) + ')?.value'
  const cell = '.workbook-view .workbook-cell[data-row="1"][data-column="1"]'
  await main.click(cell)
  const before = await main.evaluate(value)
  await main.fill(formula, '965')
  await main.waitFor(value + '==="965" && !!document.querySelector(".workspace-tab.active i.visible")', 'pending edit on tab')
  await main.clickTarget('document.querySelector(\'.workspace-tab[aria-label*="字段核对"]\')')
  await main.waitFor('document.querySelector(".workspace-tab.active")?.textContent.includes("字段核对") && !document.querySelector(".workbook-view")?.offsetWidth', 'plain JSONC tab')
  assert.equal(await main.evaluate('!!document.querySelector(".split-pane")?.offsetWidth'), false)
  await main.clickTarget('document.querySelector(\'.workspace-tab[aria-label*="本月报销"]\')')
  await main.waitFor('document.querySelector(".workbook-view")?.offsetWidth && ' + value + '==="965"', 'B2 live draft')
  await screenshot('workbook-draft')
  await main.click(cell)
  await main.key('z','KeyZ',90,2)
  await main.waitFor(value + '===' + JSON.stringify(before) + ' && !document.querySelector(".workspace-tab.active i.visible")','undo after tab switch')
  await screenshot('workbook-undo')
  assert.deepEqual(await fs.readFile(book),original)
  assert.equal(await fs.readFile(config,'utf8'),updated)
  return {draftRetained:true,undoAfterTabSwitch:true,plainTab:true,cell:'B2',sheet:'Summary',jsonSelected:true,queryRetained:true,refreshedPath:'$.items[0].city',filesIntact:true}
}
