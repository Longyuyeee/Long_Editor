import assert from 'node:assert/strict'
import fs from 'node:fs'

// Stage only the runtime and its current contracts. Published assets and their
// source commit continue to refer to the last public release.
const previous='1.3.16', current='1.3.17'
const read=file=>fs.readFileSync(file,'utf8')
const json=file=>JSON.parse(read(file))
const changes=new Map()
function replace(file,before,after){
 const source=changes.get(file)??read(file)
 assert.equal(source.split(before).length,2,'Unexpected baseline in '+file)
 changes.set(file,source.replace(before,after))
}
const writeJson=(file,value)=>changes.set(file,JSON.stringify(value,null,2)+'\n')
const args=process.argv.slice(2)
assert.ok(!args.length||(args.length===1&&args[0]==='--apply'))
const policy=json('shared/development-version-policy.json')
const community=json('shared/v1-community-release-policy.json')
assert.equal(policy.developmentTargetVersion,current)
assert.equal(policy.publicVersion,previous)
assert.equal(policy.runtimeBaseVersion,previous)
assert.equal(community.appVersion,previous)
assert.equal(community.gates.githubReleasePublished,true)
assert.equal(community.candidate.artifactSourceCommit,policy.publicTagCommit)

for(const file of ['package.json','src-tauri/tauri.conf.json']){
 replace(file,'"version": "1.3.16"','"version": "1.3.17"')
}
const lock=json('package-lock.json')
assert.equal(lock.version,previous)
assert.equal(lock.packages[''].version,previous)
lock.version=lock.packages[''].version=current
writeJson('package-lock.json',lock)
replace('src-tauri/Cargo.toml','version = "1.3.16"','version = "1.3.17"')
const eol=read('src-tauri/Cargo.lock').includes('\r\n')?'\r\n':'\n'
const crate='name = "tauri-app"'+eol+'version = "'
replace('src-tauri/Cargo.lock',crate+previous+'"',crate+current+'"')

const list=read('scripts/apply-post-v116-m5-5-v1017-atomic-version-transition.mjs').match(/const activeSharedFiles = \[([\s\S]*?)\]/)[1]
const contracts=new Set([...list.matchAll(/'(shared\/[^']+)'/g)].map(match=>match[1]))
assert.equal(contracts.size,37)
for(const file of contracts){
 assert.equal(json(file).appVersion,previous,file)
 replace(file,'"appVersion": "1.3.16"','"appVersion": "1.3.17"')
}
replace('shared/p1-final-capability-closure.json','V1.3.16-UNSIGNED-PATCH-RELEASE','V1.3.17-UNSIGNED-PATCH-RELEASE')
writeJson('shared/development-version-policy.json',{
 ...policy,runtimeBaseVersion:current,currentStage:'M8-230-v1.3.17-reference-folder-candidate',
 binaryVersionTransition:'v1.3.17-quality-gate-pending',displayLabel:'v1.3.17 链接与文件夹候选 · 当前公开 v1.3.16',
 activeSlice:{id:'v1.3.17-reference-folder',status:'candidate-validation-pending',document:'docs/Foundation_Deepening_Roadmap_1_3_17_2026-11-19.md'},
})
writeJson('shared/v1-community-release-policy.json',{
 ...community,appVersion:current,releaseCandidate:false,generatedAt:'2026-12-15',
 currentStatus:'v1.3.17-community-release-quality-gate-pending',
 gates:Object.fromEntries(Object.keys(community.gates).map(key=>[key,false])),
 patchValidation:{...community.patchValidation,previousPublicVersion:previous,previousEvidenceInheritedAsCurrent:false,
  fullInstalledLifecycleRerun:false,managedUpdaterUpgradePath:'1.3.16-to-1.3.17-pending',scope:'reference-folder'},
 targetRelease:{...community.targetRelease,tag:'v1.3.17',url:community.targetRelease.url.replace(/v1\.3\.16$/,'v1.3.17')},
 candidate:null,release:null,
 releaseWarnings:[...new Set([...community.releaseWarnings,'v1.3.16-to-v1.3.17-managed-update-observation-pending'])],
 nextAction:'validate-and-build-v1.3.17-installers',
})
assert.equal(changes.size,44)
if(args.length)for(const [file,source]of changes)fs.writeFileSync(file,source)
console.log((args.length?'Applied':'Dry run')+' '+changes.size+' runtime files, public version '+policy.publicVersion)
