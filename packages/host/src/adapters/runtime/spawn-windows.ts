/**
 * Windows IDE process create — direct child_process.spawn (W2 A1).
 *
 * The old short-lived PowerShell shell is gone: the spike showed its first-run
 * failure was a dangling payload junction, not nested spawn. The Host Electron
 * can spawn the borrowed Electron GUI directly (Q1 settled the direct spawn).
 *
 * The env drop list is kept: Electron identity vars plus VS Code IPC markers
 * that belong to the parent must not reach the IDE GUI child.
 */
import { spawn } from 'node:child_process'

/** Parent-only identity markers that must never reach the IDE GUI child. */
export const WINDOWS_IDE_ENV_DROP = [
	'ELECTRON_RUN_AS_NODE',
	'ELECTRON_NO_ATTACH_CONSOLE',
	'ELECTRON_FORCE_IS_PACKAGED',
	'VSCODE_IPC_HOOK',
	'VSCODE_ESM_ENTRYPOINT',
	'VSCODE_PID',
	'VSCODE_NLS_CONFIG',
	'VSCODE_CODE_CACHE_PATH',
	'VSCODE_PROCESS_TITLE',
	'VSCODE_HANDLES_UNCAUGHT_ERRORS',
	'VSCODE_CRASH_REPORTER_PROCESS_TYPE',
	'VSCODE_CWD',
	'CHROME_CRASHPAD_PIPE_NAME',
]

/**
 * @param {string} exe absolute path to the IDE Electron binary
 * @param {string[]} args GUI argv (no cli.js; no ELECTRON_RUN_AS_NODE)
 * @param {{ cwd: string, env: Record<string, string> }} options
 * @returns {{ pid: number, child: import('node:child_process').ChildProcess }}
 */
export function spawnWindowsIde(exe, args, { cwd, env }) {
	const cleaned: Record<string, string> = {}
	for (const [name, value] of Object.entries(env ?? {})) {
		if (typeof value !== 'string') continue
		if (WINDOWS_IDE_ENV_DROP.includes(name.toUpperCase())) continue
		cleaned[name] = value
	}
	const child = spawn(exe, args, {
		cwd,
		env: cleaned,
		detached: true,
		stdio: 'ignore',
		// Do NOT set windowsHide: true here. On Windows libuv maps it to
		// STARTUPINFO.wShowWindow = SW_HIDE, and Electron's first ShowWindow
		// ignores the app's own nCmdShow — the IDE window stays hidden forever.
		// Only this GUI spawn must omit it; CLI/console children keep windowsHide.
	})
	const pid = child.pid
	if (!Number.isInteger(pid) || pid <= 0) {
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`Windows IDE direct spawn returned invalid pid: ${JSON.stringify(pid)}`)
	}
	child.unref?.()
	return { pid, child }
}
