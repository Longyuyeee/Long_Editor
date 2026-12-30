import test from 'node:test'
import assert from 'node:assert/strict'
import DiffMatchPatch from 'diff-match-patch'
import { projectMarkdownEdit } from '../src/utils/markdownSourceSave.ts'
import { readableMarkdownLinks } from '../src/utils/inlineFileLinks.ts'
import { tabCloseLabel, tabLabels } from '../src/utils/tabIdentity.ts'

const differ = new DiffMatchPatch()
const raw = '# 说明\r\n\r\n第一行  \r\n第二行\r\n\r\n[说明][ref]\r\n\r\n[ref]: ./manual.md "参会人员必读"\r\n\r\n<!-- 内部备注 -->\r\n\r\n末行\r\n'
const display = '# 说明\n\n第一行第二行\n\n[说明][ref]\n\n[ref]: ./manual.md\n<!-- 内部备注 -->\n\n末行\n'

test('unchanged rendered text returns the original bytes including CRLF and definition title', () => {
  assert.equal(projectMarkdownEdit({raw, display}, display, differ), raw)
})

test('append after a reference reflow retains untouched paragraphs, definition location and title', () => {
  const value = display.replace('[ref]: ./manual.md\n', '').replace('末行\n', '末行补字\n\n[ref]: ./manual.md\n')
  assert.equal(projectMarkdownEdit({raw, display}, value, differ), raw.replaceAll('\r\n', '\n').replace('末行', '末行补字'))
})

test('heading changes do not insert a blank line before trailing reference definitions', () => {
  const original = '# 交通\n\n入口  \n左侧\n\n[条款][ref]\n\n[ref]: ./01.md "重要文档"\n'
  const before = '# 交通\n\n入口\n左侧\n\n[条款][ref]\n\n[ref]: ./01.md\n'
  const after = before.replace('交通', '交通 站台').replace('\n\n[ref]:', '\n\n\n[ref]:')
  assert.equal(projectMarkdownEdit({ raw: original, display: before }, after, differ), original.replace('交通', '交通 站台'))
})

test('edits on each side of a normalized break preserve the break and independent changes', () => {
  const value = display.replace('第一行', '上午第一行').replace('末行', '不同内容')
  assert.equal(projectMarkdownEdit({raw, display}, value, differ), raw.replaceAll('\r\n', '\n').replace('第一行', '上午第一行').replace('末行', '不同内容'))
})

test('ambiguous deletion crossing collapsed content requires a review', () => {
  assert.equal(projectMarkdownEdit({raw, display}, display.replace('第一行第二行', '替换段落'), differ), undefined)
})

test('preview decodes local labels only, excluding inline code, fenced code and remote addresses', () => {
  const unchanged = '\n\n\x60[原样](a%20b)\x60\n\n~~~\n[原样](a%20b)\n~~~\n\n[外部](https://example.org/a%20b)\n\n[无效](%xx)'
  assert.equal(readableMarkdownLinks('[A](01%20%E5%AE%89%E6%8E%92.md)' + unchanged), '[A](01 安排.md)' + unchanged)
})

test('narrow duplicate tabs keep the distinguishing part, picker keeps full names', () => {
  const tabs = ['方案一', '方案二'].map(id => ({id, title:'分工', path:id + '/分工.md'}))
  const labels = [...tabLabels(tabs).values()]
  assert.deepEqual(labels.map(item => item.shortParent), ['一', '二'])
  assert.deepEqual(labels.map(item => item.label), ['分工 · 方案一', '分工 · 方案二'])
})

test('batch close identifies two same-name drafts even under identically named folders', () => {
  const tabs = ['方案一', '方案二'].map(id => ({
    id, path: ['C:', '测试资料库', id, '资料', '清单.md'].join('\\'), title: '清单',
  }))
  const labels = tabLabels(tabs)
  assert.deepEqual(tabs.map(tab => tabCloseLabel(tab.path, labels.get(tab.id).parent)), [
    '方案一 / 资料 / 清单.md', '方案二 / 资料 / 清单.md',
  ])
  assert.equal(tabCloseLabel(tabs[0].path, ''), '清单.md')
})
