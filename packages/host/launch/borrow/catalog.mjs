/**
 * Declarative catalog of everything this plugin borrows from a DSH Desktop install.
 *
 * kinds:
 * - `link-into-app`  hardlink/copy a physical file into the IDE app tree
 * - `path`           resolve an absolute path only (no copy); recorded in the manifest
 * - `prune-app`      delete redundant local copies once the borrow succeeded
 */
import { INSTALL_REL } from './paths.mjs'

/** Physical natives / tools linked into the IDE application directory. */
export const LINK_INTO_APP = [
	{
		id: 'ripgrep',
		group: 'search',
		from: [...INSTALL_REL.unpackedModules, '@vscode', 'ripgrep-win32-x64', 'bin', 'rg.exe'],
		to: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'win32-x64', 'rg.exe'],
	},
	{
		id: 'node-pty:conpty',
		group: 'terminal',
		from: [...INSTALL_REL.unpackedModules, 'node-pty', 'prebuilds', 'win32-x64', 'conpty.node'],
		to: ['node_modules', 'node-pty', 'build', 'Release', 'conpty.node'],
		backup: true,
		env: 'DSH_IDE_DSH_NODE_PTY',
	},
	{
		id: 'node-pty:conpty-console-list',
		group: 'terminal',
		from: [...INSTALL_REL.unpackedModules, 'node-pty', 'prebuilds', 'win32-x64', 'conpty_console_list.node'],
		to: ['node_modules', 'node-pty', 'build', 'Release', 'conpty_console_list.node'],
		backup: true,
		env: 'DSH_IDE_DSH_NODE_PTY',
	},
	// conpty.node resolves DLL relative to its own dir: build/Release/conpty/*.
	// Borrowing only into prebuilds/ leaves Terminal launch failing with
	// "Cannot find conpty.dll at …/build/Release/conpty/…".
	{
		id: 'node-pty:conpty.dll',
		group: 'terminal',
		from: [...INSTALL_REL.unpackedModules, 'node-pty', 'prebuilds', 'win32-x64', 'conpty', 'conpty.dll'],
		to: ['node_modules', 'node-pty', 'build', 'Release', 'conpty', 'conpty.dll'],
		backup: true,
		env: 'DSH_IDE_DSH_NODE_PTY',
	},
	{
		id: 'node-pty:OpenConsole.exe',
		group: 'terminal',
		from: [...INSTALL_REL.unpackedModules, 'node-pty', 'prebuilds', 'win32-x64', 'conpty', 'OpenConsole.exe'],
		to: ['node_modules', 'node-pty', 'build', 'Release', 'conpty', 'OpenConsole.exe'],
		backup: true,
		env: 'DSH_IDE_DSH_NODE_PTY',
	},
]

/**
 * Path-only borrows: stay in the Desktop install; consumers read absolute paths
 * from the borrow manifest / launch env.
 *
 * Rows with `systemCommand` resolve via PATH (same idea as DSH
 * `resolveExecutable`) — Desktop does not ship that binary.
 */
export const PATH_ONLY = [
	{
		id: 'git',
		group: 'system',
		systemCommand: 'git',
		envKey: 'DSH_IDE_BORROWED_GIT',
	},
	{
		id: 'node',
		group: 'primary-runtime',
		from: INSTALL_REL.node,
		envKey: 'DSH_IDE_BORROWED_NODE',
	},
	{
		id: 'pnpm',
		group: 'primary-runtime',
		from: INSTALL_REL.pnpmEntry,
		envKey: 'DSH_IDE_BORROWED_PNPM',
	},
	{
		id: 'pnpx',
		group: 'primary-runtime',
		from: INSTALL_REL.pnpxEntry,
		envKey: 'DSH_IDE_BORROWED_PNPX',
	},
	{
		id: 'python',
		group: 'primary-runtime',
		from: INSTALL_REL.python,
		envKey: 'DSH_IDE_BORROWED_PYTHON',
	},
	{
		id: 'dshCliBin',
		group: 'cli',
		from: INSTALL_REL.dshCliBin,
		envKey: 'DSH_IDE_BORROWED_DSH_CLI_BIN',
	},
	{
		id: 'clientModules',
		group: 'client',
		from: INSTALL_REL.deepseekModules,
		envKey: 'DSH_IDE_BORROWED_CLIENT_MODULES',
	},
	{
		id: 'asarRoot',
		group: 'client',
		from: INSTALL_REL.asar,
		envKey: 'DSH_IDE_BORROWED_ASAR',
	},
	{
		id: 'unpackedRoot',
		group: 'client',
		from: INSTALL_REL.unpackedRoot,
		envKey: 'DSH_IDE_BORROWED_UNPACKED',
	},
	{
		id: 'versionsJson',
		group: 'meta',
		from: INSTALL_REL.versionsJson,
		envKey: 'DSH_IDE_BORROWED_VERSIONS_JSON',
	},
	{
		id: 'runtimeJson',
		group: 'meta',
		from: INSTALL_REL.runtimeJson,
		envKey: 'DSH_IDE_BORROWED_RUNTIME_JSON',
	},
	{
		id: 'primaryRuntimeRoot',
		group: 'primary-runtime',
		from: INSTALL_REL.primaryRuntime,
		envKey: 'DSH_IDE_BORROWED_PRIMARY_RUNTIME',
	},
]

/**
 * After a successful link-into-app borrow, drop multi-arch / foreign copies that
 * the IDE no longer needs on this machine. Paths are relative to appDir.
 */
export const PRUNE_AFTER_BORROW = [
	{
		id: 'ripgrep:win32-arm64',
		when: 'ripgrep',
		path: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'win32-arm64'],
	},
	{
		id: 'ripgrep:win32-ia32',
		when: 'ripgrep',
		path: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'win32-ia32'],
	},
	{
		id: 'ripgrep:darwin-arm64',
		when: 'ripgrep',
		path: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'darwin-arm64'],
	},
	{
		id: 'ripgrep:darwin-x64',
		when: 'ripgrep',
		path: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'darwin-x64'],
	},
	{
		id: 'ripgrep:linux-arm64',
		when: 'ripgrep',
		path: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'linux-arm64'],
	},
	{
		id: 'ripgrep:linux-x64',
		when: 'ripgrep',
		path: ['node_modules', '@vscode', 'ripgrep-universal', 'bin', 'linux-x64'],
	},
	{
		id: 'node-pty:prebuilds:darwin-arm64',
		when: 'node-pty:conpty',
		path: ['node_modules', 'node-pty', 'prebuilds', 'darwin-arm64'],
	},
	{
		id: 'node-pty:prebuilds:darwin-x64',
		when: 'node-pty:conpty',
		path: ['node_modules', 'node-pty', 'prebuilds', 'darwin-x64'],
	},
	{
		id: 'node-pty:prebuilds:linux-arm64',
		when: 'node-pty:conpty',
		path: ['node_modules', 'node-pty', 'prebuilds', 'linux-arm64'],
	},
	{
		id: 'node-pty:prebuilds:linux-x64',
		when: 'node-pty:conpty',
		path: ['node_modules', 'node-pty', 'prebuilds', 'linux-x64'],
	},
	{
		id: 'node-pty:prebuilds:win32-arm64',
		when: 'node-pty:conpty',
		path: ['node_modules', 'node-pty', 'prebuilds', 'win32-arm64'],
	},
	{
		id: 'node-pty:third_party:conpty:win10-arm64',
		when: 'node-pty:conpty',
		/** Parent of versioned conpty trees; drop every nested `win10-arm64`. */
		path: ['node_modules', 'node-pty', 'third_party', 'conpty'],
		deleteNamed: 'win10-arm64',
	},
]
