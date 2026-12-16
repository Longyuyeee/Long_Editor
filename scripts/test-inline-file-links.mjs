import assert from 'node:assert/strict'
import {test} from 'node:test'
import {inlineFileLinks,editableFileLink,replaceInlineDestination,relativeFileDestination} from '../src/utils/inlineFileLinks.ts'
import {inlineSourceMatches} from '../src/utils/vditorInlineLink.ts'
test('duplicate links retain exact occurrence and only the selected destination changes',()=>{
 const one='[**资料**](<old%20file.md#标题> "说明标题")',text='\uFEFF# 原文\r\n\r\n'+one+'\r\n保留文字\r\n'+one+'\r\n'
 const links=inlineFileLinks(text);assert.equal(links.length,2)
 assert.equal(replaceInlineDestination(text,links[1],'new.md'),text.slice(0,links[1].destinationStart)+'new.md'+text.slice(links[1].destinationEnd));assert.ok(replaceInlineDestination(text,links[1],'new.md').includes(one))
 assert.throws(()=>replaceInlineDestination(text.replaceAll('old%20file','changed'),links[0],'new.md'),/原链接已变化/)
})
test('code, front matter and images are excluded while references and inline links retain rendered order',()=>{
 const text='---\nfield: "[ignore](x.md)"\n---\n\n`[code](x.md)`\n\n```md\n[fenced](x.md)\n```\n\n![picture](x.png) [ref][name] [file](a.md)\n\n[name]: target.md\n'
 const links=inlineFileLinks(text);assert.deepEqual(links.map(l=>l.href),['target.md','a.md']);assert.equal(editableFileLink(links[0],'C:/lib/a.md'),true);assert.equal(editableFileLink(links[1],'C:/lib/a.md'),true)
})
test('only the selected reference use changes, preserving its exact label, shared definition, title and CRLF',()=>{
 const text='\uFEFF第一轮 [旧方案][方案]。\r\n第二轮 [**新方案**][方案]。\r\n\r\n[方案]: <设计资料/首版 方案.md#预算> "评审记录"\r\n'
 const links=inlineFileLinks(text)
 assert.equal(links.length,2)
 assert.equal(links[1].href,'设计资料/首版 方案.md#预算')
 assert.equal(replaceInlineDestination(text,links[1],'new.md#budget'),text.replace('[**新方案**][方案]','[**新方案**](new.md#budget "评审记录")'))
 for (const changed of [text.replace('评审记录','新标题'),text.replace('新方案','变更后'),text.replace('首版','变更')]) {
  assert.throws(()=>replaceInlineDestination(changed,links[1],'new.md'),/已变化/)
 }
})
test('full, collapsed and shortcut references use the resolved definition and leave non-targets alone',()=>{
 const text='![图][A] [缺失] [A][] [A] [A] [另一个][a] [外网][web] [内部][section]\n\n[a]: one.md \'a "quote"\'\n[a]: two.md\n[web]: https://example.org\n[section]: #top\n'
 const links=inlineFileLinks(text)
 assert.deepEqual(links.map(item=>item.href),['one.md','one.md','one.md','one.md','https://example.org','#top'])
 for(const [i,label] of ['A','A','A','另一个'].entries()){
  const link=links[i],next=replaceInlineDestination(text,link,'new.md')
  assert.equal(next,text.slice(0,link.start)+'['+label+'](new.md "a \\"quote\\"")'+text.slice(link.end))
  assert.equal(inlineFileLinks(next)[i].href,'new.md')
 }
 for(const l of links.slice(4))assert.equal(editableFileLink(l,'C:/lib/source.md'),false)
})
test('reference-like literals and definitions never become replacements',()=>{
 const text='![a][a]\n\n~~~md\n[a]\n~~~\n\n\\[a] [missing] [a]\n\n[a]: local.md\n'
 const links=inlineFileLinks(text)
 assert.equal(links.length,1)
 assert.equal(replaceInlineDestination(text,links[0],'new.md'),text.replace('[missing] [a]','[missing] [a](new.md)'))
})
test('escaped label brackets, balanced parentheses, titles and list offsets preserve the untouched source',()=>{
 const text='- [a \\[b\\] c](dir/a(b).md \'title\')\n- [two](two.md)\n',links=inlineFileLinks(text)
 assert.equal(links.length,2);assert.equal(text.slice(links[0].destinationStart,links[0].destinationEnd),'dir/a(b).md');assert.equal(replaceInlineDestination(text,links[0],'next.md'),text.replace('dir/a(b).md','next.md'))
 for(const href of ['https://example.com/a.md','#heading','mailto:a@b.com']){const item=inlineFileLinks(`[a](${href})`)[0];assert.equal(editableFileLink(item,'C:/lib/a.md'),false)}
})
test('relative targets encode Chinese, spaces and punctuation; Windows prefixes and case identify the same parent',()=>{
 assert.equal(relativeFileDestination('\\\\?\\C:\\库\\笔记\\来源.md','c:/库/资料/新 目标#%.md','本周任务'),'../%E8%B5%84%E6%96%99/%E6%96%B0%20%E7%9B%AE%E6%A0%87%23%25.md#%E6%9C%AC%E5%91%A8%E4%BB%BB%E5%8A%A1')
 assert.equal(relativeFileDestination('//?/UNC/server/share/a.md','//SERVER/share/b.txt'),'b.txt');assert.throws(()=>relativeFileDestination('C:/lib/a.md','D:/other/b.md'))
 assert.equal(relativeFileDestination('C:/lib/a.md','C:/lib/v2).md','a(b'),'v2%29.md#a%28b')
})
test('render normalization never grants permission to rewrite unrelated Markdown syntax',()=>{
 assert.equal(inlineSourceMatches('\uFEFF[a](b.md)\r\n','[a](b.md)\n\n'),true)
 assert.equal(inlineSourceMatches('[a][b]\n\n[b]: x.md\n','[a](x.md)\n'),false)
 assert.equal(inlineSourceMatches('a  b','a b'),false)
})
test('a pending repair cannot overwrite new input, a different tab, library or editor mode',async()=>{
 const {readFileSync}=await import('node:fs'),{default:ts}=await import('typescript'),{default:vm}=await import('node:vm')
 const source=readFileSync('src/views/LibraryMode.vue','utf8')
 const script=source.slice(source.indexOf('const openInlineLinkDialog='),source.indexOf('const openInlineLinkRepairFromTarget='))
 const compiled=ts.transpileModule('let inlineRepairFocus;\n'+script+'\nglobalThis.open=openInlineLinkDialog',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
 const content='[甲][稿] 和 [乙][稿]\n\n[稿]: a.md\n'
 for(const change of [
  ctx=>ctx.text+='刚输入的内容',
  ctx=>ctx.activeTextTab.value.content+='新的草稿',
  ctx=>ctx.activeTextTab.value={...ctx.activeTextTab.value},
  ctx=>ctx.store.libraryPath='C:/other',
  ctx=>ctx.mode='sv',
  ctx=>ctx.editorLoadGeneration++
 ]){
  const root={isConnected:true},tab={path:'C:/lib/note.md',content,isDirty:true}
  const ctx={text:content,mode:'ir',inlineSourceMatches,inlineLinkReady:()=>true,
   activeTextTab:{value:tab},allTabs:{value:[tab]},store:{libraryPath:'C:/lib'},editorLoadGeneration:1,
   inlineLinkRepair:{value:null},snapshotWindowDrafts(){},
   vditor:{getCurrentMode:()=>ctx.mode,getValue:()=>ctx.text,vditor:{ir:{element:root}}}}
  vm.runInNewContext(compiled,ctx)
  ctx.open({root,content,mode:'ir',target:{isConnected:true},index:1,link:inlineFileLinks(content)[1]})
  const request=ctx.inlineLinkRepair.value
  assert.equal(request.current(),true)
  change(ctx)
  const before=[ctx.text,tab.content,tab.isDirty]
  assert.equal(request.current(),false)
  assert.throws(()=>request.commit('C:/lib/b.md',''),/未修改正文/)
  assert.deepEqual([ctx.text,tab.content,tab.isDirty],before)
 }
})
test('readonly or unavailable sources receive local feedback without a dead repair action',async()=>{
 const {readFileSync}=await import('node:fs'),{default:ts}=await import('typescript'),{default:vm}=await import('node:vm'),source=readFileSync('src/views/LibraryMode.vue','utf8'),start=source.indexOf('const showInlineLinkProblem='),end=source.indexOf('watch(()=>store.libraryPath',start)
 for(const ready of [false,true]){
  let notice,closed=false,repaired=false
  const context={inlineLinkReady:()=>ready,h:(type,props,children)=>({type,props,children}),message:{warning:value=>{notice=typeof value==='function'?value():value;return{destroy:()=>closed=true}}}}
  vm.runInNewContext(ts.transpileModule(source.slice(start,end)+'\nglobalThis.show=showInlineLinkProblem',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);context.show(()=>repaired=true)
  if(!ready){assert.equal(typeof notice,'string');assert.equal(repaired,false)}else{const button=notice.children[1];assert.equal(button.type,'button');button.props.onClick();assert.ok(repaired&&closed)}
 }
})
