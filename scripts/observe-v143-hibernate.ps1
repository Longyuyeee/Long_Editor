#requires -Version 7.2
# Read an owned test session only. Never change the machine power state.
param(
    [Parameter(Mandatory)][int]$EditorProcess,
    [Parameter(Mandatory)][string]$Installer,
    [Parameter(Mandatory)][string]$Fixture
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/hibernate-observation.ps1"

$evidence = Join-Path $PSScriptRoot '../docs/evidence/v143-dev/installed-52083779455'
$installerHash = (Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash.ToLowerInvariant()
$packages = @(foreach ($format in 'msi','nsis') {
    Get-Content -LiteralPath "$evidence/$format-clean.json" -Raw | ConvertFrom-Json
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
