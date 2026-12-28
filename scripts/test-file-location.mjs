import {test} from 'node:test'
import assert from 'node:assert/strict'
import {copyLocation, isCopyLocation, locationOptions, locationText} from '../src/utils/fileLocation.ts'

test('copy the actual file name with extension, not the potentially ambiguous tab label', () => {
  const paths = ['\\\\?\\D:\\资料库\\甲\\预算.md', 'D:\\资料库\\乙\\预算.md']
  assert.equal(locationText('copy-file-name', paths, 'D:/资料库'), '预算.md\n预算.md')
  assert.equal(locationText('copy-library-path', paths, 'd:/资料库/'), '甲/预算.md\n乙/预算.md')
  assert.equal(locationText('copy-full-path', paths, ''), 'D:\\资料库\\甲\\预算.md\nD:\\资料库\\乙\\预算.md')
  assert.equal(locationText('copy-file-name', ['D:/资料库/乙/'], ''), '乙')
})

test('network shares, drive roots and POSIX libraries preserve names and casing', () => {
  const path = '\\\\?\\UNC\\Server\\Repo\\Shared\\Week 1\\A.txt'
  assert.equal(locationText('copy-full-path', [path], ''), '\\\\Server\\Repo\\Shared\\Week 1\\A.txt')
  assert.equal(locationText('copy-library-path', [path], '\\\\server\\Repo\\Shared'), 'Week 1/A.txt')
  assert.equal(locationText('copy-library-path', ['D:\\A.txt'], 'D:\\'), 'A.txt')
  assert.equal(locationText('copy-full-path', ['/notes/Foo.md'], '/notes'), '/notes/Foo.md')
})

test('external and mixed selections cannot produce a misleading library path', () => {
  for (const [root, path] of [['C:/库','C:/库二/草稿.md'],['C:/库','C:/库/../私人.md'],['','C:/库/文件.md']]) {
    const paths = ['C:/库/A.md',path]
    assert.deepEqual(locationOptions(paths,root).map(item => item.key), ['copy-file-name','copy-full-path'])
    assert.throws(() => locationText('copy-library-path',paths,root))
  }
  assert.equal(isCopyLocation('file-copy'), false)
  assert.equal(isCopyLocation('toString'), false)
  assert.throws(() => locationText('copy-file-name', ['a\nb'], ''))
})

test('one clipboard operation for a selection, with explicit feedback when denied', async t => {
  const calls = [], messages = []
  const message = {success: s => messages.push(s), error: s => messages.push(s)}
  Object.defineProperty(navigator, 'clipboard', {configurable:true, value: {writeText: async text => calls.push(text)}})
  t.after(() => {delete navigator.clipboard})
  await copyLocation('copy-library-path',['D:/库/甲','D:/库/甲/a.md'],'D:/库',message)
  assert.deepEqual(calls,['甲\n甲/a.md'])
  assert.match(messages[0], /2 项/)
  navigator.clipboard.writeText = async () => {throw Error('denied')}
  await copyLocation('copy-file-name',['D:/库/b.md'],'D:/库',message)
  assert.match(messages[1], /剪贴板/)
})
