import assert from 'node:assert/strict'

// Run in the isolated WebView2 library. Dismiss each surface without saving,
// and leave the library on the original Markdown file for subsequent checks.
export async function inspectWorkspaceSubviews({page,route,file,matrix,size,sizes,choose,presets}){
  const modal=page.locator('.n-modal.n-card:visible').last()
  const close=async()=>{
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'hidden',timeout:4500})
  }
  const inspect=async(id,selector)=>{
    await page.locator(selector).first().waitFor({timeout:6000})
    await matrix(id)
    assert.ok(await modal.evaluate(el=>{
      const box=el.getBoundingClientRect()
      return box.top>=-1 && box.bottom<=innerHeight+1 && el.scrollWidth<=el.clientWidth+2
    }),id+' outside the window')
  }
  await size(sizes[0])
  await choose(presets[0])
  await file('方案.md').click({button:'right'})
  await page.getByText('更多操作',{exact:true}).last().hover({timeout:5500})
  await page.getByText('编辑显示样式',{exact:true}).last().click({timeout:5500})
  await inspect('file-markers','.file-style-sample')
  const icons=page.locator('.file-style-editor .file-icon-options button')
  await icons.last().click()
  assert.equal(await icons.last().getAttribute('aria-pressed'),'true')
  assert.ok(await page.locator('.file-style-sample').evaluate(el=>{
    const b=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  }),'file preview covered while selecting an icon')
  await close()
  await file('角色属性.xlsx').click()
  await page.locator('.workbook-cell').first().waitFor()
  for(const [label,id,selector] of [
    ['页面设置','sheet-layout','.page-layout-panel'],['打印选项','sheet-print','.print-options-panel'],
    ['页眉页脚','sheet-header','.header-footer-fields'],
  ]){
    await page.locator('.workbook-view').getByText(label,{exact:true}).first().click({timeout:5500})
    await inspect(id,selector)
    await close()
  }
  await route('Settings',{category:'library'})
  await page.locator('.lib-actions [aria-expanded]').first().click({timeout:6000})
  await page.locator('.git-config-panel').first().waitFor()
  await matrix('git-options')
  await page.locator('.settings-navigation button').filter({hasText:'隐私与诊断'}).click()
  for(const [label,id] of [['备份资料','backup-export'],['从备份恢复','backup-restore']]){
    await page.locator('[data-testid=content-backup-settings]').getByText(label,{exact:true}).click()
    await inspect(id,'.content-backup-body')
    await close()
  }
  await route('LibraryMode')
  await file('方案.md').click()
  await page.locator('#vditor-lib .vditor-wysiwyg:visible h1').filter({hasText:'北境探索'}).waitFor()
}
