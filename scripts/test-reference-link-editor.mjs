// Runs against the bundled editor, with disposable content and no native bridge.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import {resolve,sep} from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.LONGEDIT_PLAYWRIGHT_MODULE||'playwright')
const bundle=buildSync({
  stdin:{contents:"import * as dom from './src/utils/vditorInlineLink.ts';import * as links from './src/utils/inlineFileLinks.ts';window.repair={...dom,...links}",resolveDir:process.cwd()},
  bundle:true,write:false,format:'iife'
}).outputFiles[0].text
const browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})})
const assets=resolve('public/vditor')
try{
 for(const mode of ['wysiwyg','ir','sv']){
  const page=await browser.newPage({viewport:{width:mode==='ir'?800:1280,height:720}})
  page.on('pageerror',error=>console.error(error.message))
  await page.route('**/*',route=>{
   const {pathname}=new URL(route.request().url())
   if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><link rel="stylesheet" href="/vditor/dist/index.css"><div id="editor"></div><script src="/vditor/dist/index.min.js"></script>'})
   const path=resolve('public',pathname.slice(1))
   return path.startsWith(assets+sep)?route.fulfill({path}):route.abort()
  })
  await page.goto('http://editor.local/')
  await page.addScriptTag({content:bundle})
  await page.evaluate(mode=>new Promise(done=>{
   window.ed=new Vditor('editor',{mode,lang:'zh_CN',cdn:'/vditor',height:600,cache:{enable:false},after:()=>done(true)})
   document.getElementById('editor').addEventListener('contextmenu',event=>{
    event.preventDefault()
    window.hit=repair.inlineLinkContext(ed,'C:/lib/source.md',event)
   },true)
  }),mode)
  for(const [use,definition,label] of [
   ['[新方案][方案]','<设计资料/首版 方案.md#预算> "评审记录"','新方案'],
   ['[方案][]','old.md','方案'],['[方案]','old.md','方案'],
   ['[普通](old.md)','old.md','普通']
  ]){
   const source='第一轮 [原方案][方案]。\n第二轮 '+use+'。\n\n[方案]: '+definition+'\n'
   const expected=source.replace('第二轮 '+use,'第二轮 ['+label+'](next.md'+(definition.includes('"')?' "评审记录"':'')+')')
   const {before,x,y}=await page.evaluate(({source,label})=>{
    window.hit=undefined
    ed.setValue(source,true)
    repair.preserveReferenceSyntax(ed,source)
    const root=ed.vditor[ed.getCurrentMode()].element
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    let n,past=false
    while((n=walker.nextNode())){
     if(n.data.includes('第二轮'))past=true
     if(!past||!n.data.includes(label))continue
     const range=document.createRange(),start=n.data.indexOf(label)
     range.setStart(n,start);range.setEnd(n,start+1)
     const r=range.getBoundingClientRect()
     if(r.width)return {before:ed.getValue(),x:r.left+r.width/2,y:r.top+r.height/2}
    }
    throw Error('未找到正文中的链接 '+root.innerHTML.slice(0,600))
   },{source,label})
   assert.equal(before,source,mode+' original '+use)
   await page.mouse.click(x,y,{button:'right'})
   const after=await page.evaluate(()=>{
    if(window.hit?.index!==1)return 'wrong index: '+window.hit?.index
    const value=repair.replaceInlineDestination(hit.content,hit.link,'next.md')
    repair.applyInlineLinkDraft(ed,hit,value)
    repair.focusInlineLink(ed,hit)
    return ed.getValue()
   })
   assert.equal(after,expected,mode+' edit '+use)
   await page.keyboard.press('Control+z')
   assert.equal(await page.evaluate(()=>ed.getValue()),source,mode+' undo '+use)
   await page.keyboard.press('Control+y')
   assert.equal(await page.evaluate(()=>ed.getValue()),expected,mode+' redo '+use)
   const reopened=await page.evaluate(()=>{
    const saved=ed.getValue()
    ed.setValue('',true)
    ed.setValue(saved,true)
    repair.preserveReferenceSyntax(ed,saved)
    return ed.getValue()
   })
   assert.equal(reopened,expected,mode+' reopen '+use)
   console.log('OK',mode,use)
  }
  await page.close()
 }
}finally{await browser.close()}
