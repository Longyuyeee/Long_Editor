param(
  [Parameter(Mandatory)][ValidateSet('nsis','msi')][string]$Format,
  [Parameter(Mandatory)][string]$ProgId,
  [Parameter(Mandatory)][string]$OpenKey,
  [Parameter(Mandatory)][string]$Fixture,
  [Parameter(Mandatory)][string]$Installer
)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true' -or $env:GH_TOKEN -or $env:GITHUB_TOKEN -or $env:SCENARIO -ne 'clean') {
  throw 'Disposable Windows only'
}
if ((Get-FileHash -LiteralPath $Installer).Hash -ne $env:INSTALLER_HASH) { throw 'Installer changed' }
$command = (Get-Item -LiteralPath $OpenKey).GetValue('')
if (!$command.Contains('%1') -or !$command.Contains('tauri-app.exe')) { throw "Missing open command for $ProgId" }
# ShellExecuteEx with an explicit class is equivalent to choosing this handler
# from Open with. No default is assigned and no file path is passed to a shell.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.ComponentModel;
public static class OpenWithEditor {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  struct Info {
    public uint cbSize, fMask;
    public IntPtr hwnd;
    public string verb, file, parameters, directory;
    public int show;
    public IntPtr instance, idList;
    public string appClass;
    public IntPtr key;
    public uint hotKey;
    public IntPtr icon, process;
  }
  [DllImport("shell32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  static extern bool ShellExecuteEx(ref Info info);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint GetProcessId(IntPtr handle);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  public static uint Open(string file,string appClass) {
    var info = new Info{cbSize=(uint)Marshal.SizeOf(typeof(Info)), fMask=0x00000541,
      verb="open", file=file, appClass=appClass, show=1};
    if(!ShellExecuteEx(ref info)) throw new Win32Exception(Marshal.GetLastWin32Error());
    try { return GetProcessId(info.process); }
    finally { CloseHandle(info.process); }
  }
}
'@
$evidence = [ordered]@{
  commit=$env:CANDIDATE_COMMIT; buildRun=$env:BUILD_RUN; buildResult=$env:BUILD_RESULT
  harness=$env:GITHUB_SHA; windows=$env:WINDOWS_BUILD; format=$Format; handler=$ProgId
  installer=$env:INSTALLER_HASH; payload=$env:PAYLOAD_HASH; before=(Get-FileHash $Fixture).Hash
  sourceUserContentIncluded=$false
}
foreach ($stage in @('edit','reopen')) {
  $editorId = [OpenWithEditor]::Open($Fixture, $ProgId)
  if (!$editorId) { throw 'Handler did not launch a process' }
  $process = Get-Process -Id $editorId
  if ($process.Path -ne $env:CONTINUITY_APP) { throw 'Shell started the wrong application' }
  try {
    node scripts/verify-clean-markdown.mjs $stage
    if ($LASTEXITCODE -or $process.HasExited) { throw "Clean install $stage failed" }
    $evidence[$stage] = (Get-FileHash $Fixture).Hash
  } finally {
    if (!$process.HasExited) { Stop-Process -Id $process.Id -Force; $process.WaitForExit() }
  }
  Start-Sleep -Seconds 3
}
if ($evidence.edit -eq $evidence.before -or $evidence.reopen -ne $evidence.edit) { throw 'Unexpected file change on reopen' }
if ($Format -eq 'nsis') {
  $uninstaller = Join-Path (Split-Path -Parent $env:CONTINUITY_APP) 'uninstall.exe'
  $remove = Start-Process -FilePath $uninstaller -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
} else {
  $remove = Start-Process -FilePath msiexec.exe -ArgumentList @('/x', ('"' + $Installer + '"'), '/qn','/norestart') -WindowStyle Hidden -Wait -PassThru
}
if ($remove.ExitCode -or (Test-Path $env:CONTINUITY_APP) -or (Test-Path -LiteralPath $OpenKey)) { throw 'Incomplete uninstall' }
$evidence.afterUninstall=(Get-FileHash $Fixture).Hash
if ($evidence.afterUninstall -ne $evidence.edit) { throw 'Uninstall changed the document' }
$evidence | ConvertTo-Json | Set-Content continuity-proof/clean.json
