// Extend the small checked-in gallery only in the isolated screenshot directory.
// Some file viewers include absolute paths to the temporary test library.
import { access, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const groups = {
  '资料库和工具': {
    'sidebar-quick': '最近打开', 'sidebar-collections': '智能集合',
    'sidebar-outline': '文档大纲', 'sidebar-history': '历史版本',
    inbox: '收集箱', releasecapabilities: '格式与功能',
  },
  '文本与数据': {
    texteditor: '文本编辑', yamleditor: 'YAML', tomleditor: 'TOML', xmleditor: 'XML',
    logviewer: '日志查看', table: '表格',
  },
  '图形和媒体': {canvas: '画布', drawioeditor: '流程图', mediaviewer: '图片查看'},
  '文档和演示': {
    docxeditor: 'Word 文档', odtreader: 'ODT 文档', odfreader: 'ODP 演示',
    pptxreader: 'PPTX 演示', externaloffice: 'WPS 文件', legacyoffice: '旧版 Office', pdf: 'PDF 阅读',
  },
}

export async function createDesignGallery(directory) {
  const template = await readFile(new URL('../docs/design/v1.4.0/workspace-design/index.html', import.meta.url), 'utf8')
  const options = Object.entries(groups).map(([heading, items]) =>
    '<optgroup label="' + heading + '">' +
    Object.entries(items).map(([id, label]) => '<option value="' + id + '">' + label + '</option>').join('') +
    '</optgroup>').join('\n')
  const html = template.replace('<!-- additional-captures -->', options)
  for (const [, key] of html.matchAll(/<option value="([^"]+)"/g)) {
    for (const layout of ['island', 'folio', 'studio']) {
      for (const width of key === 'same' ? [''] : ['-1440', '-920']) {
        await access(path.join(directory, key + '-' + layout + width + '.png'))
      }
    }
  }
  await writeFile(path.join(directory, 'index.html'), html)
}
