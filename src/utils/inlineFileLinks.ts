import {Lexer, type Token} from 'marked'
import {localMarkdownLink} from './localMarkdownLinks.ts'

interface ReferenceUse { raw:string; label:string; key:string; title:string }
export interface InlineFileLink {
 href:string; start:number; end:number; destinationStart:number; destinationEnd:number
 reference?:ReferenceUse
}
// Keep rendered order. A reference owns only its use, never the shared definition.
export function inlineFileLinks(content:string):InlineFileLink[]{
 const normalized=content.replace(/\r\n?/g,'\n'),offsets:number[]=[]
 for(let i=0;i<content.length;i++){offsets.push(i);if(content[i]==='\r'&&content[i+1]==='\n')i++}offsets.push(content.length)
 const front=normalized.match(/^(?:\uFEFF)?(---|\+\+\+)\n[\s\S]*?\n(?:\1|\.\.\.)[ \t]*(?:\n|$)/)
 const text=front?front[0].replace(/[^\n]/g,' ')+normalized.slice(front[0].length):normalized,links:InlineFileLink[]=[]
 const walk=(tokens:Token[],parent:string,base:number)=>{
  let cursor=0
  for(const token of tokens){
   const at=parent.indexOf(token.raw,cursor),start=base<0||at<0?-1:base+at
   if(at>=0)cursor=at+token.raw.length
   if(token.type==='link'){
    const item:InlineFileLink={href:token.href,start:start<0?-1:offsets[start],end:start<0?-1:offsets[start+token.raw.length],destinationStart:-1,destinationEnd:-1}
    const close=labelEnd(token.raw)
    const span=inlineDestination(token.raw,close)
    if(start>=0&&span){item.destinationStart=offsets[start+span[0]];item.destinationEnd=offsets[start+span[1]]}
    else if(start>=0&&close>0){
     const suffix=token.raw.slice(close+1),label=token.raw.slice(1,close)
     // Marked has already resolved the label, including case folding, title and
     // the first matching definition. Autolinks and malformed inline links stay read-only.
     if(!suffix||suffix.startsWith('[')&&suffix.endsWith(']')){
      item.reference={raw:token.raw,label,key:suffix.slice(1,-1)||label,title:token.title||''}
     }
    }
    links.push(item);continue
   }
   if(token.type==='list')walk(token.items as Token[],token.raw,start)
   else if('tokens'in token&&Array.isArray(token.tokens))walk(token.tokens,token.raw,start)
  }
 }
 try{walk(Lexer.lex(text),text,0)}catch{return []}
 return links
}
function labelEnd(raw:string){
 if(raw[0]!=='[')return -1
 let level=0,close=-1
 for(let i=0;i<raw.length;i++){if(raw[i]==='\\'){i++;continue}if(raw[i]==='[')level++;if(raw[i]===']'&&--level===0){close=i;break}}
 return close
}
function inlineDestination(raw:string,close:number):[number,number]|undefined{
 if(close<0||raw[close+1]!=='(')return
 let start=close+2;while(/\s/.test(raw[start]||'')&&start<raw.length)start++
 if(raw[start]==='<'){let end=start+1;for(;end<raw.length;end++){if(raw[end]==='\\'){end++;continue}if(raw[end]==='>')return[start+1,end]}return}
 let depth=0,end=start
 for(;end<raw.length;end++){const c=raw[end];if(c==='\\'){end++;continue}if(c==='(')depth++;else if(c===')'){if(!depth)break;depth--}else if(/\s/.test(c)&&depth===0)break}
 if(end>start&&end<raw.length)return[start,end]
}
export function editableFileLink(link:InlineFileLink,path:string){
 return (link.destinationStart>=0||!!link.reference)&&!link.href.startsWith('#')&&Boolean(localMarkdownLink(path,link.href)?.path)
}
export function replaceInlineDestination(before:string,link:InlineFileLink,destination:string){
 const current=inlineFileLinks(before).find(item=>item.start===link.start&&item.end===link.end&&item.href===link.href)
 if(!current||current.reference?.raw!==link.reference?.raw||current.reference?.title!==link.reference?.title)throw Error('原链接已变化，未修改正文')
 if(current.reference){
  const {label,title}=current.reference
  const quoted=title?' "'+title.replace(/["\\]/g,'\\$&')+'"':''
  const replacement='['+label+']('+destination+quoted+')'
  return before.slice(0,current.start)+replacement+before.slice(current.end)
 }
 if(current.destinationStart<0)throw Error('原链接已变化，未修改正文')
 return before.slice(0,current.destinationStart)+destination+before.slice(current.destinationEnd)
}
export function relativeFileDestination(source:string,target:string,fragment=''){
 const clean=(p:string)=>p.replace(/\\/g,'/').replace(/^\/\/\?\/UNC\//i,'//').replace(/^\/\/\?\//,'')
 const from=clean(source).split('/').slice(0,-1),to=clean(target).split('/')
 let common=0;while(common<from.length&&common<to.length&&from[common].toLowerCase()===to[common].toLowerCase())common++
 if(!common)throw Error('请选择当前资料库内的文件')
 // Parentheses are valid filename characters but can terminate a Markdown destination.
 const encode=(part:string)=>encodeURIComponent(part).replace(/\(/g,'%28').replace(/\)/g,'%29')
 const relative=[...from.slice(common).map(()=>'..'),...to.slice(common)].map(encode).join('/')
 return relative+(fragment?'#'+encode(fragment):'')
}

// Decode text only at local link destinations, never in examples or in the
// document passed back to the editor. Keep URL delimiters and controls escaped.
export function readableMarkdownLinks(text: string) {
 if (!text.includes('%')) return text
 const parts: string[] = []
 let pos = 0
 for (const { destinationStart:start, destinationEnd:end } of inlineFileLinks(text)) {
  if (start < pos || end <= start) continue
  const href = text.slice(start, end)
  if (!href.includes('%') || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(href)) continue
  try {
   const decoded = decodeURI(href)
   if (/[\x00-\x1f\x7f]/.test(decoded)) continue
   parts.push(text.slice(pos, start), decoded)
   pos = end
  } catch { /* Keep malformed escape sequences visible verbatim. */ }
 }
 return parts.join('') + text.slice(pos)
}
