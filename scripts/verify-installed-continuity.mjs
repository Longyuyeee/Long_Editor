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
  if (env.SCENARIO === 'impact') {
    const { prepareMoveReview } = await import('./lib/installed-move-review.mjs')
    await prepareMoveReview(root)
  }
  if (env.SCENARIO === 'positions') {
    await fs.copyFile('src-tauri/tests/fixtures/workbook/compatibility-baseline.xlsx', path.join(root, '本月报销.xlsx'))
    await fs.writeFile(path.join(root,'字段核对.jsonc'), '// 备注\n{"items":[{"name":"LE145Station"}]}\n', {flag:'wx'})
  }
} else if (['impact', 'positions'].includes(env.SCENARIO)) {
  const { verifySearchPositions } = await import('./lib/installed-search-positions.mjs')
  const errors = []
  const main = await connect('http://127.0.0.1:9343', false, errors, 'http://tauri.localhost')
  try {
    const verify = env.SCENARIO === 'impact'
      ? (await import('./lib/installed-move-review.mjs')).verifyMoveReview : verifySearchPositions
    const checks = await verify({ main, root, output })
    assert.deepEqual(errors, [])
    await fs.writeFile(path.join(output, env.SCENARIO + '.json'), JSON.stringify({
      commit: env.CANDIDATE_COMMIT, buildRun: env.BUILD_RUN, harness: env.GITHUB_SHA,
      installer: env.INSTALLER_HASH, payload: env.PAYLOAD_HASH, sourceUserContentIncluded: false, checks,
    },null,2) + '\n', {flag:'wx'})
  } catch (error) {
    await main.capture(path.join(output, 'failure.png')).catch(() => {})
    throw error
  } finally { main.disconnect() }
} else if (['baseline', 'candidate'].includes(env.SCENARIO)) {
  const baseline = env.SCENARIO === 'baseline'
  const errors = []
  const main = await connect('http://127.0.0.1:9343', false, errors, 'http://tauri.localhost')
  try {
    const checks = await compareSaveChords({ main, root, output, baseline: false })
    if (!baseline) {
      const tab = `document.querySelector('.workspace-tab[aria-label*="清单"]')`
      const active = 'document.querySelector(".workspace-tab.active")?.getAttribute("aria-label")'
      // The file write can be visible before the tab receives the save
      // receipt. Start a separate edit only after both have settled.
      const saved = active + ' === "回执"'
      await main.waitFor(saved, 'CSV save receipt')
      const csv = '.data-cell:nth-last-child(1) input'
      const value = 'document.querySelector(' + JSON.stringify(csv) + ')?.value'
      const read = () => fs.readFile(path.join(root, '回执.csv'), 'utf8')
      const disk = await read()
      assert.equal(await main.evaluate(value), '飞机')
      await main.fill(csv, '轮船')
      await main.waitFor(active + '?.includes("未保存") && ' + value + ' === "轮船"', 'pending CSV edit')
      const before = await main.evaluate(active)
      assert.ok(before?.includes('回执'))
      await main.clickTarget(tab, 'right')
      await main.clickText('.n-dropdown-option-body__label', '在资料库中定位')
      await main.waitFor(`document.querySelector('.n-tree-node--selected[data-drop-path$="清单.txt"]')`, 'selected file row')
      assert.equal(await main.evaluate(active),before)
      await main.capture(path.join(output,'located-background-tab.png'))
      assert.equal(await main.evaluate(value), '轮船')
      assert.equal(await read(), disk)
      // Reveal gives focus to the file tree. Ctrl+S is intentionally scoped
      // to the table, so return to the edited cell before asking it to save.
      await main.click(csv)
      await main.waitFor('!!document.activeElement?.closest(".table-view")', 'focus back in CSV')
      await main.key('s', 'KeyS', 83, 2)
      await main.waitFor(saved, 'second CSV save receipt')
      assert.equal(await read(), disk.replace('飞机', '轮船'))
      await exercisePdfDrafts({main,root,output})
      // This disposable Windows session is owned by the workflow. Ask the shell
      // which file is actually selected rather than assuming an IPC call worked.
      await main.clickText('.library-file-tree .n-tree-node-content__text','清单.txt')
      await main.waitFor(active + '?.includes("清单")', 'text document reopened')
      // Hosted Windows may start without an Explorer folder window. Warm up
      // the desktop shell in a DIFFERENT folder before asking the app to reveal.
      const explorer = (prepare) => JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-STA', '-Command', `
        $ErrorActionPreference='Stop'
        $shell=New-Object -ComObject Shell.Application
        $expected=$env:EXPECTED_LOCATION
        if ($env:PROBE_MODE -eq 'prepare') { $shell.Explore($env:RUNNER_TEMP) }
        $found=$false
        $folder=$false
        $containsTarget=$false
        $os=Get-CimInstance Win32_OperatingSystem
        for ($i=0; $i -lt 60; $i++) {
          $windows=$shell.Windows()
          for ($j=0; $j -lt $windows.Count; $j++) {
            $w=$windows.Item($j)
            try {
              $dir=$w.Document.Folder.Self.Path
              if ($dir -eq (Split-Path -Parent $expected)) {
                $folder=$true
                $entry=$w.Document.Folder.ParseName((Split-Path -Leaf $expected))
                if ($entry.Path -eq $expected) { $containsTarget=$true }
              }
              $items=$w.Document.SelectedItems()
              for ($k=0; $k -lt $items.Count; $k++) {
                if ($items.Item($k).Path -eq $expected) { $found=$true }
              }
            } catch { continue }
          }
          if ($found -or ($env:PROBE_MODE -eq 'prepare' -and $windows.Count -gt 0)) { break }
          Start-Sleep -Milliseconds 250
        }
        [pscustomobject]@{windows=$windows.Count;folder=$folder;containsTarget=$containsTarget;selected=$found;productType=$os.ProductType;build=$os.BuildNumber;session=(Get-Process -Id $PID).SessionId;explorer=@(Get-Process -Name explorer -ErrorAction SilentlyContinue).Count} | ConvertTo-Json -Compress
      `], {encoding:'utf8',windowsHide:true,timeout:60000,env:{...env,EXPECTED_LOCATION:path.join(root,'清单.txt'),PROBE_MODE:prepare?'prepare':'read'}}))
      const initial = explorer(true)
      console.log('Explorer readiness',initial)
      assert.equal(initial.folder,false,'Probe must start outside the document folder')
      assert.equal(initial.selected,false)
      await main.clickTarget(tab, 'right')
      await main.clickText('.n-dropdown-option-body__label','打开所在文件夹')
      const observed = explorer(false)
      console.log('Explorer after reveal',observed)
      // The command opens the containing directory. The opener plugin can
      // fall back to opening the folder without highlighting on Windows Server.
      assert.equal(observed.folder,true,'Explorer did not open the document folder')
      assert.equal(observed.containsTarget,true,'Opened folder does not contain the expected file')
      if (!observed.selected) {
        assert.equal(observed.productType,3,'Desktop Explorer did not select the expected file')
        console.warn('Windows Server opened the exact folder but did not report a selection')
      }
      const locations = {
        backgroundTabPreserved:true, unsavedCsvPreserved:true, explorerFolderOpened:observed.folder,
        targetInFolder:observed.containsTarget, explorerSelected:observed.selected,
        windowsProductType:observed.productType, windowsBuild:observed.build,
      }
      await fs.writeFile(path.join(output,'locations.json'),JSON.stringify(locations))
    }
    assert.deepEqual(errors, [])
    const report = {
      version: baseline ? '1.5.3' : '1.5.4', commit: baseline ? env.BASELINE_COMMIT : env.CANDIDATE_COMMIT,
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
