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
import { shimBinDir } from './paths.mjs'

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const openScript = join(pluginRoot, 'scripts', 'dsh-ide-open.mjs')

function writeCmd(file, body) {
	writeFileSync(file, body.replace(/\n/g, '\r\n'), 'utf8')
}

/**
 * @param {{ node?: string | null, pnpm?: string | null, pnpx?: string | null, python?: string | null, git?: string | null, env?: NodeJS.ProcessEnv }} tools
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

		if (existsSync(openScript)) {
			const ideCmd = join(bin, 'dsh-ide.cmd')
			writeCmd(
				ideCmd,
				`@echo off\r\n"${tools.node}" "${openScript}" %*\r\n`,
			)
			written.push({ id: 'shim:dsh-ide.cmd', path: ideCmd })
		}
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
