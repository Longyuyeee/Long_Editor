import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const {chromium} = createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const server = await createServer({configFile:'vite.config.ts',logLevel:'error',
  server:{host:'127.0.0.1',port:19367,strictPort:true,open:false,hmr:false,watch:{ignored:['**/*']}}})
let browser
try {
  await server.listen()
  browser = await chromium.launch({headless:true,executablePath:process.env.LONGEDIT_BROWSER_PATH || undefined})
  const page = await browser.newPage({viewport:{width:1280,height:820}})
  page.setDefaultTimeout(12000)
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}})
  })
  await page.goto(server.resolvedUrls.local[0]+'scripts/fixtures/file-management-browser.html',{timeout:60000})
  await page.getByRole('link',{name:'资料库',exact:true}).click()
  const project=page.locator('[data-drop-path="C:/workflow-fixture/项目方案.md"]')
  const meeting=page.locator('[data-drop-path="C:/workflow-fixture/会议记录.md"]')
  await project.waitFor()
  const tab=page.locator('.workspace-tab').filter({hasText:'会议记录'}).first()
  const choose=label=>page.getByText(label,{exact:true}).last()
  const copy=async (target,menu,label)=>{
    await page.evaluate(()=>{window.copied=null})
    await target.click({button:'right'})
    await choose(menu).hover()
    await choose(label).click()
    await page.waitForFunction(()=>typeof window.copied==='string')
    return page.evaluate(()=>window.copied)
  }
  const snapshot=()=>page.evaluate(()=>{const s=window.workflowAudit.store;return [s.activeTabId,s.tabs.map(t=>[t.path,t.content,t.isDirty])]})
  await page.evaluate(()=>{window.workflowAudit.store.tabs[0].isDirty=true})
  const before=await snapshot()
  assert.equal(await copy(tab,'复制路径或名称','复制完整路径'),'C:\\workflow-fixture\\会议记录.md')
  assert.deepEqual(await snapshot(),before)
  await tab.click({button:'right'})
  await choose('打开所在文件夹').click()
  await page.waitForFunction(()=>window.workflowAudit.calls.some(x=>x.command.includes('reveal_item_in_dir')&&JSON.stringify(x.args).includes('会议记录.md')))
  assert.deepEqual(await snapshot(),before)
  console.log('Background tab actions preserved active tab and unsaved content')
  await page.evaluate(()=>{
    const {store,disk}=window.workflowAudit
    const path=store.libraryPath+'/Inbox/参考资料/调研.md'
    store.tabs.push({id:path,path,title:'调研.md',content:disk.get(path),isDirty:false})
  })
  const search=page.getByPlaceholder('搜索文件与正文')
  await search.fill('项目')
  await page.locator('.knowledge-search-results').waitFor()
  const withNestedTab=await snapshot()
  const nestedTab=page.locator('.workspace-tab').filter({hasText:'调研'}).first()
  await nestedTab.click({button:'right'})
  await choose('在资料库中定位').click()
  await page.locator('.n-tree-node--selected[data-drop-path$="/Inbox/参考资料/调研.md"]').waitFor()
  assert.deepEqual(await snapshot(),withNestedTab)
  await page.getByRole('button',{name:/返回搜索结果/}).click()
  await page.locator('.knowledge-search-results').waitFor()
  assert.equal(await search.inputValue(),'项目')
  await search.fill('')
  assert.deepEqual(await snapshot(),withNestedTab)
  console.log('Revealed a nested file from a background tab and restored the search')
  await project.click()
  await meeting.click({modifiers:['Control']})
  const paths=await copy(meeting,'更多操作','复制库内相对路径')
  assert.deepEqual(paths.split('\n').sort(), ['项目方案.md','会议记录.md'].sort())
  console.log('File tree copied both paths')
  await page.setViewportSize({width:800,height:590})
  assert.equal(await copy(tab,'复制路径或名称','复制名称'),'会议记录.md')
  console.log('Compact tab menu copied the filename')
  const drafts=await snapshot()
  await page.evaluate(()=>{
    const s=window.workflowAudit.store
    s.configReady=false
    s.configReadFailed=true
    s.loadConfig=async()=>{s.configReadFailed=false; s.configReady=true}
  })
  await page.getByRole('button',{name:'重新读取设置'}).click()
  await project.waitFor()
  assert.deepEqual(await snapshot(),drafts)
  console.log('The inline retry returned to the tree without closing tabs')
} finally {
  await browser?.close()
  await server.close()
}
