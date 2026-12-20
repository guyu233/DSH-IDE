/**
 * W4.1 M3 — 配置权威：appDir 裁决 + startup-window 政策 view/write（纯，无 IO）。
 * 只经 StateStorePort / AppDirPort。
 */
import type { AppDirPort, StateStorePort, StartupTarget, StartupView, StartupWriteOutcome } from '../ports.ts'
import { DEFAULT_STARTUP_TARGET, normalizeStartupTarget, resolveStartupLaunch } from './startup-policy.ts'

export interface ConfigAuthority {
	getAppDir(): string | null
	getStartup(): StartupView
	setStartup(value: unknown): StartupWriteOutcome
}

export function createConfigAuthority(deps: { state: StateStorePort; appDir: AppDirPort }): ConfigAuthority {
	const { state, appDir } = deps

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


	return {
		getAppDir() {
			return appDir.resolve({})
		},
		getStartup,
		setStartup,
	}
}
