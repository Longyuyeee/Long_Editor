import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { exercisePdfDrafts } from './lib/installed-pdf-drafts.mjs'
import { compareSaveChords } from './lib/installed-save-shortcuts.mjs'
import { prepareContinuity, exerciseContinuity, connect } from './lib/installed-continuity.mjs'

const env = process.env
assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted')
assert.equal(env.GITHUB_ACTIONS, 'true')
assert.equal(env.RUNNER_OS, 'Windows')
assert.ok(!env.GH_TOKEN && !env.GITHUB_TOKEN)
const root = path.join(env.RUNNER_TEMP, 'Continuity-Library')
const output = path.resolve('continuity-proof')
if (process.argv[2] === 'prepare') {
  await fs.mkdir(root)
  await prepareContinuity(root)
  await fs.mkdir(output)
} else if (['baseline', 'candidate'].includes(env.SCENARIO)) {
  const baseline = env.SCENARIO === 'baseline'
  const errors = []
  const main = await connect('http://127.0.0.1:9343', false, errors, 'http://tauri.localhost')
  try {
    const checks = await compareSaveChords({ main, root, output, baseline })
    if (!baseline) await exercisePdfDrafts({main,root,output})
    assert.deepEqual(errors, [])
    const report = {
      version: baseline ? '1.4.2' : '1.4.3', commit: baseline ? env.BASELINE_COMMIT : env.CANDIDATE_COMMIT,
      harness: env.GITHUB_SHA, buildRun: baseline ? null : env.BUILD_RUN, windows: env.WINDOWS_BUILD,
      format: env.FORMAT, installer: env.INSTALLER_HASH, payload: env.PAYLOAD_HASH, checks, errors,
    }
    await fs.writeFile(path.join(output, 'shortcuts.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  } catch (error) {
    await main.capture(path.join(output, 'failure.png')).catch(() => {})
    throw error
  } finally { main.disconnect() }
} else {
  assert.equal(env.SCENARIO, 'upgrade')
  const report = {
    status:'running', sourceUserContentIncluded:false,
    commit:env.CANDIDATE_COMMIT, buildRun:env.BUILD_RUN, buildResult:env.BUILD_RESULT, harness:env.GITHUB_SHA,
    windows:env.WINDOWS_BUILD, format:env.FORMAT, sha256:env.INSTALLER_HASH, binary:env.PAYLOAD_HASH,
    previous:env.OLD_INSTALLER_HASH, checks:[],
  }
  const write = () => fs.writeFile(path.join(output,'continuity.json'), JSON.stringify(report, null, 2)+'\n')
  const checkpoint = async (name, result) => {
    console.log(name, result?.mode || '', result?.oneCorePercent ?? '')
    report.checks.push({ name, result, at: new Date().toISOString() })
    await write()
  }
  const snapshot = () => JSON.parse(execFileSync('pwsh.exe', ['-NoProfile', '-File',
    'scripts/measure-installed-editor.ps1','-EditorProcess',env.CONTINUITY_PID],
  { windowsHide:true, timeout:20000, encoding:'utf8' }))
  const launch = file => execFileSync(env.CONTINUITY_APP, file ? [file] : [], { windowsHide:true, stdio:'ignore', timeout:20000 })
  try {
    await exerciseContinuity({
      endpoint:'http://127.0.0.1:9343', origin:'http://tauri.localhost',
      root, output, launch, snapshot, checkpoint, duration: 185000,
    })
    report.status='passed'
  } catch (error) {
    report.status='failed'
    report.error=String(error)
    throw error
  } finally {
    await write()
  }
}
