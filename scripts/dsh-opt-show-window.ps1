# Show the IDE's top-level window (launched with windowsHide) so native window
# resize in the CDP audits can find it (wave-2 used the same technique).
param([int]$TargetPid)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class WinShow {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  public struct RECT { public int L; public int T; public int R; public int B; }
}
"@
$script:found = [IntPtr]::Zero
$script:best = 0
$script:title = ''
$cb = [WinShow+EnumProc]{
  param($hwnd, $l)
  $p = 0
  [void][WinShow]::GetWindowThreadProcessId($hwnd, [ref]$p)
  if ($p -eq $TargetPid) {
    $sb = New-Object System.Text.StringBuilder 512
    [void][WinShow]::GetWindowText($hwnd, $sb, 512)
    $t = $sb.ToString()
    $r = New-Object WinShow+RECT
    [void][WinShow]::GetWindowRect($hwnd, [ref]$r)
    $area = ($r.R - $r.L) * ($r.B - $r.T)
    # Prefer a visible titled window; otherwise the largest titled window.
    if ($t.Length -gt 0 -and ($script:found -eq [IntPtr]::Zero -or $area -gt $script:best)) {
      $script:best = $area
      $script:found = $hwnd
      $script:title = $t
    }
  }
  return $true
}
[void][WinShow]::EnumWindows($cb, [IntPtr]::Zero)
if ($script:found -eq [IntPtr]::Zero) { Write-Output 'NO_WINDOW'; exit 1 }
[void][WinShow]::ShowWindow($script:found, 9)
Start-Sleep -Milliseconds 250
Write-Output ("shown hwnd={0} visible={1} title={2}" -f $script:found, [WinShow]::IsWindowVisible($script:found), $script:title)
