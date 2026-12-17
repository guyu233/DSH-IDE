/**
 * W4.1 M3 — startup window policy: pure decision (no IO).
 * Split from packages/host/src/kernel/config/startup-policy.ts. State IO lives in adapters/runtime/startup-store.ts.
 */
export const STARTUP_TARGETS = Object.freeze(['ide', 'desktop', 'last'])
export const DEFAULT_STARTUP_TARGET = 'desktop'
export const SURFACE_IDE = 'ide'
export const SURFACE_DESKTOP = 'desktop'

export function normalizeStartupTarget(value) {
	return typeof value === 'string' && (STARTUP_TARGETS as readonly string[]).includes(value) ? value : null
}

export function normalizeSurface(value) {
	return value === SURFACE_IDE || value === SURFACE_DESKTOP ? value : null
}

export function resolveStartupLaunch(input: { target?: string | null, lastSurface?: string | null } = {}) {
	const target = normalizeStartupTarget(input.target)
	const lastSurface = normalizeSurface(input.lastSurface)
	if (target === 'ide') return { launchIde: true, source: 'policy', target, lastSurface }
	if (target === 'desktop') return { launchIde: false, source: 'policy', target, lastSurface }
	if (target === 'last') return { launchIde: lastSurface === SURFACE_IDE, source: 'policy', target, lastSurface }
	return { launchIde: false, source: 'default', target: DEFAULT_STARTUP_TARGET, lastSurface }
}

export function restoreModeForStartupTarget(target) {
	const normalized = normalizeStartupTarget(target)
	if (normalized === 'ide' || normalized === 'last') return 'one'
	return null
}
