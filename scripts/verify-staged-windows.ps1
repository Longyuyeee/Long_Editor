param([Parameter(Mandatory)][ValidateSet("nsis","msi")][string]$Format)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne "true" -or $env:RUNNER_ENVIRONMENT -ne "github-hosted" -or $env:GH_TOKEN) {
  throw 'Only disposable GitHub-hosted Windows runners without download credentials are supported'
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$previous = (Get-Content shared/v1-community-release-policy.json -Raw | ConvertFrom-Json).patchValidation.previousPublicVersion
$root = Join-Path $env:RUNNER_TEMP 'LongEditTest'
$note = Join-Path $env:RUNNER_TEMP 'check.md'
Set-Content -LiteralPath $note -Encoding utf8NoBOM -Value "# LongEdit release verification`n`nKeep original text."
$original = (Get-FileHash -LiteralPath $note).Hash
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9343 --remote-allow-origins=*"
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP 'check-webview'
foreach ($policyRoot in @('HKCU:\Software\Policies\Microsoft\Edge\WebView2','HKLM:\Software\Policies\Microsoft\Edge\WebView2')) {
  $key = Join-Path $policyRoot 'AdditionalBrowserArguments'
  New-Item -Path $key -Force | Out-Null
  foreach ($app in @('com.longyuye.mdreader','tauri-app.exe','tauri-app')) {
    New-ItemProperty -LiteralPath $key -Name $app -Value $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -PropertyType String -Force | Out-Null
  }
}
function Invoke-Setup($program, $parameters) {
  $result = Start-Process -FilePath $program -ArgumentList $parameters -WindowStyle Hidden -Wait -PassThru
  if ($result.ExitCode -ne 0) { throw "Installation failed $($result.ExitCode)" }
}
function Test-InstalledEditor($binary, $expected) {
  $info = (Get-Item -LiteralPath $binary).VersionInfo
  if ($info.ProductVersion -notmatch ('^' + [regex]::Escape($expected) + '(\.0)?$')) { throw "Unexpected product version $($info.ProductVersion)" }
  if ($expected -eq $version -and (Get-FileHash -LiteralPath $binary).Hash -ne $env:EXE_SHA256) { throw 'Unexpected installed executable' }
  Write-Host "Opening test Markdown with $binary $expected"
  $editor = Start-Process -FilePath $binary -ArgumentList ('"' + $note + '"') -WindowStyle Hidden -PassThru
  try {
    node scripts/check-packaged-webview.mjs
    if ($LASTEXITCODE -ne 0 -or $editor.HasExited -or !$editor.Responding) { throw "Unresponsive editor $expected" }
  } finally {
    if (!$editor.HasExited) { Stop-Process -Id $editor.Id -Force; $editor.WaitForExit() }
  }
  Start-Sleep -Seconds 3
  if ((Get-FileHash -LiteralPath $note).Hash -ne $original) { throw 'Input file changed' }
}
if ($Format -eq 'nsis') {
  foreach ($target in @($previous, $version)) {
    $installer = Join-Path $env:RUNNER_TEMP "LongEdit_${target}_x64-setup.exe"
    Invoke-Setup $installer @('/S', "/D=$root")
    Test-InstalledEditor (Join-Path $root 'tauri-app.exe') $target
  }
} else {
  $msi = Join-Path $env:RUNNER_TEMP "LongEdit_${version}_x64_zh-CN.msi"
  Invoke-Setup 'msiexec.exe' @('/i', ('"' + $msi + '"'), '/qn', '/norestart', ('INSTALLDIR="' + $root + '"'))
  $binary = @($root, (Join-Path $env:ProgramFiles 'Long编辑')) | ForEach-Object { Join-Path $_ 'tauri-app.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if (!$binary) { throw 'Installed binary was not found' }
  Test-InstalledEditor $binary $version
}
