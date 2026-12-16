import { access, copyFile, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const categories = {
  '文件管理': {
    rename:'批量重命名',transfer:'复制到',trash:'回收站',operations:'最近操作',
    recovery:'核对移动位置',archive:'归档预检',archived:'归档结果',external:'导入未完成',
  },
  '保护草稿': {conflict:'保存冲突',versions:'历史版本',history:'历史差异与恢复'},
  '恢复操作': {retry:'页面出错后的恢复选项'},
  '导入与导出': {backup:'备份资料',restore:'恢复资料',session:'导出工作现场',bundle:'打包项目',delivery:'导出文档'},
  '写作与整理': {templates:'管理模板',create:'套用模板',import:'导入模板',collections:'导出集合',tags:'整理文内标签'},
  '结构化文件': {matches:'查找结果',replace:'替换预览',structured:'检查修改',rule:'录入规则',
    fill:'填充选区',issues:'检查数据',check:'检查工作簿录入'},
}

export async function createSubviewGallery(directory, cases, nativeDir=process.env.LONGEDIT_SUBVIEW_CAPTURES) {
  const template=await readFile(new URL('../docs/design/v1.4.0/workspace-design/index.html',import.meta.url),'utf8')
  const sections={...categories}
  if(nativeDir){
    const desktop={'file-markers':'文件显示样式','sheet-layout':'页面设置','sheet-print':'打印选项',
      'sheet-header':'页眉页脚','git-options':'资料库 Git 设置','backup-export':'资料内容备份','backup-restore':'从备份恢复'}
    for(const key of Object.keys(desktop)){
      for(const layout of ['island','folio','studio']){
        const name=key+'-'+layout+'-920.png'
        await copyFile(path.join(nativeDir,name),path.join(directory,name))
      }
    }
    sections['桌面程序实拍']=desktop
  }
  const groups=Object.entries(sections).map(([title,entries])=>{
    const items=Object.entries(entries).map(([key,label])=>'<option value="'+key+'">'+label+'</option>')
    return '<optgroup label="'+title+'">'+items.join('')+'</optgroup>'
  })
  const keys=Object.values(sections).flatMap(Object.keys)
  if(cases && cases.some(key=>!keys.includes(key)))throw Error('New test surface needs a name in the gallery')
  for(const key of keys){
    for(const layout of ['island','folio','studio'])await access(path.join(directory,key+'-'+layout+'-920.png'))
  }
  const html=template
    .replace(/(<select[^>]*id="view">)[\s\S]*?<\/select>/,'$1'+groups.join('\n')+'</select>')
    .replace(/<button data-id="1440"[^>]*>[^<]*<\/button>/,'')
    .replaceAll('library-island-1440.png','rename-island-920.png')
    .replace("size='1440'","size='920'").replace("['1440','920']","['920']")
    .replace('Long编辑 · 工作空间对比','Long编辑 · 弹窗对比')
    .replace('界面实拍','弹窗与子界面')
    .replace(/<footer><span>.*?<\/span>/,'<footer><span>实际组件使用示例数据渲染，切换布局即可对照。点击图片查看原图。</span>')
  await writeFile(path.join(directory,'index.html'),html)
}
