import { shallowRef } from 'vue'
import { belongsToLibrary } from '../utils/workSessions'
import { sameWorkspacePath } from '../utils/savedCollections'
import { fileStylePathKey } from '../utils/fileDisplayStyles'

export interface SplitView { primary:string; side:string; width:number; reversed:boolean; scroll:number }
export const pendingSplit=shallowRef<{root:string;path:string}|null>(null)
const key=(root:string)=>'longedit.split.v1:'+fileStylePathKey(root)
export function readSplit(root:string):SplitView|undefined{
  try {
    const item=JSON.parse(localStorage.getItem(key(root))||'null')
    if(item&&belongsToLibrary(root,item.primary)&&belongsToLibrary(root,item.side)
      &&item.width>=28&&item.width<=72&&Number.isFinite(item.scroll)&&item.scroll>=0&&typeof item.reversed==='boolean'
      &&/\.(?:md|markdown)$/i.test(item.primary)&&(/\.xlsx$/i.test(item.side)||sameWorkspacePath(item.primary,item.side)))return item
  }catch{}
}
export function persistSplit(root:string,view?:SplitView){
  if(!root)return
  try{
    if(view)localStorage.setItem(key(root),JSON.stringify(view))
    else localStorage.removeItem(key(root))
    window.dispatchEvent(new CustomEvent('longedit:split-changed',{detail:root}))
  }catch{console.warn('分栏布局暂时无法保留')}
}
