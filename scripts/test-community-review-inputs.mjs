import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { test } from 'node:test'
import { assertReadyToDistribute, verifyHostedRuns, pendingAudit, reviewInputs, verifyInstallerBytes } from './lib/community-review-inputs.mjs'

const candidate = '1'.repeat(40), harness = '2'.repeat(40)
const legacy = ['--review-dir', 'review', '--build-run', '101', '--review-run', '102']
const pair = ['--build-dir', 'build', '--candidate-commit', candidate, '--harness-commit', harness]

test('read-only review requires both sources and rejects ambiguous or misspelled switches', () => {
  assert.equal(reviewInputs(legacy).verifyOnly, false)
  assert.deepEqual(reviewInputs([...legacy, '--verify-only', ...pair]), {
    directory: 'review', build: 'build', buildRun: 101, reviewRun: 102, candidate, harness, verifyOnly: true,
  })
  for (const suffix of [['--verify-only'], pair, ['--verify-onyl', ...pair], ['--review-dir', 'different'],
    ['--verify-only', ...pair.slice(0, -1), 'main'], ['--verify-only', ...pair, '--build-run', '103']]) {
    assert.throws(() => reviewInputs([...legacy, ...suffix]))
  }
})

test('verification checks both full installer files and both build records without copying or accepting changes', t => {
  const build = fs.mkdtempSync(path.join(os.tmpdir(), 'longedit-review-'))
  t.after(() => fs.rmSync(build, { recursive: true, force: true }))
  const directory = path.join(build, 'review')
  const output = path.join(build, 'community-release-output')
  const input = { build, directory, candidate }
  const receipt = { appVersion: '1.4.3', candidateSourceCommit: candidate, artifacts: [] }
  const files = []
  for (const target of ['msi', 'nsis']) {
    const dir = path.join(build, 'current-product/src-tauri/target/release/bundle', target)
    fs.mkdirSync(dir, { recursive: true })
    const fileName = 'Long编辑_1.4.3_x64' + (target === 'msi' ? '_zh-CN.msi' : '-setup.exe')
    const data = Buffer.from(target)
    const file = path.join(dir, fileName)
    fs.writeFileSync(file, data)
    files.push(file)
    receipt.artifacts.push({ target, fileName, sizeBytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') })
  }
  for (const dir of [output, directory]) {
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, 'installer-build-receipt.json'), JSON.stringify(receipt))
    fs.writeFileSync(path.join(dir, 'backend-regression-proof.json'), '{}')
  }
  files.push(path.join(directory, 'installer-build-receipt.json'), path.join(output, 'backend-regression-proof.json'))
  const before = fs.readdirSync(build, { recursive: true })
  assert.throws(() => verifyInstallerBytes({ ...input, candidate: harness }, receipt), /candidate commit/)
  assert.throws(() => verifyInstallerBytes(input, { ...receipt, artifacts: Array(2).fill(receipt.artifacts[0]) }))
  for (const file of files) {
    const bytes = fs.readFileSync(file)
    bytes[0] ^= 1
    fs.writeFileSync(file, bytes)
    assert.throws(() => verifyInstallerBytes(input, receipt), /digest mismatch|Build and review differ/)
    bytes[0] ^= 1
    fs.writeFileSync(file, bytes)
  }
  verifyInstallerBytes(input, receipt)
  assert.deepEqual(fs.readdirSync(build, { recursive: true }), before)
})

test('1.4.3 has no automatic promotion and staging requires the same explicit identity as verification', () => {
  const parse = (...flags) => reviewInputs([...legacy, ...flags], '1.4.3')
  for (const flags of [[], pair, ['--stage-review'], ['--verify-only', '--stage-review', ...pair],
    ['--verify-only', '--verify-only', ...pair]]) assert.throws(() => parse(...flags))
  const verify = parse('--verify-only', ...pair)
  const stage = parse('--stage-review', ...pair)
  assert.deepEqual(stage, { ...verify, verifyOnly: false, stageReview: true })
  assert.throws(() => reviewInputs([...legacy, '--stage-review', ...pair], '1.4.2'))
  const status = pendingAudit('1.4.3')
  assert.equal(status.releaseCandidate, false)
  assert.equal(status.slice, 'candidate')
  assert.equal(status.binaryVersionTransition, 'v1.4.3-hosted-installer-lifecycle-passed')
  assert.equal(status.currentStatus, 'v1.4.3-community-release-hosted-lifecycle-passed-final-release-audit-pending')
  assert.ok(!JSON.stringify(status).includes('ready'))
})

test('hosted run identity and final readiness are independent of downloaded reports', () => {
  const input = reviewInputs([...legacy, '--stage-review', ...pair], '1.4.3')
  const build = { id: 101, head_sha: candidate, head_branch: 'main', event: 'workflow_dispatch',
    path: '.github/workflows/v1-1-0-candidate-lifecycle.yml', status: 'completed', conclusion: 'success' }
  const review = { ...build, id: 102, head_sha: harness, path: '.github/workflows/v1-1-0-installer-review.yml' }
  verifyHostedRuns(input, build, review)
  for (const wrong of [{ id: 103 }, { head_sha: 'f'.repeat(40) }, { head_branch: 'dev' }, { event: 'push' },
    { path: 'wrong' }, { status: 'queued' }, { conclusion: 'cancelled' }]) {
    assert.throws(() => verifyHostedRuns(input, { ...build, ...wrong }, review))
    assert.throws(() => verifyHostedRuns(input, build, { ...review, ...wrong }))
  }
  const ready = { appVersion: '1.4.3', currentStatus: 'v1.4.3-community-release-ready-to-publish',
    releaseCandidate: true, patchValidation: { fullInstalledLifecycleRerun: true },
    gates: { githubReleasePublished: false, frontendBuildPassed: true, rustLockedCheckPassed: true,
      productionDependencyAuditPassed: true, msiBuilt: true, nsisBuilt: true, artifactHashesVerified: true,
      localRuntimeSmokePassed: true, installedLifecyclePassed: true, qualityGatePassed: true },
    candidate: { artifactSourceCommit: candidate, artifactBuildRunId: 101, hostedInstalledLifecycleRunId: 102 } }
  const artifacts = ['nsis', 'msi'].map((target, i) => ({ target, sizeBytes: 51 + i, fileName: target, sha256: String(i).repeat(64) }))
  ready.candidate.artifacts = artifacts.map(item => ({ ...item, sourceFileName: item.fileName }))
  const receipt = { artifacts, candidateSourceCommit: candidate, appVersion: '1.4.3' }
  const check = overrides => assertReadyToDistribute({ ...ready, ...overrides }, '1.4.3', candidate, 101, 102, receipt)
  check({})
  assert.throws(() => check(pendingAudit('1.4.3')))
  assert.throws(() => check({ gates: { ...ready.gates, newObservation: false } }))
  artifacts[0].sha256 = 'a'.repeat(64)
  assert.throws(() => check({}))
  artifacts[0].sha256 = '0'.repeat(64)
  for (const k of Object.keys(ready.gates)) assert.throws(() => check({ gates: { ...ready.gates, [k]: !ready.gates[k] } }))
  for (const k of Object.keys(ready.candidate)) assert.throws(() => check({ candidate: { ...ready.candidate, [k]: 'wrong' } }))
})
