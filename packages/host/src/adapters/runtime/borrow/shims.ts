/**
 * Windows-friendly shims under `%LOCALAPPDATA%/dsh-ide/bin`.
 *
 * Desktop's own `runtime/bin/node.cmd` sets ELECTRON_RUN_AS_NODE — wrong for the
 * IDE terminal. We point at primary-runtime `node.exe` / `python.exe` instead.
 * `pnpm` has only `pnpm.cjs`, so we wrap `node pnpm.cjs`.
 *
 * `dsh-ide.cmd` is IDE-owned (opens a folder via scripts/dsh-ide-open.mjs). Do
 * not hardlink Desktop's `dsh.cmd` — that CLI is for the Host process identity.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { shimBinDir } from './paths.ts'

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const openScript = join(pluginRoot, 'scripts', 'dsh-ide-open.mjs')

function writeCmd(file, body) {
	// Normalize first: templates already carry \r\n, so a naive replace would
	// produce \r\r\n and some cmd.exe builds mishandle the extra carriage return.
	writeFileSync(file, body.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n'), 'utf8')
}

/**
 * @param {{ node?: string | null, pnpm?: string | null, pnpx?: string | null, python?: string | null, git?: string | null, electron?: string | null, env?: NodeJS.ProcessEnv }} tools
 */
export function ensureToolShimBin(tools) {
	const bin = shimBinDir(tools.env)
	mkdirSync(bin, { recursive: true })
	const written = []

	if (tools.git && existsSync(tools.git)) {
		const gitCmd = join(bin, 'git.cmd')
		writeCmd(
			gitCmd,
			`@echo off\r\n"${tools.git}" %*\r\n`,
		)
		written.push({ id: 'shim:git.cmd', path: gitCmd })
	}

	if (tools.node && existsSync(tools.node)) {
		const nodeCmd = join(bin, 'node.cmd')
		writeCmd(
			nodeCmd,
			`@echo off\r\n"${tools.node}" %*\r\n`,
		)
		written.push({ id: 'shim:node.cmd', path: nodeCmd })
	}

	// `dsh-ide.cmd` must run with Electron-as-node: the Host peer shim re-exports
	// from `app.asar`, which plain node.exe cannot read. Electron patches fs for
	// asar, and ELECTRON_RUN_AS_NODE makes it behave as node for the CLI script.
	if (existsSync(openScript) && tools.electron && existsSync(tools.electron)) {
		const ideCmd = join(bin, 'dsh-ide.cmd')
		writeCmd(
			ideCmd,
			`@echo off\r\nset "ELECTRON_RUN_AS_NODE=1"\r\n"${tools.electron}" "${openScript}" %*\r\n`,
		)
		written.push({ id: 'shim:dsh-ide.cmd', path: ideCmd })
	} else if (existsSync(openScript) && tools.node && existsSync(tools.node)) {
		const ideCmd = join(bin, 'dsh-ide.cmd')
		writeCmd(
			ideCmd,
			`@echo off\r\n"${tools.node}" "${openScript}" %*\r\n`,
		)
		written.push({ id: 'shim:dsh-ide.cmd', path: ideCmd })
	}

	if (tools.python && existsSync(tools.python)) {
		const pythonCmd = join(bin, 'python.cmd')
		writeCmd(
			pythonCmd,
			`@echo off\r\n"${tools.python}" %*\r\n`,
		)
		written.push({ id: 'shim:python.cmd', path: pythonCmd })
		const pyCmd = join(bin, 'py.cmd')
		writeCmd(
			pyCmd,
			`@echo off\r\n"${tools.python}" %*\r\n`,
		)
		written.push({ id: 'shim:py.cmd', path: pyCmd })
	}

	if (tools.node && existsSync(tools.node) && tools.pnpm && existsSync(tools.pnpm)) {
		const pnpmCmd = join(bin, 'pnpm.cmd')
		writeCmd(
			pnpmCmd,
			`@echo off\r\n"${tools.node}" "${tools.pnpm}" %*\r\n`,
		)
		written.push({ id: 'shim:pnpm.cmd', path: pnpmCmd })
	}

	if (tools.node && existsSync(tools.node) && tools.pnpx && existsSync(tools.pnpx)) {
		const pnpxCmd = join(bin, 'pnpx.cmd')
		writeCmd(
			pnpxCmd,
			`@echo off\r\n"${tools.node}" "${tools.pnpx}" %*\r\n`,
		)
		written.push({ id: 'shim:pnpx.cmd', path: pnpxCmd })
	}

	return { dir: bin, written }
}
