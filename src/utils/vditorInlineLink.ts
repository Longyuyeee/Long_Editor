import {editableFileLink,inlineFileLinks,type InlineFileLink} from './inlineFileLinks.ts'
import {applyVditorDraftUpdate} from './vditorDraftUpdate.ts'
import {Lexer} from 'marked'
export interface InlineLinkContext { content:string; link:InlineFileLink; index:number; root:HTMLElement; target:Element; mode:string }
const outsideCode=(root:HTMLElement,node:Element)=>{const parent=node.closest('pre,code,.vditor-ir__preview,.vditor-wysiwyg__preview');return !parent||parent===root}
export const inlineSourceMatches=(source:string,rendered:string)=>{
 const normalize=(value:string)=>value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd()
 return normalize(source)===normalize(rendered)
}
const refSelector='[data-type="link-ref"],[data-longedit-reference]'
const linkNodes=(root:HTMLElement,mode:string)=>
 Array.from(root.querySelectorAll(refSelector+','+(mode==='ir'?'.vditor-ir__node[data-type="a"]':'a[href]')))
  .filter(node=>outsideCode(root,node))
const refKey=(key:string)=>key.trim().replace(/\s+/g,' ').toLowerCase()
function matchesNode(node:Element,link:InlineFileLink){
 if(!link.reference){
  const href=node.getAttribute('href')??node.querySelector('.vditor-ir__marker--link')?.textContent
  return href===link.href
 }
 if(!node.matches(refSelector))return false
 if(node.hasAttribute('data-longedit-reference'))return node.textContent===link.reference.raw
 const marker=node.querySelector('.vditor-ir__marker--link')
 const key=node.getAttribute('data-link-label')??(marker?.textContent||node.textContent||'').slice(1,-1)
 return refKey(key)===refKey(link.reference.key)
}

// Lute expands shortcuts, folds [x][] into [x], and drops definition titles.
// Restore only those tokens, and only if serialization then matches the input.
// Use text nodes so user-supplied Markdown never becomes executable markup.
export function preserveReferenceSyntax(editor:any,source:string){
 if(!/^ {0,3}\[[^\n]+\]:/m.test(source))return
 const mode=editor.getCurrentMode(),root=editor.vditor[mode].element as HTMLElement
 const rendered:string=editor.getValue()
 const original=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 if(original===rendered)return
 const before=root.innerHTML
 let restored=false
 try{
  const defs=Lexer.lex(original).filter(t=>t.type==='def').map(t=>t.raw.trimEnd())
  if(!defs.length)return
  // The normalized destination itself can contain unescaped spaces and no
  // longer lex as a definition. Repair the definition block before matching uses.
  if(mode==='sv'){
   const last=root.lastElementChild?.lastElementChild
   if(original.endsWith('\n')&&!original.endsWith('\n\n')&&rendered.endsWith('\n\n')&&last?.matches('[data-type="newline"]'))last.remove()
   const markers=root.querySelectorAll('[data-type="link-ref-defs-block"]')
   if(markers.length!==defs.length)return
   for(let i=markers.length-1;i>=0;i--){
    const open=markers[i].previousElementSibling
    let end=markers[i].nextElementSibling
    while(end&&!end.matches('[data-type="newline"]'))end=end.nextElementSibling
    if(!open||!end)return
    const line=document.createRange()
    line.setStartBefore(open);line.setEndBefore(end)
    if(line.toString()!==defs[i]){
     line.deleteContents();line.insertNode(document.createTextNode(defs[i]))
    }
   }
  }else{
   const blocks=root.querySelectorAll('[data-type="link-ref-defs-block"]')
   if(blocks.length!==1)return
   blocks[0].textContent=defs.join('\n')+'\n'
  }
  const revised=editor.getValue()
  if(inlineSourceMatches(original,revised)){restored=true;return}
  const uses=inlineFileLinks(original).filter(l=>l.reference)
  const shown=inlineFileLinks(revised).filter(l=>l.reference)
  if(uses.length!==shown.length||uses.some((l,i)=>refKey(l.reference!.key)!==refKey(shown[i].reference!.key)))return
  if(mode==='sv'){
   // SV stores literal source as text with hidden newline markers.
   const replacements:{start:number;end:number;text:string}[]=[]
   const prefix=root.textContent||''
   if(!revised.startsWith(prefix.trimEnd()))return
   shown.forEach((l,i)=>{
    if(l.reference!.raw!==uses[i].reference!.raw)replacements.push({start:l.start,end:l.end,text:uses[i].reference!.raw})
   })
   const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
   let node=walker.nextNode(),offset=0
   const point=(at:number)=>{
    while(node&&offset+(node.textContent?.length||0)<at){offset+=node.textContent?.length||0;node=walker.nextNode()}
    if(!node)throw Error('位置不可用')
    return [node,at-offset] as const
   }
   const ranges=replacements.sort((a,b)=>a.start-b.start).map(({start,end,text})=>{
    const range=document.createRange()
    range.setStart(...point(start));range.setEnd(...point(end))
    return {range,text}
   })
   for(const {range,text} of ranges.reverse()){range.deleteContents();range.insertNode(document.createTextNode(text))}
  }else{
   const refs=Array.from(root.querySelectorAll(refSelector)).filter(n=>outsideCode(root,n))
   if(refs.length!==uses.length)return
   uses.forEach((l,i)=>{
    if(l.reference!.raw===shown[i].reference!.raw)return
    const span=document.createElement('span')
    span.dataset.longeditReference='';span.textContent=l.reference!.raw
    refs[i].replaceWith(span)
   })
  }
  restored=inlineSourceMatches(original,editor.getValue())
 }catch{/* Leave unsupported layouts to the original editor. */}
 finally{if(!restored&&root.innerHTML!==before)root.innerHTML=before}
}
export function inlineLinkContext(editor:any,path:string,event:MouseEvent):InlineLinkContext|undefined{
 const mode=editor?.getCurrentMode(),root=editor?.vditor?.[mode]?.element as HTMLElement|undefined
 if(!root||!['wysiwyg','ir','sv'].includes(mode))return
 const content=editor.getValue(),links=inlineFileLinks(content)
 const target=event.target instanceof Element?event.target:undefined
 if(!target||!root.contains(target)||target.closest('img,[data-type="img"]'))return
 let index=-1,element:Element|undefined
 if(mode==='sv'){
  const selection=window.getSelection(),range=event.clientX||event.clientY?document.caretRangeFromPoint?.(event.clientX,event.clientY):selection?.rangeCount?selection.getRangeAt(0):undefined
  if(!range||!root.contains(range.startContainer))return
  const prefix=document.createRange();prefix.selectNodeContents(root);prefix.setEnd(range.startContainer,range.startOffset)
  const offset=prefix.toString().length
  if(!(root.textContent||'').startsWith(content.trimEnd()))return
  index=links.findIndex(link=>link.start<=offset&&offset<link.end);element=target
 }else{
  const nodes=linkNodes(root,mode)
  if(nodes.length!==links.length||nodes.some((node,i)=>!matchesNode(node,links[i])))return
  index=nodes.findIndex(node=>node.contains(target));element=nodes[index]
 }
 const link=links[index]
 if(!element||!link||!editableFileLink(link,path))return
 return{content,link,index,root,target:element,mode}
}
export function applyInlineLinkDraft(editor:any,context:InlineLinkContext,after:string){
 if(editor.getCurrentMode()!==context.mode||editor.vditor[context.mode]?.element!==context.root||!context.target.isConnected)throw Error('编辑位置已变化，未修改正文')
 const {top,left}={top:context.root.scrollTop,left:context.root.scrollLeft}
 applyVditorDraftUpdate(editor,context.content,after,preserveReferenceSyntax)
 context.root.focus({preventScroll:true});context.root.scrollTop=top;context.root.scrollLeft=left
}
export function focusInlineLink(editor:any,context:InlineLinkContext){
 const root=editor.vditor[context.mode]?.element as HTMLElement|undefined
 if(!root||root!==context.root||!root.isConnected)return
 const top=root.scrollTop,left=root.scrollLeft,range=document.createRange()
 if(context.mode==='sv'){
  let offset=inlineFileLinks(editor.getValue())[context.index]?.end??0
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node:Node|null
  while((node=walker.nextNode())){const size=node.textContent?.length||0;if(offset<=size){range.setStart(node,offset);break}offset-=size}
  if(!node){range.selectNodeContents(root);range.collapse(false)}
 }else{
  const nodes=linkNodes(root,context.mode)
  const node=nodes[context.index]
  if(node)range.setStartAfter(context.mode==='ir'?(node.closest('.vditor-ir__node')||node):node);else{range.selectNodeContents(root);range.collapse(false)}
 }
 range.collapse(true);root.focus({preventScroll:true});window.getSelection()?.removeAllRanges();window.getSelection()?.addRange(range);root.scrollTop=top;root.scrollLeft=left
}
