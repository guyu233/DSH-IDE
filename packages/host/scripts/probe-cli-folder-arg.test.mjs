#!/usr/bin/env node
/**
 * `dsh-ide <folder>` (and every Host folder open) must actually open the folder.
 *
 * Stock dev mode strips "the first non-option argument" assuming it is the app
 * location (`Electron . --flags`). DSH-IDE launches the borrowed Desktop
 * Electron runtime, which carries no app-path positional — so that strip ate
 * the user's folder and every launch fell back to an empty window. A DSH-IDE
 * launch is identified by its parent-pid handshake and must never strip.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { repoRoot: repo } = await import(new URL('../../../scripts/_paths.mjs', import.meta.url).href)
const helper = readFileSync(join(repo, 'packages/workbench/src/vs/platform/environment/node/argvHelper.ts'), 'utf8')
const launcher = readFileSync(join(repo, 'packages/host/src/adapters/runtime/launch.ts'), 'utf8')

// The dev strip must be gated on "not a DSH-IDE launch".
assert.match(
	helper,
	/const dshIdeLaunch = process\.env\['DSH_PARENT_PID'\] !== undefined[\s\S]*?startsWith\('--dsh-parent-pid='\)/,
	'DSH-IDE launches must be detected by the parent-pid handshake (env or --dsh-parent-pid=<pid>)',
)
assert.match(
	helper,
	/if \(process\.env\['VSCODE_DEV'\] && !dshIdeLaunch\) \{/,
	'dev app-path stripping must not run for DSH-IDE launches',
)

// The launcher really does pass the handshake (so the gate can see it).
assert.match(launcher, /`--dsh-parent-pid=\$\{parent\}`/, 'launcher passes --dsh-parent-pid=<pid>')
assert.match(launcher, /extraArgs/, 'launcher forwards the folder path as extra args')

// And the folder path must survive into the parsed args (stock extraction untouched).
const windowsMain = readFileSync(join(repo, 'packages/workbench/src/vs/platform/windows/electron-main/windowsMainService.ts'), 'utf8')
assert.match(windowsMain, /openConfig\.cli\._\.length \|\| openConfig\.cli\['folder-uri'\]/, 'CLI paths still drive getPathsToOpen')

console.log('OK cli folder arg: DSH-IDE launches keep the folder argument (no dev app-path strip)')
