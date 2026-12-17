/**
 * W4.1 M3 — 配置权威：appDir 裁决 + startup-window 政策 view/write（纯，无 IO）。
 * 只经 StateStorePort / AppDirPort。
 */
import type { AppDirPort, StateStorePort, StartupTarget, StartupView, Surface } from '../ports.ts'
import { DEFAULT_STARTUP_TARGET, normalizeStartupTarget, resolveStartupLaunch } from './startup-policy.ts'

export interface ConfigAuthority {
	getAppDir(): string | null
	getStartup(): StartupView
	setStartup(value: unknown): any
	noteSurface(surface: Surface): any
}

export function createConfigAuthority(deps: { state: StateStorePort; appDir: AppDirPort; pluginRoot: string; configured?: string }): ConfigAuthority {
	const { state, appDir, pluginRoot, configured } = deps

	function getStartup(): StartupView {
		const stored = state.readStartupState()
		const policy = resolveStartupLaunch({ ...stored })
		return {
			target: policy.target as StartupTarget,
			defaultTarget: DEFAULT_STARTUP_TARGET,
			lastSurface: policy.lastSurface,
			launchIde: policy.launchIde,
			source: policy.source as 'policy' | 'default',
		}
	}

	function setStartup(value: unknown) {
		const target = normalizeStartupTarget(value)
		if (!target) {
			return { ok: false, code: 'bad-request', error: `unknown startup target: ${String(value)}` }
		}
		const outcome = state.writeStartupState({ target: target as StartupTarget })
		if (!outcome.ok) return { ok: false, code: outcome.code ?? 'write-failed', error: outcome.error }
		return { ok: true, ...getStartup() }
	}

	function noteSurface(surface: Surface) {
		return state.writeStartupState({ lastSurface: surface })
	}

	return {
		getAppDir() {
			return appDir.resolve({ configured, pluginRoot })
		},
		getStartup,
		setStartup,
		noteSurface,
	}
}
