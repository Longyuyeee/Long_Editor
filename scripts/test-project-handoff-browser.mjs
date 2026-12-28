import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.LONGEDIT_BROWSER_PATH, headless: true })
const url = (process.env.LONGEDIT_TEST_BASE_URL || 'http://127.0.0.1:9000') + '/scripts/fixtures/'
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1140, height: 780 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url + 'file-management-browser.html', { timeout: 60000 })
  await page.getByRole('link', { name: '资料库', exact: true }).click()
  const item = page.locator('[data-drop-path="C:/workflow-fixture/项目方案.md"]')
  await item.waitFor()
  await page.evaluate(() => {
    const original = window.__TAURI_INTERNALS__.invoke
    let previews = 0
    window.__TAURI_INTERNALS__.invoke = async (command, args) => {
      if (command === 'preview_project_bundle') {
        if (++previews === 2) throw Error('读取中断')
        const names = ['项目方案.md','示例.png']
        if (previews > 2) names.push('新增.png',...Array.from({length:1997},(_,i)=>i+'/同名.png'))
        return {
          files:names.map((path,i) => ({path,picked:i===0,bytes:80,links:i===0?['示例.png']:[],blocked:false})),
          warnings:[],relations:[],fingerprint:'checked-' + previews,
        }
      }
      if (command.startsWith('plugin:opener|')) throw Error('Simulated Explorer failure')
      if (command === 'plugin:dialog|open') return 'D:/out'
      if (command === 'export_project_bundle') {
        window.exportRequest = JSON.parse(JSON.stringify(args))
        return 'D:/out/交接项目'
      }
      return original(command,args)
    }
  })
  await item.click({button:'right'})
  await page.getByText('更多操作',{exact:true}).last().hover()
  await page.getByText('打包项目…', {exact:true}).click()
  const dialog = page.locator('.project-bundle-dialog')
  const include = dialog.locator('.bundle-session input')
  await include.waitFor()
  assert.equal(await include.isChecked(),false)
  await include.check()
  const source = dialog.locator('.files label').filter({hasText:'项目方案.md'}).locator('input')
  await source.uncheck()
  assert.equal(await include.count(), 0)
  const detached = dialog.locator('.detached')
  await detached.getByText('查看',{exact:true}).click()
  assert.equal(await source.count(),0)
  assert.equal(await dialog.locator('.files input').isChecked(),true)
  await detached.getByText('取消勾选这 1 项',{exact:true}).click()
  await detached.waitFor({state:'hidden'})
  assert.equal(await dialog.locator('.files input:checked').count(),0)
  await source.check()
  assert.equal(await include.isChecked(),false)
  await include.check()
  const fileBox = name => dialog.locator('.files label').filter({hasText:name}).locator('input')
  await dialog.getByRole('button',{name:'查看关联来源 示例.png'}).click()
  await page.getByText('引用自 项目方案.md',{exact:true}).waitFor()
  await dialog.getByRole('button',{name:'查看关联来源 示例.png'}).click()
  await fileBox('示例.png').check()
  await fileBox('示例.png').uncheck()
  const reload = dialog.getByRole('button',{name:'重新预览'})
  const exportTo = dialog.getByRole('button',{name:'选择输出目录…'})
  await reload.click()
  await dialog.getByRole('alert').filter({hasText:'读取中断'}).waitFor()
  assert.equal(await exportTo.isDisabled(),true)
  await reload.click()
  await dialog.getByPlaceholder('查找文件名或目录').waitFor()
  assert.equal(await dialog.locator('.files label').count(),50)
  const filter = async label => {
    await dialog.locator('.scope .n-base-selection').click()
    await page.locator('.n-base-select-option').filter({hasText:label}).click()
  }
  await filter('手动选择')
  assert.equal(await dialog.locator('.files label').count(),1)
  assert.equal(await source.isChecked(),true)
  await filter('自动关联')
  assert.equal(await source.count(),0)
  await dialog.getByText('另有 1 个已选文件不在筛选结果中',{exact:true}).waitFor()
  await dialog.getByRole('button',{name:'查看已选'}).click()
  assert.equal(await dialog.locator('.files label').count(),1)
  assert.equal(await source.isChecked(),true)
  await filter('未勾选')
  assert.equal(await dialog.locator('.files label').count(),50)
  await dialog.getByPlaceholder('查找文件名或目录').fill('1996/')
  assert.equal(await fileBox('1996/同名.png').isChecked(),false)
  for (const [width,height] of [[480,520],[1440,900]]) {
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=> {
      const card=document.querySelector('.project-bundle-dialog')
      return card && Math.abs(card.getBoundingClientRect().left*2+card.offsetWidth-innerWidth)<5
    })
    const fit = await dialog.evaluate(card => {
      const rect=card.getBoundingClientRect()
      const inner=card.querySelector('.bundle')
      const button=inner.querySelector('.actions .n-button--primary-type').getBoundingClientRect()
      return rect.top>=-1 && rect.bottom<=innerHeight+1 && inner.scrollWidth<=inner.clientWidth+1 &&
        button.bottom<=innerHeight && button.right<=innerWidth && inner.querySelector('.selection-summary')!==null
    })
    if(process.env.LONGEDIT_CAPTURE_DIR)await page.screenshot({path:process.env.LONGEDIT_CAPTURE_DIR+'/selection-'+width+'.png'})
    assert.ok(fit,'selection layout at '+width)
  }
  await dialog.getByPlaceholder('查找文件名或目录').fill('')
  assert.equal(await fileBox('示例.png').isChecked(),false)
  assert.equal(await fileBox('新增.png').isChecked(),false)
  await filter('全部文件')
  assert.equal(await source.isChecked(),true)
  assert.equal(await include.isChecked(),true)
  await exportTo.click()
  await dialog.getByText(/已附上 1 个文件/).waitFor()
  await dialog.getByRole('button',{name:'在文件夹中显示'}).click()
  await dialog.getByText(/项目已保存。无法打开文件夹/).waitFor()
  assert.equal((await dialog.locator('.bundle-output').textContent()).replaceAll('\\','/'),'D:/out/交接项目')
  const request = await page.evaluate(() => window.exportRequest)
  assert.deepEqual(request.selected,['项目方案.md'])
  assert.equal(request.fingerprint,'checked-3')
  const bundle = request.session
  assert.deepEqual(bundle.files.map(f=>f.relativePath),['项目方案.md'])
  assert.doesNotMatch(JSON.stringify(bundle), /workflow-fixture|会议记录|正文|search|reference|content/)
  const receiver = await browser.newPage({viewport:{width:940,height:690}})
  receiver.on('pageerror', error => errors.push(error.message))
  receiver.setDefaultTimeout(12000)
  await receiver.addInitScript(session => { window.handoffSession = session },bundle)
  await receiver.goto(url+'work-session-browser.html', { timeout: 60000 })
  await receiver.getByRole('button',{name:'管理现场'}).click()
  await receiver.getByText('导入项目现场…',{exact:true}).click()
  const imported = receiver.locator('.session-transfer-dialog')
  await imported.getByText('项目方案.md',{exact:true}).first().waitFor()
  assert.equal(await imported.locator('.session-context-option').count(),0)
  await imported.getByRole('button',{name:'导入并保存记录'}).click()
  await imported.waitFor({state:'hidden'})
  const key = 'longedit.reference.v1:' + encodeURIComponent('c:/audit')
  const reference = JSON.stringify({path:'C:/audit/方案.md',title:'本机参考',query:'保留原搜索'})
  await receiver.evaluate(([k,v])=>localStorage.setItem(k,v),[key,reference])
  await receiver.getByRole('button',{name:'继续工作',exact:true}).click()
  await receiver.waitForFunction(()=>window.sessionAudit.store.tabs.some(t=>t.path==='C:/audit/项目方案.md'))
  assert.equal(await receiver.evaluate(()=>window.sessionAudit.store.tabs.find(t=>t.isDirty)?.content),'用户尚未保存的原稿')
  assert.equal(await receiver.evaluate(key=>localStorage.getItem(key),key),reference)
  assert.deepEqual(errors,[])
  console.log('Project handoff passed: opt-in, deselection reset, preview failure and retry, scope, new root, retained local draft.')
} finally { await browser.close() }
