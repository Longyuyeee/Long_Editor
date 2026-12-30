import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import {releaseValidationProfile} from './release-validation-profile.mjs'

// Returning to the library can start automatic indexing. Wait for that
// owner to finish, then require our own explicit rebuild and its receipt.
export async function rebuildManagementIndex(inspect,rebuild,pause) {
  for(let attempt=0;attempt<300;attempt++){
    const status=await inspect()
    if(status.state!=='building'){
      assert.ok(['ready','stale','missing'].includes(status.state),'Unexpected prior index state: '+status.state)
      try { return await rebuild() }
      catch(error){
        // The library can acquire ownership between status and command.
        if(error.message!=='知识索引正在构建，请稍后再试')throw error
      }
    }
    await pause(100)
  }
  throw Error('Timed out waiting for exclusive knowledge index rebuild')
}

export function managementMainTarget(targets) {
 const target=targets.find(item=>item.type==='page'&&item.webSocketDebuggerUrl&&/^(?:https?:\/\/tauri\.localhost|tauri:\/\/localhost)(?:\/|$)/.test(item.url||'')&&!item.url.includes('external=1')&&!item.url.includes('quick-note'))
 assert.ok(target,'R5L requires the actual main application WebView, not an external or quick-note window');return target
}
export const managementCollections=entries=>JSON.parse(JSON.stringify(entries)).sort((a,b)=>a.id.localeCompare(b.id))
function assertRoot(config,library,libraryPaths=[library]) {
 assert.equal(config.activeLibraryPath,library);assert.deepEqual(config.libraries?.map(entry=>entry.path),libraryPaths)
 assert.ok(config.savedSearches.every(entry=>libraryPaths.includes(entry.libraryPath)),'all collections must stay in the isolated library')
}
export function assertPreparedManagementFixture(config,library,version) {
 const profile=releaseValidationProfile(version),selected=key=>!profile||profile.currentReportKeys.includes(key)
 const crossProject=['1.1.27','1.1.28', '1.1.29', '1.1.30', '1.1.31', '1.1.32', '1.1.33', '1.1.34', '1.1.35', '1.1.36', '1.1.37', '1.2.0', '1.2.1', '1.2.2', '1.2.3', '1.2.4', '1.2.5', '1.2.6', '1.2.7', '1.2.8', '1.2.9', '1.2.10', '1.2.11', '1.2.12', '1.2.13', '1.2.14', '1.2.15', '1.2.16', '1.2.17', '1.2.18', '1.2.19', '1.2.20', '1.2.21', '1.2.22', '1.2.23', '1.2.24', '1.2.25', '1.2.26', '1.2.27', '1.2.28', '1.2.29', '1.2.30', '1.2.31', '1.2.32', '1.2.33', '1.2.34', '1.2.35', '1.2.36', '1.2.37', '1.2.38', '1.2.39', '1.2.40', '1.2.41', '1.2.42', '1.2.43', '1.2.44', '1.2.45', '1.3.0', '1.3.1', '1.3.2', '1.3.3', '1.3.4', '1.3.5', '1.3.6', '1.3.7', '1.3.8', '1.3.9', '1.3.10', '1.3.11', '1.3.12', '1.3.13', '1.3.14', '1.3.15', '1.3.16', '1.3.17', '1.4.0', '1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(version)&&selected('collectionReuse'),target=crossProject?config.libraries?.[1]?.path:null
 if(crossProject){assert.equal(typeof target,'string');assert.ok(target.startsWith(library+'\\'));assert.match(target.slice(library.length+1).replaceAll('\\','/'),/^000-v1127-reuse-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/目标项目$/)}
 // Opening a folder registers a second library. Returning to the first
 // restores its tabs, but must keep the folder in the management backup.
 const roots = crossProject ? [library,target] : [library]
 if(profile?.currentReportKeys.includes('referenceFolder')){
  const folder=config.libraries?.[roots.length]?.path
  assert.ok(folder?.startsWith(library+'\\'),'missing owned folder from the native chooser')
  assert.match(folder.slice(library.length+1),/^v1317-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\\项目 资料$/)
  roots.push(folder)
 }
 assertRoot(config,library,roots)
 if(crossProject){
  assert.equal(config.savedSearches.length,4)
  const imported=config.savedSearches.filter(entry=>entry.libraryPath===target);assert.equal(imported.length,2)
  const ordinary=imported.find(entry=>entry.name==='二七复用'),graph=imported.find(entry=>entry.name==='二七复用（导入 1）');assert.ok(ordinary&&graph)
  assert.equal(ordinary.query,'预算');assert.deepEqual(ordinary.objectTypes,['markdown']);assert.equal(ordinary.filters?.directory,'项目');assert.equal(ordinary.filters?.tag,'工作');assert.equal(ordinary.filters?.modifiedWithinDays,7)
  assert.equal(graph.query,'__longedit_graph_collection__');assert.deepEqual(graph.objectTypes,[]);assert.equal(graph.graphRoot,'中心.md');assert.equal(graph.graphDepth,2)
  for(const entry of imported){assert.match(entry.id,/^collection-[a-f0-9-]+$/);assert.ok(entry.createdAt>1)}
 }
 else assert.equal(config.savedSearches.length,['1.1.10','1.1.11', '1.1.12', '1.1.13', '1.1.14', '1.1.15', '1.1.16', '1.1.17', '1.1.18', '1.1.19', '1.1.20', '1.1.21', '1.1.22', '1.1.23', '1.1.24', '1.1.25', '1.1.26', '1.1.27', '1.1.28', '1.1.29', '1.1.30', '1.1.31', '1.1.32', '1.1.33', '1.1.34', '1.1.35', '1.1.36', '1.1.37', '1.2.0', '1.2.1', '1.2.2', '1.2.3', '1.2.4', '1.2.5', '1.2.6', '1.2.7', '1.2.8', '1.2.9', '1.2.10', '1.2.11', '1.2.12', '1.2.13', '1.2.14', '1.2.15', '1.2.16', '1.2.17', '1.2.18', '1.2.19', '1.2.20', '1.2.21', '1.2.22', '1.2.23', '1.2.24', '1.2.25', '1.2.26', '1.2.27', '1.2.28', '1.2.29', '1.2.30', '1.2.31', '1.2.32', '1.2.33', '1.2.34', '1.2.35', '1.2.36', '1.2.37', '1.2.38', '1.2.39', '1.2.40', '1.2.41', '1.2.42', '1.2.43', '1.2.44', '1.2.45', '1.3.0', '1.3.1', '1.3.2', '1.3.3', '1.3.4', '1.3.5', '1.3.6', '1.3.7', '1.3.8', '1.3.9', '1.3.10', '1.3.11', '1.3.12', '1.3.13', '1.3.14', '1.3.15', '1.3.16', '1.3.17', '1.4.0', '1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(version)&&selected('tagCollections')?2:1,'retain the legacy marker plus the explicitly created current-version collection')
 const marker=config.savedSearches.find(entry=>entry.id==='r5l-saved-search');assert.ok(marker)
 assert.equal(marker.libraryPath,library)
 assert.equal(marker.name,'R5L Restore Marker');assert.equal(marker.query,'R5L');assert.deepEqual([...marker.objectTypes].sort(),['json','plain-text'])
 if(['1.1.10','1.1.11', '1.1.12', '1.1.13', '1.1.14', '1.1.15', '1.1.16', '1.1.17', '1.1.18', '1.1.19', '1.1.20', '1.1.21', '1.1.22', '1.1.23', '1.1.24', '1.1.25', '1.1.26', '1.1.27', '1.1.28', '1.1.29', '1.1.30', '1.1.31', '1.1.32', '1.1.33', '1.1.34', '1.1.35', '1.1.36', '1.1.37', '1.2.0', '1.2.1', '1.2.2', '1.2.3', '1.2.4', '1.2.5', '1.2.6', '1.2.7', '1.2.8', '1.2.9', '1.2.10', '1.2.11', '1.2.12', '1.2.13', '1.2.14', '1.2.15', '1.2.16', '1.2.17', '1.2.18', '1.2.19', '1.2.20', '1.2.21', '1.2.22', '1.2.23', '1.2.24', '1.2.25', '1.2.26', '1.2.27', '1.2.28', '1.2.29', '1.2.30', '1.2.31', '1.2.32', '1.2.33', '1.2.34', '1.2.35', '1.2.36', '1.2.37', '1.2.38', '1.2.39', '1.2.40', '1.2.41', '1.2.42', '1.2.43', '1.2.44', '1.2.45', '1.3.0', '1.3.1', '1.3.2', '1.3.3', '1.3.4', '1.3.5', '1.3.6', '1.3.7', '1.3.8', '1.3.9', '1.3.10', '1.3.11', '1.3.12', '1.3.13', '1.3.14', '1.3.15', '1.3.16', '1.3.17', '1.4.0', '1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(version)&&selected('tagCollections')){
  const added=config.savedSearches.find(entry=>entry.name==='本版标签集合验收');assert.ok(added&&added.id!=='r5l-saved-search')
  assert.equal(added.query,'');assert.deepEqual(added.objectTypes,[]);assert.equal(added.filters?.tag,'验收一零')
  assert.match(added.filters.directory,/^v1110-tags-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/)
  assert.equal(added.filters.modifiedWithinDays,null);assert.deepEqual(added.filters.tags||[],[])
 }
 return managementCollections(config.savedSearches)
}
export function assertRestoredManagementFixture(config,library,expected,libraryPaths=[library]) {
 assertRoot(config,library,libraryPaths);assert.deepEqual(managementCollections(config.savedSearches),expected,'restore every collection identity, query, filter and ordering metadata without dropping the new collection')
}

export function managementLibraryMappings(required,libraryPaths) {
 assert.equal(required?.length,libraryPaths.length)
 const fingerprints=new Map(libraryPaths.map(path=>[crypto.createHash('sha256').update(path).digest('hex'),path]))
 return required.map(item=>{const path=fingerprints.get(item.pathFingerprint);assert.ok(path,'backup mapping must match a known owned project');fingerprints.delete(item.pathFingerprint);return {pathFingerprint:item.pathFingerprint,path}})
}
