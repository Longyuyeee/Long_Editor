import { invoke } from './tauriRuntime'
import { dirtyDocumentPaths } from './windowDrafts'
import { sameWorkspacePath } from '../utils/savedCollections'
import { belongsToLibrary } from '../utils/workSessions'
import { citationContext, jsonValue, tableLocator, normalizedText, type Locator, type Citation } from '../utils/projectCitation'
import { findFileFormat } from '../config/fileFormats'

type Lookup = { value:string; at:Locator; draft?:boolean }
type Reading = (path:string, at:Locator)=>Lookup|undefined
const readers = new Set<Reading>()
export function registerCitationReader(read:Reading) {
  readers.add(read)
  return ()=>{readers.delete(read)}
}
export function workbookValue(sheet:string,row:number,col:number,cell:(col:number)=>string,dirty=false):Lookup {
  const context=citationContext(col===0?'':cell(0))
  return {value:cell(col),at:{kind:'workbook',sheet,row,col,context},draft:dirty}
}
export function tableValue(doc:Parameters<typeof tableLocator>[0],at:Extract<Locator,{kind:'table'}>,dirty=false):Lookup|undefined{
  const row=doc.rowIds.indexOf(at.rowId),col=doc.columnIds.indexOf(at.columnId)
  if(row<0||col<0)return
  return {value:doc.rows[row][col],at:tableLocator(doc,row,col),draft:dirty}
}
export function compareCitation(c:Citation,now?:Lookup){
  if(!now||now.at.kind!==c.at.kind)return '位置待确认'
  if('context' in c.at && 'context' in now.at && c.at.context!==now.at.context)return '位置待确认'
  return c.value===now.value?'内容一致':'值已变化'
}
export async function readCitation(root:string,path:string,c:Citation,tab?:{content?:string;isDirty?:boolean}):Promise<Lookup|undefined>{
  if(!belongsToLibrary(root,path))throw Error('来源位于当前资料库外')
  const at=c.at
  for(const read of readers){
    const live=read(path,at)
    if(live)return live
  }
  if(dirtyDocumentPaths().some(p=>sameWorkspacePath(p,path))||tab?.isDirty && tab.content===undefined)throw Error('来源有未保存的修改，请先打开来源核对')
  const args={libraryRoot:root,path}
  if(at.kind==='workbook'){
    const doc=await invoke<{sheets:string[]}>('read_workbook_file',args)
    if(!doc.sheets.includes(at.sheet))return
    const page=await invoke<{rows:{value:string}[][]}>('read_workbook_sheet',{...args,sheet:at.sheet,rowOffset:at.row,rowLimit:1})
    if(!page.rows[0]?.[at.col])return
    return workbookValue(at.sheet,at.row,at.col,col=>page.rows[0][col]?.value||'')
  }
  if(at.kind==='table')return tableValue(await invoke<Parameters<typeof tableLocator>[0]>('read_table_file',args),at)
  const text=tab?.isDirty ? tab.content! : (await invoke<{content:string}>('read_text_document',{...args,formatId:findFileFormat(path)?.id})).content
  if(at.kind==='json'){
    const result=jsonValue(text,at.pointer)
    if(result)return {...result,draft:tab?.isDirty}
    return
  }
  const matches=text.split(/\r?\n\s*\r?\n/).filter(block=>citationContext(normalizedText(block.replace(/^#+\s+/,'').replace(/\*\*|__/g,'')))===at.text)
  if(matches.length===1)return {at,value:c.value,draft:tab?.isDirty}
}
