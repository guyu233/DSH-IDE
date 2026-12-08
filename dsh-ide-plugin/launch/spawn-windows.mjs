/**
 * Windows IDE process create.
 *
 * `child_process.spawn` of the borrowed Electron from inside the Host Electron
 * process fails to boot the workbench (no `code.lock`, no main log). Creating
 * via a short-lived PowerShell `Start-Process` that has already stamped the
 * launch env avoids that nesting failure.
 *
 * Do **not** use Win32_Process.Create: on modern Windows it does not inherit
 * Process-scoped env vars set in PowerShell, which dropped VSCODE_DEV and
 * blanked the checkout workbench (no CSS import map).
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function psSingleQuote(value) {
	return `'${String(value).replace(/'/g, "''")}'`
}

/**
 * @param {string} exe absolute path to the IDE Electron binary
 * @param {string[]} args GUI argv (no cli.js; no ELECTRON_RUN_AS_NODE)
 * @param {{ cwd: string, env: Record<string, string> }} options
 * @returns {{ pid: number }}
 */
export function spawnWindowsIde(exe, args, { cwd, env }) {
	const drop = [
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

	const setLines = Object.entries(env)
		.filter(([name, value]) => typeof value === 'string' && !drop.includes(name.toUpperCase()))
		.map(([name, value]) => `Set-Item -LiteralPath Env:${psSingleQuote(name)} -Value ${psSingleQuote(value)}`)

	const argList = args.map(a => psSingleQuote(a)).join(', ')
	const dir = mkdtempSync(join(tmpdir(), 'dsh-ide-launch-'))
	const psPath = join(dir, 'create.ps1')
	writeFileSync(
		psPath,
		`
foreach ($name in @(${drop.map(psSingleQuote).join(',')})) {
  Remove-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue
}
${setLines.join('\n')}
$p = Start-Process -FilePath ${psSingleQuote(exe)} -ArgumentList @(${argList}) -WorkingDirectory ${psSingleQuote(cwd)} -PassThru
if ($null -eq $p) { throw 'Start-Process failed' }
Write-Output $p.Id
`,
		'utf8',
	)

	try {
		const raw = execFileSync(
			'powershell.exe',
			['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath],
			{ encoding: 'utf8', windowsHide: true },
		).trim()
		const pid = Number(raw.split(/\r?\n/).filter(Boolean).at(-1))
		if (!Number.isInteger(pid) || pid <= 0) {
			throw new Error(`Windows IDE Start-Process returned invalid pid: ${JSON.stringify(raw)}`)
		}
		return { pid }
	} finally {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* ignore */
		}
	}
}

/** Ensure temp root exists for probes / debugging. */
export function ensureLaunchTempRoot() {
	const root = join(tmpdir(), 'dsh-ide-launch')
	mkdirSync(root, { recursive: true })
	return root
}
