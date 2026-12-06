/**
 * Bring an existing IDE main process to the foreground without spawning.
 * Cursor does this in-process; we only have a pid across the Door boundary.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { trace } from './trace.mjs'

const execFileAsync = promisify(execFile)

/**
 * @param {number} pid
 * @returns {Promise<boolean>}
 */
export async function focusProcessWindows(pid) {
	if (typeof pid !== 'number' || pid <= 0) return false
	const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DshFocus {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
  public static void Focus(IntPtr h) {
    if (IsIconic(h)) ShowWindowAsync(h, 9);
    SetForegroundWindow(h);
  }
}
"@
$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue
if ($null -eq $p) { exit 1 }
$h = $p.MainWindowHandle
if ($h -eq [IntPtr]::Zero) { exit 2 }
[DshFocus]::Focus($h)
`
	try {
		await execFileAsync(
			'powershell.exe',
			['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
			{ windowsHide: true, timeout: 4000 },
		)
		trace(`focus-window pid=${pid}`)
		return true
	} catch (error) {
		trace(`focus-window failed pid=${pid}: ${error?.message ?? error}`)
		return false
	}
}
