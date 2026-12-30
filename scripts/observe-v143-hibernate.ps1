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
Watch-ReviewedHibernateCycle -EditorProcess $EditorProcess -Fixture $Fixture -ReviewedVersion '1.4.3' -Package $package
