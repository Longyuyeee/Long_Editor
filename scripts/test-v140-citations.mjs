import {test} from 'node:test'
import assert from 'node:assert/strict'
import {citationMarkdown,quoteFromLink,replaceQuote,parseCitation,packCitation,jsonValue,tableLocator,copyCitation,pastedCitation,address,paragraphFrom} from '../src/utils/projectCitation.ts'
import {inlineFileLinks} from '../src/utils/inlineFileLinks.ts'

const note='D:/项目/笔记/方案.md',path='D:/项目/角色属性.xlsx'
const c={at:{kind:'workbook',row:8,col:3,sheet:'战士',context:'战士'},value:'120'}
test('portable relative link, readable value and precise cell in a nested note',()=>{
  const md=citationMarkdown(note,path,c)
  assert.match(md,/120 · 角色属性.xlsx \/ 战士 \/ D9/)
  assert.ok(!md.includes('D:'))
  const link=inlineFileLinks(md)[0],hit=quoteFromLink(note,link)
  assert.deepEqual(hit.citation,c)
  assert.equal(hit.path.replaceAll('\\','/'),path)
  assert.equal(address(0,26),'AA1')
  assert.equal(parseCitation('le1-notbase64'),undefined)
  assert.equal(parseCitation(packCitation({...c,at:{...c.at,row:-1}})),undefined)
})
test('one of two identical links updated, stale offsets rejected',()=>{
  const md=citationMarkdown(note,path,c),before=md+'\n\n'+md
  const second=quoteFromLink(note,inlineFileLinks(before)[1])
  const after=replaceQuote(before,note,second,{...c,value:'135'})
  assert.equal(after,md+'\n\n'+citationMarkdown(note,path,{...c,value:'135'}))
  assert.throws(()=>replaceQuote('abc'+before,note,second,c))
  assert.throws(()=>replaceQuote(after,note,second,c))
})
test('JSON array identity and table stable row identity',()=>{
  const a=jsonValue('{"items":[{"id":1,"a/b":120},{"id":2,"a/b":120}]}','/items/0/a~1b')
  const b=jsonValue('{"items":[{"id":2,"a/b":120},{"id":1,"a/b":120}]}','/items/0/a~1b')
  assert.equal(a.value,'120')
  assert.notEqual(a.at.context,b.at.context)
  const doc={format:'longedit-table',headers:['角色'],columnIds:['col1'],rows:[['甲'],['乙']],rowIds:['aa','bb']}
  assert.deepEqual(tableLocator(doc,0,0),tableLocator({...doc,rows:doc.rows.reverse(),rowIds:doc.rowIds.reverse()},1,0))
})
test('copying a value or excerpt does not embed the rest of the record',()=>{
  const csv={format:'csv',headers:['id','points'],columnIds:['a','b'],rows:[['private','120']],rowIds:['r']}
  const at=tableLocator(csv,0,1)
  assert.ok(!at.context.includes('private'))
  assert.notEqual(at.context,tableLocator({...csv,rows:[['other','120']]},0,1).context)
  const json=jsonValue('[{"notes":"private","points":120}]','/0/points')
  assert.ok(!json.at.context.includes('private'))
  assert.ok(!JSON.stringify(paragraphFrom({innerText:'private excerpt'},'excerpt')).includes('private'))
})
test('pasting rebases only matching clipboard data in the same library',async()=>{
  let text=''
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{text=s}},configurable:true})
  await copyCitation('D:/项目',path,c)
  assert.equal(pastedCitation('D:/项目',note,text),citationMarkdown(note,path,c))
  assert.equal(pastedCitation('D:/项目',note,'普通复制'),undefined)
  assert.throws(()=>pastedCitation('D:/其他',note,text))
})
