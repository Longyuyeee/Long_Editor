import assert from 'node:assert/strict'
import {test} from 'node:test'
import {releaseAtLeast} from './lib/release-version.mjs'
import fs from 'node:fs'
import {verifiedReadyTransitions} from './lib/verified-release-transition.mjs'
test('installer capability expectations survive minor and major transitions',()=>{
 for(const actual of ['1.2.37','1.2.45','1.3.0','1.3.1','2.0.0'])assert.equal(releaseAtLeast(actual,'1.2.37'),true,actual)
 for(const actual of ['1.2.36','1.1.99','0.9.99'])assert.equal(releaseAtLeast(actual,'1.2.37'),false,actual)
 for(const actual of ['','1.3','preview'])assert.throws(()=>releaseAtLeast(actual,'1.2.37'))
})

test('a release-ready label alone cannot extend the approved patch transitions',()=>{
 const current={binaryVersionTransition:'v1.5.5-release-ready',publicVersion:'1.5.4',publicTag:'v1.5.4',
  runtimeBaseVersion:'1.5.5',developmentTargetVersion:'1.5.5'}
 for(const binaryVersionTransition of ['v1.5.5-quality-gate-pending','v1.5.5-public-release-published','v1.5.6-release-ready']){
  assert.deepEqual(verifiedReadyTransitions({...current,binaryVersionTransition},assert.fail),[])
 }
 assert.throws(()=>verifiedReadyTransitions({...current,publicVersion:'1.5.5'}),{code:'ERR_ASSERTION'})
 assert.throws(()=>verifiedReadyTransitions(current,()=>{throw Error('missing evidence')}),/missing evidence/)
})

test('the 1.5.5 install review rejects a mismatched installer, review, incomplete gates or missing runtime evidence',()=>{
 const json=file=>JSON.parse(fs.readFileSync(file,'utf8'))
 const manifest=json('docs/evidence/v1.5.5-release/artifact-manifest.json')
 const receipt=json('docs/evidence/v1-5-5-candidate-lifecycle/installer-build-receipt.json')
 const current={binaryVersionTransition:'v1.5.5-release-ready',publicVersion:'1.5.4',publicTag:'v1.5.4',
  runtimeBaseVersion:'1.5.5',developmentTargetVersion:'1.5.5',publicTagCommit:receipt.previousSourceCommit}
 const gates=Object.fromEntries(['frontendBuildPassed','rustLockedCheckPassed','productionDependencyAuditPassed',
  'msiBuilt','nsisBuilt','artifactHashesVerified','localRuntimeSmokePassed','installedLifecyclePassed','qualityGatePassed'].map(k=>[k,true]))
 const policy={appVersion:'1.5.5',releaseCandidate:true,currentStatus:'v1.5.5-community-release-ready-to-publish',
  gates:{...gates,githubReleasePublished:false},patchValidation:{fullInstalledLifecycleRerun:true},
  candidate:{artifactSourceCommit:manifest.sourceCommit,artifactBuildRunId:manifest.artifactBuildRunId,
   hostedInstalledLifecycleRunId:manifest.hostedRunId,artifacts:manifest.artifacts}}
 // Replay the pre-publication state even after the live policy advances.
 const read=file=>{
  if(file==='shared/v1-community-release-policy.json')return Buffer.from(JSON.stringify(policy))
  if(file==='docs/evidence/v1.5.5-release/artifact-manifest.json')return Buffer.from(JSON.stringify({...manifest,
   status:'hosted-lifecycle-and-installed-workflows-passed-ready-to-publish',releasePublished:false}))
  return fs.readFileSync(file)
 }
 assert.deepEqual(verifiedReadyTransitions(current,read),[current.binaryVersionTransition])
 for(const mutate of [
  p=>{p.candidate.artifacts[0].sha256='0'.repeat(64)},p=>{p.candidate.hostedInstalledLifecycleRunId++},
  p=>{p.gates.qualityGatePassed=false},p=>{p.gates.githubReleasePublished=true},
 ]){
  const changed=structuredClone(policy);mutate(changed)
  assert.throws(()=>verifiedReadyTransitions(current,file=>file==='shared/v1-community-release-policy.json'
   ? Buffer.from(JSON.stringify(changed)):read(file)),{code:'ERR_ASSERTION'})
 }
 assert.throws(()=>verifiedReadyTransitions(current,file=>{
  if(file===manifest.backendRegression.path)throw Error('missing backend proof')
  return read(file)
 }),/missing backend proof/)
})
