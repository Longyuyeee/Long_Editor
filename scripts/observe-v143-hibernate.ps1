#requires -Version 7.2
# Read an owned test session only. Never change the machine power state.
param(
    [Parameter(Mandatory)][int]$EditorProcess,
    [Parameter(Mandatory)][string]$Installer,
    [Parameter(Mandatory)][string]$Fixture
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/hibernate-observation.ps1"

$evidence = Join-Path $PSScriptRoot '../docs/evidence/v1.4.3-release'
$audit = Get-Content -LiteralPath "$evidence/installed-audit.json" -Raw | ConvertFrom-Json
$build = [string]$audit.buildRun
$public = Get-Content -LiteralPath "$evidence/release-receipt.json" -Raw | ConvertFrom-Json
$receipt = Get-Content -LiteralPath "$evidence/publication/installer-build-receipt.json" -Raw | ConvertFrom-Json
if ($receipt.appVersion -cne '1.4.3' -or $public.release.tag -cne 'v1.4.3' -or
    $public.status -cne 'published-and-remote-assets-verified' -or
    $audit.candidate -cne $receipt.candidateSourceCommit -or $public.release.taggedCommit -cne $audit.candidate) {
    throw 'Unexpected released product source'
}
$installerHash = (Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash.ToLowerInvariant()
$packages = @(foreach ($format in 'msi','nsis') {
    $record = Get-Content -LiteralPath "$evidence/continuity/clean-$format/clean.json" -Raw | ConvertFrom-Json
    $item = @($receipt.artifacts | Where-Object target -CEQ $format)
    if ($record.buildRun -cne $build -or $record.buildResult -cne 'success' -or $record.format -cne $format -or
        $record.commit -cne $receipt.candidateSourceCommit -or $item.Count -ne 1 -or
        @($public.assets | Where-Object { $_.remoteDownloadVerified -and $_.sha256 -ceq $record.installer }).Count -ne 1 -or
        $item[0].sha256 -cne $record.installer -or $record.payload -cnotmatch '^[0-9a-f]{64}$') {
        throw "Unexpected clean installation record for $format"
    }
    $record
})
$package = @($packages | Where-Object installer -CEQ $installerHash)
if ($package.Count -ne 1) { throw 'Installer is not from the reviewed build' }
$package = $package[0]
$sample = "# 出差安排`n`n周五出发，请核实车次。`n"
$sampleHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($sample)))

function Get-ReviewSnapshot {
    $editor = Get-Process -Id $EditorProcess
    if ($editor.ProcessName -ne 'tauri-app' -or $editor.MainModule.FileVersionInfo.ProductVersion -notmatch '^1\.4\.3(\.0)?$') {
        throw 'Wrong application or version'
    }
    $binary = (Get-FileHash -LiteralPath $editor.Path -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($binary -cne $package.payload) { throw 'Installed application does not match installer' }
    $note = Get-Item -LiteralPath $Fixture
    if ($note.Name -cne '出差安排.markdown' -or $note.Length -ne [Text.Encoding]::UTF8.GetByteCount($sample) -or
        (Get-FileHash -LiteralPath $note.FullName -Algorithm SHA256).Hash -cne $sampleHash) {
        throw 'Expected the original synthetic note, unchanged on disk'
    }
    if ($editor.HasExited) { throw 'Editor exited' }
    [ordered]@{
        processId = $editor.Id
        started = $editor.StartTime.ToUniversalTime().ToString('o')
        binary = $binary
        original = $sampleHash
        modified = $note.LastWriteTimeUtc.ToString('o')
    }
}

$before = Get-ReviewSnapshot
$cursor = (Get-WinEvent -LogName System -MaxEvents 1).RecordId
$start = [DateTimeOffset]::UtcNow
$null = Read-Host '只在隔离测试机手动休眠。唤醒后先不要保存，核对草稿，再回此终端按回车'
$after = Get-ReviewSnapshot
$end = [DateTimeOffset]::UtcNow
$filter = "*[System[(EventRecordID > $cursor) and ((Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=42) or (Provider[@Name='Microsoft-Windows-Power-Troubleshooter'] and EventID=1))]]"
$events = @(Get-WinEvent -LogName System -FilterXPath $filter -Oldest | ForEach-Object { $_.ToXml() })
$cycle = Confirm-HibernateObservation -Events $events -Start $start -End $end -Before $before -After $after
[ordered]@{
    observation = 'power-cycle-and-unchanged-disk-only'
    build = $package.buildRun
    commit = $package.commit
    format = $package.format
    installer = $installerHash
    windows = [Environment]::OSVersion.Version.ToString()
    start = $start.ToString('o')
    end = $end.ToString('o')
    before = $before
    after = $after
    cycle = $cycle
} | ConvertTo-Json -Depth 4
