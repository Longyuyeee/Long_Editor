import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tabLabels, rememberTabSearch, resumeTabSearch } from '../src/utils/tabIdentity.ts'

test('disambiguate names with extensions then the shortest parent, without changing order', () => {
  const paths = ['华东/交接/方案.md', '华南/交接/方案.md', '备案/方案.md', '华南/方案.pdf', '首页.md']
  const tabs = paths.map(path => ({ path, id: path, title: path.split('/').at(-1).split('.')[0] }))
  const labels = tabLabels(tabs)
  assert.deepEqual(tabs.map(t => labels.get(t.id).label), ['方案.md · 华东/交接', '方案.md · 华南/交接', '方案.md · 备案', '方案.pdf', '首页'])
  assert.deepEqual(tabs.map(t => t.path), paths)
})
test('lookups are scoped to a tab, library, path and revision and can be closed', () => {
  const tab = { path: '华东/方案.md', content: '金额' }
  rememberTabSearch(tab, '库', '金额', 2)
  assert.equal(resumeTabSearch(tab, '库').searchIndex, '2')
  assert.deepEqual(resumeTabSearch(tab, '另一库'), {})
  assert.deepEqual(resumeTabSearch({ ...tab }, '库'), {})
  tab.content = '改价'
  assert.deepEqual(resumeTabSearch(tab, '库'), {})
  rememberTabSearch(tab, '库', '改价', 1)
  rememberTabSearch(tab, '库', '', 0)
  assert.deepEqual(resumeTabSearch(tab, '库'), {})
})
