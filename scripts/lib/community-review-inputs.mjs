import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { assertCurrentReviewProfile } from './release-validation-profile.mjs'

export function reviewInputs(args, version) {
  const { values } = parseArgs({
    args, strict: true, allowPositionals: false,
    options: {
      'verify-only': { type: 'boolean', multiple: true },
      'stage-review': { type: 'boolean', multiple: true },
      ...Object.fromEntries(['review-dir', 'build-run', 'review-run', 'build-dir', 'candidate-commit', 'harness-commit']
        .map(key => [key, { type: 'string', multiple: true }])),
    },
  })
  const switches = [...(values['verify-only'] ?? []), ...(values['stage-review'] ?? [])]
  const separateAudit = ['1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(version)
  assert.ok(switches.length <= 1, 'Expected at most one review mode')
  if (separateAudit) assert.equal(switches.length, 1, 'Choose --verify-only or --stage-review. A final audit is separate.')
  if (values['stage-review']) assert.ok(separateAudit, 'This version does not support staged review')
  const verifyOnly = !!values['verify-only']
  const one = key => {
    const items = values[key]
    assert.ok(items?.length === 1 && items[0].trim(), 'Expected exactly one --' + key)
    return items[0]
  }
  const run = key => {
    const value = one(key)
    assert.match(value, /^[1-9]\d*$/)
    assert.ok(Number.isSafeInteger(Number(value)))
    return Number(value)
  }
  const input = { verifyOnly, directory: one('review-dir'), buildRun: run('build-run'), reviewRun: run('review-run') }
  if (verifyOnly || separateAudit) {
    input.build = one('build-dir')
    input.candidate = one('candidate-commit')
    input.harness = one('harness-commit')
    assert.match(input.candidate, /^[a-f0-9]{40}$/)
    assert.match(input.harness, /^[a-f0-9]{40}$/)
    assert.notEqual(input.buildRun, input.reviewRun)
  } else {
    for (const key of ['build-dir', 'candidate-commit', 'harness-commit']) {
      assert.ok(!values[key], 'Use --verify-only for build and review verification')
    }
  }
  if (separateAudit && !verifyOnly) input.stageReview = true
  return input
}

// A completed installer review says nothing about the live update channel or resume after S4.
export function pendingAudit(version) {
  assert.ok(['1.4.3', '1.4.4', '1.4.5', '1.4.6', '1.5.0', '1.5.1', '1.5.2', '1.5.3', '1.5.4', '1.5.5'].includes(version))
  return {
    manifest: 'hosted-lifecycle-passed-final-release-audit-pending',
    releaseCandidate: false,
    currentStatus: 'v' + version + '-community-release-hosted-lifecycle-passed-final-release-audit-pending',
    nextAction: 'complete-final-release-audit-v' + version,
    binaryVersionTransition: 'v' + version + '-hosted-installer-lifecycle-passed',
    slice: 'candidate',
  }
}

function checkBytes(file, artifact) {
  assert.ok(fs.lstatSync(file).isFile(), 'Expected a regular installer file')
  const bytes = fs.readFileSync(file)
  assert.equal(bytes.length, artifact.sizeBytes, 'Installer size mismatch')
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), artifact.sha256, 'Installer digest mismatch')
}

export function verifyInstallerBytes({ directory, build, candidate }, receipt) {
  assert.equal(receipt.candidateSourceCommit, candidate, 'Wrong candidate commit')
  assert.deepEqual(receipt.artifacts.map(item => item.target).sort(), ['msi', 'nsis'])
  for (const name of ['installer-build-receipt.json', 'backend-regression-proof.json']) {
    const built = fs.readFileSync(path.join(build, 'community-release-output', name))
    assert.ok(built.equals(fs.readFileSync(path.join(directory, name))), 'Build and review differ on ' + name)
  }
  for (const item of receipt.artifacts) {
    const suffix = item.target === 'msi' ? 'x64_zh-CN.msi' : 'x64-setup.exe'
    assert.equal(item.fileName, 'Long编辑_' + receipt.appVersion + '_' + suffix)
    checkBytes(path.join(build, 'current-product/src-tauri/target/release/bundle', item.target, item.fileName), item)
  }
}

export async function verifyReviewInputs(input, receipt) {
  const { directory, build, candidate, harness } = input
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const report = name => read(path.join(directory, name))
  verifyInstallerBytes(input, receipt)
  const profile = assertCurrentReviewProfile(receipt.appVersion, candidate, harness, directory)
  assert.ok(profile, 'Current release profile required')
  const previous = read('docs/evidence/v' + receipt.previousVersion + '-release/release-receipt.json')
  assert.equal(previous.status, 'published-and-remote-assets-verified')
  assert.equal(previous.release.taggedCommit, receipt.previousSourceCommit)
  const original = previous.assets.find(asset => asset.name === 'LongEdit_' + receipt.previousVersion + '_x64-setup.exe')
  assert.ok(original?.remoteDownloadVerified)
  assert.equal(original.sha256, receipt.previousInstallerSha256)
  checkBytes(path.join(build, 'previous-official', original.name), original)
  const network = report('installer-network-preflight.json')
  assert.equal(network.status, 'passed-network-preflight')
  assert.equal(network.officialApi, 'https://api.github.com/repos/Longyuyeee/Long_Editor/releases/latest')
  assert.equal(network.productSourceCommit, candidate)
  assert.equal(network.harnessSourceCommit, harness)
  assert.equal(network.httpStatus, 200)
  assert.equal(network.observedTag, previous.release.tag)
  const payload = report('installer-payload-identity.json')
  assert.equal(payload.sourceCommit, candidate)
  assert.equal(payload.currentVersion, receipt.appVersion)
  assert.deepEqual(payload.installers.map(item => item.kind).sort(), ['current', 'previous'])
  const current = payload.installers.find(item => item.kind === 'current')
  assert.equal(current.version, receipt.appVersion)
  assert.equal(payload.installers.find(item => item.kind === 'previous').version, receipt.previousVersion)
  assert.equal(current.installerSha256, receipt.artifacts.find(item => item.target === 'nsis').sha256)
  assert.equal(current.executableSha256, report('installed-artifact-smoke.json').installedExecutable.sha256)
  assert.equal(payload.installers.find(item => item.kind === 'previous').installerSha256, original.sha256)
  if (input.stageReview) {
    const metadata = run => JSON.parse(execFileSync('gh', ['api',
      'repos/Longyuyeee/Long_Editor/actions/runs/' + run], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }))
    const { assertFrozenBuildGates } = await import('../assert-frozen-build-gates.mjs')
    const { assertFrozenBuildSource } = await import('../assert-frozen-build-source.mjs')
    const buildRun = metadata(input.buildRun)
    verifyHostedRuns(input, buildRun, metadata(input.reviewRun), assertFrozenBuildSource)
    const proof = report('backend-regression-proof.json')
    assert.equal(proof.sourceCommit, candidate)
    assertFrozenBuildGates(buildRun, metadata(input.buildRun + '/jobs'), proof)
  }
  return profile
}

export function verifyHostedRuns(input, build, review, assertFrozenBuildSource) {
  for (const [source, id, head, workflow] of [
    [build, input.buildRun, input.candidate, 'v1-1-0-candidate-lifecycle'],
    [review, input.reviewRun, input.harness, 'v1-1-0-installer-review'],
  ]) {
    assert.equal(source.id, id)
    if (source === build && source.head_sha !== head && assertFrozenBuildSource) assertFrozenBuildSource(source.head_sha, head)
    else assert.equal(source.head_sha, head)
    assert.equal(source.head_branch, 'main')
    assert.equal(source.event, 'workflow_dispatch')
    assert.equal(source.path, '.github/workflows/' + workflow + '.yml')
    assert.equal(source.status, 'completed')
    assert.equal(source.conclusion, 'success')
  }
}

const installedGates = ['frontendBuildPassed', 'rustLockedCheckPassed', 'productionDependencyAuditPassed',
  'msiBuilt', 'nsisBuilt', 'artifactHashesVerified', 'localRuntimeSmokePassed', 'installedLifecyclePassed',
  'qualityGatePassed']

export function confirmedInstallerGates(gates) {
  // New gates require their own evidence and must never pass through an import by default.
  assert.equal(gates.githubReleasePublished, false)
  assert.deepEqual(Object.keys(gates).sort(), [...installedGates, 'githubReleasePublished'].sort())
  return { ...Object.fromEntries(installedGates.map(key => [key, true])), githubReleasePublished: false }
}

export function assertReadyToDistribute(policy, version, candidate, buildRun, reviewRun, receipt) {
  assert.equal(policy.appVersion, version)
  assert.equal(policy.currentStatus, 'v' + version + '-community-release-ready-to-publish')
  assert.equal(policy.releaseCandidate, true)
  assert.deepEqual(policy.gates, confirmedInstallerGates(policy.gates))
  assert.equal(policy.patchValidation.fullInstalledLifecycleRerun, true)
  assert.match(candidate, /^[a-f0-9]{40}$/)
  assert.equal(policy.candidate.artifactSourceCommit, candidate)
  assert.equal(policy.candidate.artifactBuildRunId, buildRun)
  assert.equal(policy.candidate.hostedInstalledLifecycleRunId, reviewRun)
  assert.equal(receipt.candidateSourceCommit, candidate)
  assert.equal(receipt.appVersion, version)
  for (const items of [policy.candidate.artifacts, receipt.artifacts]) {
    assert.deepEqual(items.map(item => item.target).sort(), ['msi', 'nsis'])
  }
  for (const item of policy.candidate.artifacts) {
    const frozen = receipt.artifacts.find(entry => entry.target === item.target)
    assert.match(item.sha256, /^[a-f0-9]{64}$/)
    assert.equal(item.sha256, frozen.sha256)
    assert.equal(item.sizeBytes, frozen.sizeBytes)
    assert.equal(item.sourceFileName, frozen.fileName)
  }
}
