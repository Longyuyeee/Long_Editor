param([Parameter(Mandatory)][ValidateSet('msi','nsis')][string]$Format)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true' -or $env:GH_TOKEN -or $env:GITHUB_TOKEN) {
  throw 'Only disposable hosted Windows machines without credentials'
}
$receipt = Get-Content immutable/community-release-output/installer-build-receipt.json -Raw | ConvertFrom-Json
$previous = Get-Content docs/evidence/v1.5.3-release/release-receipt.json -Raw | ConvertFrom-Json
if ($receipt.candidateSourceCommit -cne $env:CANDIDATE_COMMIT -or $receipt.appVersion -ne '1.5.4' -or
    $receipt.previousVersion -ne '1.5.3' -or $previous.release.taggedCommit -ne $receipt.previousSourceCommit) { throw 'Unexpected candidate' }
$dir = Join-Path $env:RUNNER_TEMP 'LongEditContinuity'
$config = Join-Path $env:APPDATA 'com.longyuye.mdreader'
if ((Test-Path $dir) -or (Test-Path $config) -or (Get-Process tauri-app -ErrorAction SilentlyContinue)) { throw 'Runner not clean' }
$library = Join-Path $env:RUNNER_TEMP 'Continuity-Library'
$handoff = $env:SCENARIO -in @('handoff-send','handoff-receive')
if ($env:SCENARIO -eq 'handoff-receive') {
  $library = Join-Path $env:LOCALAPPDATA '接收项目-新路径'
  if (Test-Path -LiteralPath $library) { throw 'Existing recipient folder' }
  New-Item -Path continuity-proof -ItemType Directory | Out-Null
} else {
  node scripts/verify-installed-continuity.mjs prepare
  if ($LASTEXITCODE) { throw 'Preparation failed' }
}
if ($handoff) {
  $env:HANDOFF_ROOT=$library
  node scripts/lib/installed-project-handoff.mjs prepare
  if ($LASTEXITCODE) { throw 'Project fixture failed' }
}
$fixture = Join-Path $library '出差安排.markdown'
$original = (Get-FileHash $fixture).Hash
$installs = @()
if ($env:SCENARIO -notin @('clean','upgrade','baseline','candidate','positions','impact','handoff-send','handoff-receive')) { throw 'Missing scenario' }
$versions = @('1.5.3','1.5.4')
if ($env:SCENARIO -eq 'baseline') {
  $versions = @($receipt.previousVersion)
  $env:BASELINE_COMMIT = $previous.release.taggedCommit
}
if ($env:SCENARIO -in @('candidate','positions','impact','handoff-send','handoff-receive')) { $versions = @('1.5.4') }
if ($env:SCENARIO -eq 'clean') {
  $versions = @('1.5.4')
  $progId = if ($Format -eq 'nsis') { 'LongEdit.Markdown' } else { 'Long编辑.markdown' }
  $openKey = "Registry::HKEY_CLASSES_ROOT\$progId\shell\open\command"
  if (Test-Path -LiteralPath $openKey) { throw 'Existing Markdown registration' }
}
foreach ($version in $versions) {
  # The raw bundle still uses productName. Only published assets have ASCII names.
  $productName = if ($version -eq '1.5.3') { 'LongEdit' } else { 'Long编辑' }
  $file = if ($Format -eq 'msi') { "${productName}_${version}_x64_zh-CN.msi" } else { "${productName}_${version}_x64-setup.exe" }
  $match = if ($version -eq '1.5.3') { $previous.assets | Where-Object name -CEQ $file } else {
    $receipt.artifacts | Where-Object { $_.fileName -ceq $file -and $_.target -ceq $Format -and $_.authenticodeStatus -ceq 'NotSigned' }
  }
  $base = if ($version -eq '1.5.3') { 'official' } else { 'immutable/current-product' }
  $installers = @(Get-ChildItem -Path $base -File -Recurse -Filter $file)
  if (@($match).Count -ne 1 -or $installers.Count -ne 1 -or $installers[0].Name -cne $file -or $installers[0].Length -ne $match.sizeBytes -or
      (Get-FileHash $installers[0].FullName -Algorithm SHA256).Hash -ne $match.sha256) { throw "Mismatch for $file" }
  if ($Format -eq 'nsis') {
    $setup = Start-Process -FilePath $installers[0].FullName -ArgumentList @('/S', "/D=$dir") -Wait -WindowStyle Hidden -PassThru
  } else {
    $setup = Start-Process -FilePath msiexec.exe -ArgumentList @('/i', ('"' + $installers[0].FullName + '"'), '/qn','/norestart', ('INSTALLDIR="' + $dir + '"')) -Wait -WindowStyle Hidden -PassThru
  }
  if ($setup.ExitCode -ne 0) { throw "Setup failed $($setup.ExitCode)" }
  $files = @(@($dir, (Join-Path $env:ProgramFiles 'Long编辑')) | ForEach-Object { Join-Path $_ 'tauri-app.exe' } | Where-Object { Test-Path $_ })
  if ($files.Count -ne 1) { throw 'Expected one installed binary' }
  $binary = Get-Item -LiteralPath $files[0]
  if ($binary.VersionInfo.ProductVersion -notmatch ('^' + [regex]::Escape($version) + '(\.0)?$')) { throw 'Unexpected product version' }
  if ((Get-FileHash $fixture).Hash -ne $original) { throw 'Input changed during upgrade' }
  $installs += [ordered]@{version=$version; installer=$match.sha256; binary=(Get-FileHash $binary.FullName).Hash.ToLowerInvariant()}
  $installs | ConvertTo-Json | Set-Content continuity-proof/install.json
}
if ($env:SCENARIO -eq 'baseline' -and ($installs.Count -ne 1 -or $installs[0].version -ne $receipt.previousVersion -or
    $installs[0].installer -ne $receipt.previousInstallerSha256)) { throw 'Baseline must match the previous public EXE' }
$env:CONTINUITY_APP=$binary.FullName
$env:PAYLOAD_HASH=$installs[-1].binary
$env:INSTALLER_HASH=$installs[-1].installer
$env:WINDOWS_BUILD=[Environment]::OSVersion.Version.ToString()
if ($env:SCENARIO -eq 'upgrade') { $env:OLD_INSTALLER_HASH=$installs[0].installer }
if ($env:SCENARIO -ne 'clean') {
  New-Item -Path $config -ItemType Directory -Force | Out-Null
  $configPath = Join-Path $config 'config.json'
  if (Test-Path $configPath) { throw 'Unexpected config before first launch' }
  [ordered]@{
    libraries = @([ordered]@{name='差旅资料'; path=$library; gitEnabled=$false; gitRemote=''; gitBranch='main'})
    activeLibraryPath=$library; theme='white'; codeTheme='github'; editorMode='wysiwyg'; editorBgColor=''
    heroIcon='BookOpen'; autoSaveInterval=1; maxHistoryCount=1; isAutostart=$false; exitStrategy='ask'
    textAutoSaveEnabled=($env:SCENARIO -eq 'upgrade'); visualStyle='minimal'; motionSpeed='calm'; aiEnabled=$false
    aiProvider='openai'; aiEndpoint='https://api.openai.com/v1'; aiModel='gpt-4o-mini'
  } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $configPath -Encoding utf8NoBOM
}
$env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $env:RUNNER_TEMP 'continuity-webview'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9343'
# The release WebView can ignore process-level options. Apply the same
# app-specific test policy as staged Windows checks, only on a disposable VM.
$policies = @()
$editor = $null
try {
  foreach ($root in @('HKCU:\Software\Policies\Microsoft\Edge\WebView2','HKLM:\Software\Policies\Microsoft\Edge\WebView2')) {
    $key = Join-Path $root 'AdditionalBrowserArguments'
    New-Item -Path $key -Force | Out-Null
    foreach ($app in @('com.longyuye.mdreader','tauri-app.exe','tauri-app')) {
      if ($null -ne (Get-ItemProperty -LiteralPath $key -Name $app -ErrorAction SilentlyContinue)) { throw 'Existing WebView test policy' }
      New-ItemProperty -LiteralPath $key -Name $app -Value $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -PropertyType String | Out-Null
      $policies += @{ LiteralPath=$key; Name=$app }
    }
  }
  if ($env:SCENARIO -eq 'clean') {
    & "$PSScriptRoot/verify-clean-markdown.ps1" -Format $Format -ProgId $progId -OpenKey $openKey -Fixture $fixture -Installer $installers[0].FullName
    return
  }
  $editor = Start-Process -FilePath $binary.FullName -WindowStyle Hidden -PassThru
  for ($n=0; $n -lt 90 -and !$editor.HasExited -and $editor.MainWindowHandle -eq [IntPtr]::Zero; $n++) { Start-Sleep -Seconds 1; $editor.Refresh() }
  if ($editor.HasExited -or $editor.MainWindowHandle -eq [IntPtr]::Zero) { throw 'No visible editor' }
  $env:CONTINUITY_PID=$editor.Id
  $env:CONTINUITY_HWND=$editor.MainWindowHandle.ToInt64()
  if ($handoff) { node scripts/lib/installed-project-handoff.mjs } else { node scripts/verify-installed-continuity.mjs }
  if ($LASTEXITCODE -or $editor.HasExited) { throw 'Installed continuity scenario failed' }
} finally {
  try {
    if ($editor -and !$editor.HasExited) { Stop-Process -Id $editor.Id -Force; $editor.WaitForExit() }
  } finally {
    foreach ($entry in $policies) { Remove-ItemProperty @entry }
  }
}
