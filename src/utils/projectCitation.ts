import { inlineFileLinks, relativeFileDestination, type InlineFileLink } from './inlineFileLinks.ts'
import { localMarkdownLink } from './localMarkdownLinks.ts'
import { belongsToLibrary } from './workSessions.ts'

export type Locator =
  | { kind:'paragraph'; text:string; quote:string }
  | { kind:'workbook'; sheet:string; row:number; col:number; context:string }
  | { kind:'table'; rowId:string; columnId:string; field:string; context:string }
  | { kind:'json'; pointer:string; context:string }
export type Citation = { at:Locator; value:string; draft?:boolean; linkOnly?:boolean }
export type QuoteLink = { link:InlineFileLink; path:string; citation:Citation }
export const normalizedText = (text:string) => text.replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim()
const name = (path:string) => path.split(/[\\/]/).pop() || path
// Only keep a comparison key for the surrounding text and unrelated cells.
export function citationContext(text:string) {
  let h1=2166136261,h2=5381
  for(let i=0;i<text.length;i++){
    const code=text.charCodeAt(i)
    h1=Math.imul(h1^code,16777619)
    h2=Math.imul(h2,33)^code
  }
  return 'v1.'+(h1>>>0).toString(36)+'.'+(h2>>>0).toString(36)
}
export function address(row:number,col:number) {
  let letters=''
  for(let n=col+1;n>0;n=Math.floor((n-1)/26)) letters=String.fromCharCode(65+(n-1)%26)+letters
  return letters+(row+1)
}
export function sourceLabel(at:Locator) {
  switch(at.kind){
    case 'workbook':return at.sheet+' / '+address(at.row,at.col)
    case 'table':return at.field
    case 'json':return at.pointer || '/'
    case 'paragraph':return '段落'
  }
}
export function packCitation(c:Citation) {
  const bytes=new TextEncoder().encode(JSON.stringify(c))
  if(bytes.length>6144)throw Error('引用过长，请缩短选区或复制较短的段落')
  return 'le1-'+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
export function parseCitation(fragment:string): Citation|undefined {
  if(!/^le1-[\w-]{1,8192}$/.test(fragment))return
  try{
    const c=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(fragment.slice(4).replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0))))
    const a=c?.at
    if(typeof c?.value!=='string'||!a)return
    if(a.kind==='paragraph' && typeof a.text==='string' && !!a.text && typeof a.quote==='string')return c
    if(typeof a.context!=='string')return
    if(a.kind==='workbook' && typeof a.sheet==='string' && Number.isSafeInteger(a.row)&&a.row>=0&&a.row<1048576 && Number.isSafeInteger(a.col)&&a.col>=0&&a.col<16384)return c
    if(a.kind==='json' && typeof a.pointer==='string' && (!a.pointer||a.pointer.startsWith('/')))return c
    if(a.kind==='table' && [a.rowId,a.columnId,a.field].every(x=>typeof x==='string'))return c
  }catch{return}
}
export function citationMarkdown(note:string,path:string,c:Citation) {
  const value=c.linkOnly?'':(c.value || '（空值）')+' · '
  const label=normalizedText(value+name(path)+' / '+sourceLabel(c.at)).replace(/[\\[\]*_~`<>]/g,'\\$&')
  return '['+label+']('+relativeFileDestination(note,path,packCitation(c))+')'
}
export function quoteFromLink(note:string,link:InlineFileLink):QuoteLink|undefined{
  const local=localMarkdownLink(note,link.href)
  const citation=local && parseCitation(local.fragment)
  if(local?.path && citation && link.start>=0)return {link,path:local.path,citation}
}
export function replaceQuote(before:string,note:string,selection:QuoteLink,next:Citation,path=selection.path) {
  const {link}=selection
  const match=inlineFileLinks(before).find(l=>l.start===link.start&&l.end===link.end&&l.href===link.href)
  if(!match||match.destinationStart<0)throw Error('原引用已变化，请重新选择')
  return before.slice(0,match.start)+citationMarkdown(note,path,next)+before.slice(match.end)
}

// Only retain the exact clipboard operation, never an absolute path in the note.
let copied:{root:string; path:string; citation:Citation; text:string}|undefined
export async function copyCitation(root:string,path:string,c:Citation){
  if(!belongsToLibrary(root,path))throw Error('请先将来源放入当前资料库')
  const text=citationMarkdown(root.replace(/[\\/]$/,'')+'/note.md',path,c)
  await navigator.clipboard.writeText(text)
  copied={root,path,citation:c,text}
}
export function pastedCitation(root:string,note:string,text:string){
  if(!copied||copied.text!==text)return
  if(copied.root!==root)throw Error('来源属于其他资料库，请切回原库后引用')
  return citationMarkdown(note,copied.path,copied.citation)
}
export function tableLocator(doc:{format:string; headers:string[]; rows:string[][];rowIds:string[];columnIds:string[]},row:number,col:number):Locator {
  return {kind:'table',rowId:doc.rowIds[row],columnId:doc.columnIds[col],field:doc.headers[col],
    context:doc.format==='longedit-table'?'':citationContext(JSON.stringify([doc.headers,doc.rows[row].map((v,i)=>i===col?null:v)]))}
}
export function jsonValue(text:string,pointer:string) {
  let current=JSON.parse(text)
  const parts=pointer.split('/').slice(1).map(p=>p.replace(/~1/g,'/').replace(/~0/g,'~'))
  const context:string[]=[]
  for(const part of parts){
    if(current===null||typeof current!=='object'||!Object.prototype.hasOwnProperty.call(current,part))return
    if(Array.isArray(current)){
      if(!/^(0|[1-9]\d*)$/.test(part))return
      const child=current[Number(part)]
      const id=child && typeof child==='object' ? ['id','key','uuid'].find(k=>Object.prototype.hasOwnProperty.call(child,k)) : undefined
      if(id && current.filter(item=>item?.[id]===child[id]).length===1)context.push(JSON.stringify([id,child[id]]))
      else context.push(JSON.stringify(child))
    }
    current=current[part]
  }
  if(current!==null && typeof current==='object')return
  return {value:String(current),at:{kind:'json' as const,pointer,context:citationContext(JSON.stringify(context))}}
}
export function paragraphNodes(root:HTMLElement){
  return Array.from(root.querySelectorAll<HTMLElement>('p,li,h1,h2,h3,h4,h5,h6,[data-block="0"]'))
    .filter(el=>!el.closest('pre:not([contenteditable=true]),table')&&!el.querySelector('p,li,h1,h2,h3,h4,h5,h6')&&normalizedText(el.innerText))
}
export function paragraphFrom(node:HTMLElement,selection=''):Citation{
  const text=normalizedText(node.innerText),quote=normalizedText(selection)
  if(!text||quote&&!text.includes(quote))throw Error('请选择同一段落内的文字')
  return {at:{kind:'paragraph',text:citationContext(text),quote},value:quote||text,linkOnly:!quote}
}
