param([Parameter(Mandatory)][int]$EditorProcess)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Isolated runner required' }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class WindowStatus {
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
}
'@
$editor = Get-Process -Id $EditorProcess
if ($editor.Path -ne $env:CONTINUITY_APP) { throw 'Unexpected process' }
$handle = [IntPtr]([long]$env:CONTINUITY_HWND)
if (![WindowStatus]::IsWindow($handle)) { throw 'Editor window missing' }
$processes = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe' or Name='tauri-app.exe'")
function Get-ProcessSample([int]$Parent) {
  $info = $processes | Where-Object ProcessId -eq $Parent
  $role = if ($Parent -eq $EditorProcess) { 'main' } elseif ($info.CommandLine -match '--type=([\w-]+)') { $Matches[1] } else { 'browser' }
  [ordered]@{
    type = $role
    id = $Parent
    start = $info.CreationDate.ToUniversalTime().Ticks.ToString()
    ticks = [long]$info.KernelModeTime + [long]$info.UserModeTime
    workingSetBytes = [long]$info.WorkingSetSize
    version = (Get-Process -Id $Parent).FileVersion
  }
  foreach ($child in $processes | Where-Object ParentProcessId -eq $Parent) { Get-ProcessSample $child.ProcessId }
}
[ordered]@{
  ms = [Environment]::TickCount64
  visible = [WindowStatus]::IsWindowVisible($handle)
  minimized = [WindowStatus]::IsIconic($handle)
  processes = @(Get-ProcessSample $EditorProcess)
} | ConvertTo-Json -Depth 4 -Compress
