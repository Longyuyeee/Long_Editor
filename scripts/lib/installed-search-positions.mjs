import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

// Use real files and UI controls in a disposable installation. No IPC mocks.
export async function verifySearchPositions({ main, root, output }) {
  const input = '.shell-search-area input[placeholder="搜索文件与正文"]'
  const match = '.knowledge-search-results .search-match-open'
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
  await main.waitFor('document.querySelector(' + JSON.stringify(match) + ')?.innerText.trim() === "$.items[0].city"', 'refresh current JSONC path')
  await screenshot('refreshed-results')
  assert.deepEqual(await fs.readFile(book),original)
  assert.equal(await fs.readFile(config,'utf8'),updated)
  return {cell:'B2',sheet:'Summary',jsonSelected:true,queryRetained:true,refreshedPath:'$.items[0].city',filesIntact:true}
}
