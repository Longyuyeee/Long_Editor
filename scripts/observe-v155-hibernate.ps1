#requires -Version 7.2
# Test machine only. This never initiates sleep or writes the fixture.
param(
    [Parameter(Mandatory)][int]$EditorProcess,
    [Parameter(Mandatory)][string]$Installer,
    [Parameter(Mandatory)][string]$Fixture
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/hibernate-observation.ps1"
$root = "$PSScriptRoot/../docs/evidence/v1.5.5-release"
$audit = Get-Content -Raw -LiteralPath "$root/installed-audit.json" | ConvertFrom-Json
$manifest = Get-Content -Raw -LiteralPath "$root/artifact-manifest.json" | ConvertFrom-Json
if ($audit.version -cne '1.5.5' -or $manifest.appVersion -cne $audit.version -or
    $audit.candidate -cne '5ae02e4e4a3989612d28e34785b1b326823be22f' -or $manifest.sourceCommit -cne $audit.candidate -or
    $audit.buildRun -ne 52890070130 -or $manifest.artifactBuildRunId -ne $audit.buildRun -or
    $audit.reviewRun -ne 52893693026 -or $manifest.hostedRunId -ne $audit.reviewRun -or
    $manifest.hostedInstalledLifecycle.status -cne 'passed' -or $manifest.hostedInstalledLifecycle.failedChecks -ne 0) {
    throw 'Unexpected reviewed build'
}
$hash = (Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash.ToLowerInvariant()
$artifacts = @($manifest.artifacts | Where-Object sha256 -CEQ $hash)
if ($artifacts.Count -ne 1 -or $artifacts[0].target -cnotin 'nsis','msi') { throw 'Unexpected installer' }
$format = $artifacts[0].target
$record = Get-Content -Raw -LiteralPath "$root/continuity/clean-$format/clean.json" | ConvertFrom-Json
$result = $audit.results.$format
if ($record.format -cne $format -or $record.buildRun -cne [string]$audit.buildRun -or
    $record.buildResult -cne 'success' -or $record.commit -cne $audit.candidate -or
    $result.cleanReopenAndUninstall -ne $true -or $result.installer -cne $hash -or $record.installer -cne $hash -or
    $record.payload -cnotmatch '^[0-9a-f]{64}$' -or $record.payload -cne $result.payload) {
    throw 'Unexpected clean installation record'
}
Watch-ReviewedHibernateCycle -EditorProcess $EditorProcess -Fixture $Fixture -ReviewedVersion '1.5.5' -Package $record
