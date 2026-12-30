import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { assertLinkSourceInput } from './installed-v1-3-14-evidence.mjs'

export const referenceFolderChecks = [
  'native-cancel', 'native-open-folder', 'replace-single-reference',
  'dirty-folder-switch-blocked', 'preserve-definition-on-second-save', 'restore-original-tabs',
]
export const referenceSource = '初稿 [旧方案][方案]。\n复核 [新方案][方案]。\n\n[方案]: <首版 方案.md#预算> "评审记录"\n'
export const referenceResult = referenceSource.replace('[新方案][方案]', '[新方案](new.md#%E9%A2%84%E7%AE%97 "评审记录")')
export const referenceBytes = text => Buffer.from('\uFEFF' + text.replaceAll('\n','\r\n'))
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')

export function validateInstalledReferenceFolder(report, manifest) {
  assert.ok(['1.3.17', '1.4.0', '1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(manifest.appVersion))
  for (const key of ['appVersion','sourceCommit']) assert.equal(report[key], manifest[key])
  assert.match(report.sourceCommit, /^[a-f0-9]{40}$/)
  assert.equal(report.installerSha256, manifest.artifacts.find(a=>a.target==='nsis')?.sha256)
  for (const key of ['installerSha256','executableSha256']) assert.match(report[key], /^[a-f0-9]{64}$/)
  assert.match(report.harnessSourceCommit, /^[a-f0-9]{40}$/)
  assert.equal(report.status, 'passed')
  assert.equal(report.nativeBridgeMocked, false)
  assert.equal(report.sourceUserContentIncluded, false)
  assert.deepEqual(report.checks, referenceFolderChecks.map(id=>({id,status:'passed'})))
  assert.deepEqual(report.dialogs, ['cancelled','selected','selected'].map(action=>({
    status:action+'-real-native-dialog',dialogClosed:true,title:'打开文件夹作为资料库',
  })))
  const saved = digest(referenceBytes(referenceResult))
  assert.deepEqual(report.diskHashes, [digest(referenceBytes(referenceSource)),saved,saved])
  if (manifest.appVersion === '1.5.5') {
    assert.deepEqual(report.repeatedSave, { cleanClickPreservedFile:true, explicitBomWrite:true })
  }
  assertLinkSourceInput(report.inputTrace)
}
