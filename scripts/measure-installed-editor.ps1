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
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int processId);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder title, int size);
  delegate bool Callback(IntPtr hwnd, IntPtr context);
  [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr context);
  public static long Library(int id) {
    var windows = new System.Collections.Generic.List<long>();
    EnumWindows((hwnd, unused) => {
      int pid;
      GetWindowThreadProcessId(hwnd, out pid);
      if (pid != id) return true;
      var title = new System.Text.StringBuilder(256);
      GetWindowText(hwnd, title, title.Capacity);
      if (title.ToString() == "Long编辑·md助手") windows.Add(hwnd.ToInt64());
      return true;
    }, IntPtr.Zero);
    if (windows.Count != 1) throw new InvalidOperationException("Expected one installed library window, got " + windows.Count);
    return windows[0];
  }
}
'@
$editor = Get-Process -Id $EditorProcess
if ($editor.Path -ne $env:CONTINUITY_APP) { throw 'Unexpected process' }
$handle = [IntPtr]([WindowStatus]::Library($EditorProcess))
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
  hwnd = $handle.ToInt64()
  initialProcessWindow = $env:CONTINUITY_HWND
  visible = [WindowStatus]::IsWindowVisible($handle)
  minimized = [WindowStatus]::IsIconic($handle)
  processes = @(Get-ProcessSample $EditorProcess)
} | ConvertTo-Json -Depth 4 -Compress
