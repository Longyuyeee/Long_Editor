import assert from 'node:assert/strict'
import fs from 'node:fs'
import {assertReadyToDistribute} from './community-review-inputs.mjs'
import {assertInstalledReleaseRuntime} from './installed-release-runtime.mjs'

// Earlier milestones enumerate their successor stages. A candidate that
// has passed installation but is still unpublished needs its own evidence.
export function verifiedReadyTransitions(development, read = file => fs.readFileSync(file)) {
  const transition = 'v1.5.5-release-ready'
  if (development.binaryVersionTransition !== transition) return []
  const version = '1.5.5'
  assert.equal(development.runtimeBaseVersion, version)
  assert.equal(development.developmentTargetVersion, version)
  assert.equal(development.publicVersion, '1.5.4')
  assert.equal(development.publicTag, 'v1.5.4')
  const json = file => JSON.parse(read(file).toString('utf8'))
  const policy = json('shared/v1-community-release-policy.json')
  const manifest = json('docs/evidence/v1.5.5-release/artifact-manifest.json')
  const audit = json('docs/evidence/v1.5.5-release/installed-audit.json')
  const receipt = json('docs/evidence/v1-5-5-candidate-lifecycle/installer-build-receipt.json')
  assert.equal(manifest.status, 'hosted-lifecycle-and-installed-workflows-passed-ready-to-publish')
  assert.equal(manifest.releasePublished, false)
  assert.equal(manifest.appVersion, version)
  assert.equal(manifest.hostedInstalledLifecycle.status, 'passed')
  assert.equal(manifest.hostedInstalledLifecycle.failedChecks, 0)
  assert.equal(manifest.hostedInstalledLifecycle.runId, manifest.hostedRunId)
  assert.equal(manifest.hostedInstalledLifecycle.sourceCommit, manifest.sourceCommit)
  assert.equal(audit.version, version)
  assert.equal(audit.candidate, manifest.sourceCommit)
  assert.equal(audit.buildRun, manifest.artifactBuildRunId)
  assert.equal(audit.reviewRun, manifest.hostedRunId)
  for (const id of [audit.buildRun, audit.reviewRun, audit.continuityRun, audit.qualityGateRun]) {
    assert.ok(Number.isSafeInteger(id) && id > 0)
  }
  assert.equal(receipt.previousSourceCommit, development.publicTagCommit)
  assertReadyToDistribute(policy, version, audit.candidate, audit.buildRun, audit.reviewRun, receipt)
  assert.deepEqual(policy.candidate.artifacts, manifest.artifacts)
  for (const artifact of manifest.artifacts) {
    assert.equal(artifact.sha256, audit.results[artifact.target].installer)
    assert.equal(audit.results[artifact.target].cleanReopenAndUninstall, true)
  }
  assertInstalledReleaseRuntime(manifest, read)
  return [transition]
}
