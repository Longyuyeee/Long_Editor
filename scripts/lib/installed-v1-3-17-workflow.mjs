import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { nativeUserInput } from './v118-native-user-input.mjs'
import { installedMarkdownValueExpression as markdown } from './installed-markdown-observation.mjs'
import { linkSourceLibrarySelector, linkSourcePathKey, recordLinkSourceInput } from './installed-v1-3-14-workflow.mjs'
import { referenceSource, referenceResult, referenceBytes, digest, validateInstalledReferenceFolder } from './installed-v1-3-17-evidence.mjs'

export async function verifyRepeatedReferenceSave({ui, evaluate, source, textIs, disk}) {
  const button = '[data-testid=library-explicit-save]'
  const clean = 'document.querySelector(".document-save-state")?.textContent.trim()==="已保存"'
  const notice = text => `[...document.querySelectorAll('.n-message')].some(e=>e.textContent.includes(${JSON.stringify(text)}))`
  const saved = notice('评审.md · 已安全保存')
  await ui.waitFor('!' + saved, 'previous notice dismissed')
  await ui.click(button)
  await ui.waitFor(saved + '&&' + clean, 'first successful save')
  await textIs(referenceResult)
  await disk(referenceResult)

  // An ordinary clean save must not write, create history or claim a fresh save.
  await ui.waitFor('!' + saved, 'first notice dismissed')
  const stat = () => fs.stat(source, {bigint:true})
  const before = await stat()
  const clicks = 'window.__v1314Trace.filter(e=>e.type==="click"&&e.trusted).length'
  const count = await evaluate(clicks)
  await ui.click(button)
  await ui.waitFor(clicks + '===' + (count + 1), 'second trusted save click')
  await textIs(referenceResult)
  const unchanged = async () => {
    assert.ok(await evaluate(clean + '&&!' + saved))
    assert.deepEqual(await fs.readFile(source),referenceBytes(referenceResult))
    const after = await stat()
    assert.equal(after.mtimeNs,before.mtimeNs)
    assert.equal(after.ino,before.ino)
  }
  await unchanged()

  // Also require a second real write through the explicit encoding policy.
  const option = label => `[...document.querySelectorAll('.n-dropdown-option-body__label')].find(e=>e.getClientRects().length&&e.textContent.trim()===${JSON.stringify(label)})`
  await ui.click('[data-testid=library-document-menu]')
  await ui.clickText('.document-menu-content button','编码与换行')
  await ui.hoverTarget(option('转换保存为'))
  await ui.waitFor('!!' + option('UTF-8 BOM'), 'explicit encoding choice')
  await unchanged()
  const converted = notice('评审.md · 已转换保存为 UTF-8 BOM')
  assert.ok(!await evaluate(converted))
  await ui.clickTarget(option('UTF-8 BOM'))
  await ui.waitFor(converted + '&&' + clean, 'second successful write with original encoding')
  await textIs(referenceResult)
  await disk(referenceResult)
  assert.notEqual((await stat()).mtimeNs,before.mtimeNs)
  return { cleanClickPreservedFile:true, explicitBomWrite:true }
}

// Runs only on the disposable installed Windows runner. The native chooser is
// driven by the same process- and fixture-scoped helper as the session tests.
export async function runInstalledV1317ReferenceFolderWorkflow({send,evaluate,navigate,library,output,sourceCommit,installerSha256,appVersion,installedExecutable}) {
  for(const [key,value] of Object.entries({GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',RUNNER_OS:'Windows',LONGEDIT_R5I_DISPOSABLE:'1'})) assert.equal(process.env[key],value)
  assert.ok(['1.3.17', '1.4.0', '1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(appVersion))
  assert.equal(linkSourcePathKey(path.resolve(library)),'c:/longeditr5ilibrary')
  const ui=nativeUserInput({send,evaluate},{timeoutMs:45000})
  const scope=path.join(library,'v1317-'+randomUUID()),folder=path.join(scope,'项目 资料'),other=path.join(scope,'另一份资料')
  const source=path.join(folder,'评审.md'),target=path.join(folder,'new.md')
  const chooser=fileURLToPath(new URL('../select-hosted-session-file.ps1',import.meta.url))
  const store="document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')"
  const report={appVersion,sourceCommit,installerSha256,harnessSourceCommit:process.env.GITHUB_SHA,
    executableSha256:digest(await fs.readFile(installedExecutable)),nativeBridgeMocked:false,
    sourceUserContentIncluded:false,status:'running',dialogs:[],checks:[],diskHashes:[]}
  const passed=id=>report.checks.push({id,status:'passed'})
  const q=JSON.stringify
  const sameLibrary=dir=>'('+linkSourcePathKey.toString()+')('+store+'.libraryPath)==='+q(linkSourcePathKey(dir))
  const settled='document.querySelector(".library-mode")?.getAttribute("aria-busy")==="false"'
  const option=label=>"[...document.querySelectorAll('.n-dropdown-option-body__label')].find(e=>e.getClientRects().length&&e.textContent.trim()==="+q(label)+")"
  const textIs=value=>ui.waitFor(markdown+'==='+q(value),'complete Markdown source')
  const disk=async text=>{
    const actual=await fs.readFile(source)
    assert.deepEqual(actual,referenceBytes(text))
    report.diskHashes.push(digest(actual))
  }
  const choose=async(dir,cancel=false)=>{
    await ui.click('.library-picker')
    const receipt=path.join(output,'v1317-picker-'+report.dialogs.length+'.json')
    const child=spawn('powershell.exe',['-NoProfile','-File',chooser,'-Executable',installedExecutable,
      '-Title','打开文件夹作为资料库','-SelectedPath',dir,'-OwnerRoot',scope,'-Report',receipt,
      '-SelectDirectory',...(cancel?['-Cancel']:[])],{windowsHide:true,stdio:'inherit'})
    const done=once(child,'exit',{signal:AbortSignal.timeout(75000)})
    done.catch(()=>{})
    try {
      await ui.clickTarget(option('打开文件夹…'))
      assert.equal((await done)[0],0)
      const {status,title,dialogClosed}=JSON.parse(await fs.readFile(receipt,'utf8'))
      report.dialogs.push({status,title,dialogClosed})
      await ui.waitFor(settled,'native folder selection finished')
    } finally {
      if(child.exitCode===null&&child.signalCode===null)child.kill()
    }
  }
  try {
    await fs.mkdir(folder,{recursive:true})
    await fs.mkdir(other)
    await fs.writeFile(path.join(scope,'.v119-installed-owner'),'owned v1317 fixture')
    await fs.writeFile(source,referenceBytes(referenceSource))
    await fs.writeFile(target,'# 预算\n')
    await navigate('#/library',linkSourceLibrarySelector,'open folder from library')
    await ui.waitFor(sameLibrary(library),'initial installed library')
    await evaluate('('+recordLinkSourceInput.toString()+')()')
    const snapshot="("+store+".tabs.map(t=>[t.id,t.pinned===true,t.isDirty===true]))"
    const prior=await evaluate(snapshot),active=await evaluate(store+'.activeTabId')
    const name=await evaluate(store+'.currentLibraryName')
    assert.ok(prior.every(t=>!t[2]),'original workspace must have no outstanding edits')
    await choose(folder,true)
    assert.ok(await evaluate(sameLibrary(library)))
    assert.deepEqual(await evaluate(snapshot),prior)
    passed('native-cancel')
    await choose(folder)
    await ui.waitFor(sameLibrary(folder),'selected library')
    await ui.clickText('.library-file-tree span','评审.md')
    await textIs(referenceSource)
    passed('native-open-folder')
    await ui.clickTarget("[...document.querySelectorAll('#vditor-lib [data-type=link-ref]')].find(e=>e.getClientRects().length&&e.textContent.includes('新方案'))",'right')
    await ui.clickTarget(option('更换文件目标…'))
    await ui.click('.inline-link-repair-dialog .n-base-selection')
    await ui.clickText('.n-base-select-option strong','new.md')
    await ui.click('[data-testid=inline-link-repair-apply]')
    await textIs(referenceResult)
    await ui.key('z','KeyZ',90,2)
    await textIs(referenceSource)
    await ui.key('y','KeyY',89,2)
    await textIs(referenceResult)
    passed('replace-single-reference')
    await choose(other)
    assert.ok(await evaluate(sameLibrary(folder)+'&&'+store+'.tabs.some(t=>t.isDirty)'))
    await textIs(referenceResult)
    await disk(referenceSource)
    passed('dirty-folder-switch-blocked')
    if (appVersion === '1.5.5') {
      report.repeatedSave = await verifyRepeatedReferenceSave({ui,evaluate,source,textIs,disk})
    } else {
      const saved="[...document.querySelectorAll('.n-message')].some(e=>e.textContent.includes('已安全保存'))"
      for(let i=0;i<2;i++){
        await ui.waitFor('!'+saved,'previous notice dismissed')
        await ui.click('[data-testid=library-explicit-save]')
        await ui.waitFor(saved,'new successful save')
        await textIs(referenceResult)
        await disk(referenceResult)
      }
    }
    assert.equal(await fs.readFile(target,'utf8'),'# 预算\n')
    passed('preserve-definition-on-second-save')
    await ui.click('.library-picker')
    await ui.clickTarget(option(name))
    await ui.waitFor(sameLibrary(library)+'&&'+settled,'original library')
    assert.deepEqual(await evaluate(snapshot),prior)
    assert.equal(await evaluate(store+'.activeTabId'),active)
    passed('restore-original-tabs')
    report.inputTrace=await evaluate('window.__v1314Trace')
    report.status='passed'
    validateInstalledReferenceFolder(report,{appVersion,sourceCommit,artifacts:[{target:'nsis',sha256:installerSha256}]})
  } catch(error) {
    report.status='failed'
    throw error
  } finally {
    await fs.writeFile(path.join(output,'installed-v1317-folder-workflow.json'),JSON.stringify(report,null,2)+'\n')
  }
}
