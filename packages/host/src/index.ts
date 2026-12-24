/**
 * dsh-ide Host plugin — composition root only.
 *
 * One apply() reads: createRuntimeAdapter → createKernel → createBridgeAdapter
 * → createDshChannelAdapter. Everything else is injected through kernel ports.
 * Layers (boundaries must not cross):
 *   catalog/  L1 product entry in DSH pages (client + locale)
 *   kernel/   pure kernel modules (five: lifecycle/process/config/capability/bridge)
 *   adapters/ runtime (borrow/launch/state), dsh-channel (EditorPeer/agent), bridge (command bus)
 *   shared/   non-business helpers (trace, host-safe faults, Host-package fallback)
 *
 * Ownership: inbox is created by createKernel (kernel.broker) and given to Peer + Agent.
 * Install prepare runs on apply (plugin enable) — not on menu click.
 *
 * Host isolation: plugin faults must never become Desktop Host uncaughtExceptions.
 * Sync throw from `apply` = Cordis enable failure (plugin-only). Async paths report
 * PLUGIN FAULT via shared/host-safe.mjs and keep DSH running.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRuntimeAdapter } from './adapters/runtime/runtime-adapter.ts'
import { resolveIdeLocale, seedLanguagePacks } from './adapters/runtime/locale-mirror.ts'
import { userDataDir } from './adapters/runtime/borrow/paths.ts'
import { writeRuntimeSettings, type RuntimeLshValues } from './adapters/runtime/runtime-settings.ts'
import { createKernel } from './kernel/create.ts'
import { createBridgeAdapter } from './adapters/bridge/command-bus.ts'
import { createDshChannelAdapter } from './adapters/dsh-channel/dsh-channel-adapter.ts'
import { formatPluginError, reportPluginFault } from './shared/host-safe.ts'
import { trace } from './shared/trace.ts'

// src/index.ts lives one level below the plugin root (dist/index.js mirrors it)
const here = join(dirname(fileURLToPath(import.meta.url)), '..')

export const name = 'dsh-ide'
export const inject = ['webServer', 'connection', 'connection.authentication']
export { Config } from './config.ts'

export function apply(ctx, config: { appDir?: string; lshIdleMinutes?: number; lshMaxServers?: number; lshStartupTimeoutMs?: number; lshWatchdogMs?: number; lshDiagnosticQuietMs?: number; lshDiagnosticMaxMs?: number; lshLanguages?: string; backgroundIdleMinutes?: number; backgroundAutoOpenWindow?: boolean } = {}) {
	const settings = config ?? {}
	const osLanguages = (() => {
		const tags = []
		try {
			if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
				const tag = Intl.DateTimeFormat().resolvedOptions().locale
				if (typeof tag === 'string' && tag) tags.push(tag)
			}
		} catch { /* Intl unavailable */ }
		const lang = typeof process.env.LANG === 'string' ? process.env.LANG.split('.')[0].replace('_', '-') : ''
		if (lang && !tags.includes(lang)) tags.push(lang)
		return tags
	})()
	// AO-16: DSH locale.preference is the single language source; read through
	// the optional settings service (ctx.get('settings')), never a value import.
	const readPreference = (): string | undefined => {
		try {
			const forms = ctx.get('settings')
			const row = forms?.describe?.().find((entry) => entry?.ns === 'locale')
			const preference = row?.value?.preference
			return typeof preference === 'string' ? preference : undefined
		} catch (error) {
			trace('locale read failed: ' + String(error))
			return undefined
		}
	}
	let lastPreference = readPreference()
	const runtime = createRuntimeAdapter({
		pluginRoot: here,
		configuredAppDir: settings.appDir,
		locale: { read: () => resolveIdeLocale(lastPreference, osLanguages) },
		// AO-17 P2: optional LSH settings (config keys are validated by the schema; pass only finite numbers).
		lsh: { idleMs: typeof settings.lshIdleMinutes === 'number' && Number.isFinite(settings.lshIdleMinutes) ? settings.lshIdleMinutes * 60000 : undefined, maxServers: typeof settings.lshMaxServers === 'number' && Number.isFinite(settings.lshMaxServers) ? settings.lshMaxServers : undefined, startupTimeoutMs: typeof (settings as { lshStartupTimeoutMs?: number }).lshStartupTimeoutMs === 'number' && Number.isFinite((settings as { lshStartupTimeoutMs?: number }).lshStartupTimeoutMs) ? (settings as { lshStartupTimeoutMs?: number }).lshStartupTimeoutMs : undefined, watchdogMs: typeof settings.lshWatchdogMs === 'number' && Number.isFinite(settings.lshWatchdogMs) ? settings.lshWatchdogMs : undefined, diagnosticQuietMs: typeof settings.lshDiagnosticQuietMs === 'number' && Number.isFinite(settings.lshDiagnosticQuietMs) ? settings.lshDiagnosticQuietMs : undefined, diagnosticMaxMs: typeof settings.lshDiagnosticMaxMs === 'number' && Number.isFinite(settings.lshDiagnosticMaxMs) ? settings.lshDiagnosticMaxMs : undefined, languages: typeof settings.lshLanguages === 'string' && settings.lshLanguages.trim() !== '' ? settings.lshLanguages : undefined },
		// AO-17 P1 batch 17: optional background core idle window (minutes → ms); invalid omitted, IDE defaults to 30 min.
		background: { idleMs: typeof settings.backgroundIdleMinutes === 'number' && Number.isFinite(settings.backgroundIdleMinutes) && settings.backgroundIdleMinutes > 0 ? settings.backgroundIdleMinutes * 60000 : undefined, autoOpenWindow: typeof settings.backgroundAutoOpenWindow === 'boolean' ? settings.backgroundAutoOpenWindow : undefined },
	})
	const kernel = createKernel({ runtime, clock: { now: () => Date.now() }, trace })
	const broker = kernel.broker
	const bridge = createBridgeAdapter({ broker, isSurfaceClosed: kernel.getIdeSurfaceClosed })
	const dsh = createDshChannelAdapter(ctx, { kernel, broker, bridge })

	const startup = kernel.getStartup()
	trace(`apply start appDir=${kernel.appDir ?? '(pending install)'} startup=${startup.target} launchIde=${startup.launchIde} source=${startup.source}`)

	// Wire Host peerDependencies into plugin node_modules before apply uses them.
	// Fail closed: missing peers ⇒ plugin must not load a half-working Agent surface.
	const peers = runtime.install.ensureHostPeers({ pluginRoot: here })
	if (!peers.ok) {
		const error = /* plain-error: local invariant message text preserved (H21) */ new Error(`dsh-ide: host peers required before apply (${peers.error})`)
		reportPluginFault('apply/host-peers', error)
		// Sync throw → Cordis disables this plugin only; Host keeps running.
		throw error
	}
	trace(`host peers ready: ${peers.linked.map((row) => `${row.name}:${row.action}`).join(',')}`)

	ctx.effect(() => () => {
		try {
			broker.dispose()
		} catch (error) {
			reportPluginFault('apply/inbox-dispose', error)
		}
	}, 'dsh-ide: inbox')

	// IDE→Host: the editor surface closed. This is the fact `startupWindow: last`
	// resumes from; on platforms where the editor app outlives its last window,
	// process exit cannot carry it.
	ctx.effect(() => broker.subscribeNotify((event) => {
		if (event?.kind === 'ide.expected.exit') { kernel.noteExpectedExit?.(); return }
		if (event?.kind !== 'ide.surface.closed') return
		kernel.noteIdeSurfaceClosed()
	}), 'dsh-ide: surface-close notify')

	// AO-16: settings language switch → refresh languagepacks.json → restart
	// the live IDE with all windows restored. Failures are traced only.
	let localeDisposed = false
	ctx.effect(() => {
		localeDisposed = false
		const stop = ctx.on('settings/document-updated', (ns) => {
			if (ns !== 'locale' || localeDisposed) return
			const next = readPreference()
			if (next === lastPreference) return
			lastPreference = next
			trace(`locale preference changed to ${next ?? '(unset)'} ide=${resolveIdeLocale(next, osLanguages)}`)
			try {
				const appDir = kernel.appDir
				if (appDir) {
					const seeded = seedLanguagePacks({ appDir, userDataDir: userDataDir() })
					trace(`locale mirror refresh ok=${seeded.ok} seeded=${seeded.seeded.join(',') || '(none)'} compat=${seeded.compat.join(',') || '(none)'} rejected=${seeded.rejected.length} error=${seeded.error ?? '(none)'}`)
				}
			} catch (error) {
				trace(`locale mirror refresh failed: ${error}`)
			}
			const pid = kernel.getIdePid()
			if (!pid || !runtime.process.isAlive(pid)) return
			void kernel.restartForLocale?.('locale-change').catch((error) => trace(`locale restart failed: ${error}`))
		})
		return () => {
			localeDisposed = true
			stop?.()
		}
	}, 'dsh-ide: locale mirror')
	// AO-17 P2 batch 31: publish `lsh.*` so a *running* IDE applies them without a relaunch (plan 33 §7.3).
	// The document is rewritten only when its text changes; a settings change or a write failure is traced only.
	const readLshValues = (): RuntimeLshValues => {
		try {
			// Plugin row id is `dsh-ide` (cordis.patch.yml); match by row id first, then by presence of an lsh* key.
			const rows = (ctx.get('settings')?.describe?.() ?? []) as Array<{ ns?: string; value?: Record<string, unknown> }>
			const row = rows.find((entry) => entry?.ns === 'dsh-ide' && entry?.value !== null && entry?.value !== undefined)
				?? rows.find((entry) => entry?.value !== null && entry?.value !== undefined
					&& ('lshIdleMinutes' in entry.value || 'lshMaxServers' in entry.value || 'lshStartupTimeoutMs' in entry.value || 'lshWatchdogMs' in entry.value || 'lshDiagnosticQuietMs' in entry.value || 'lshDiagnosticMaxMs' in entry.value || 'lshLanguages' in entry.value))
			const value: Record<string, unknown> = row?.value ?? (settings as unknown as Record<string, unknown>)
			const num = (k: string): number | undefined => (typeof value[k] === 'number' ? value[k] as number : undefined)
			return { lshIdleMinutes: num('lshIdleMinutes'), lshMaxServers: num('lshMaxServers'), lshStartupTimeoutMs: num('lshStartupTimeoutMs'), lshWatchdogMs: num('lshWatchdogMs'), lshDiagnosticQuietMs: num('lshDiagnosticQuietMs'), lshDiagnosticMaxMs: num('lshDiagnosticMaxMs'), lshLanguages: typeof value.lshLanguages === 'string' ? value.lshLanguages : undefined }
		} catch (error) {
			trace(`runtime lsh settings read failed: ${String(error)}`)
			return {}
		}
	}

	let lastRuntimeSettingsText: string | undefined
	const publishRuntimeSettings = (): void => {
		const written = writeRuntimeSettings(userDataDir(), readLshValues())
		if ('error' in written) { trace(`runtime lsh settings write failed: ${written.error}`); return }
		if (written.text === lastRuntimeSettingsText) return
		lastRuntimeSettingsText = written.text
		trace(`runtime lsh settings published path=${written.path} text=${written.text.trim()}`)
	}
	publishRuntimeSettings()
	ctx.effect(() => {
		const stop = ctx.on('settings/document-updated', () => { publishRuntimeSettings() })
		return () => { stop?.() }
	}, 'dsh-ide: runtime lsh settings')

	ctx.effect(() => {
		let disposed = false
		void kernel.install('apply').then((outcome) => {
			if (disposed) return
			if (outcome.ok) {
				trace(`install ready appDir=${outcome.stamp?.appDir}`)
			} else {
				reportPluginFault('apply/install-prepare', /* plain-error: local invariant message text preserved (H21) */ new Error(String(outcome.error ?? 'install failed')))
			}
		}).catch((error) => {
			if (!disposed) reportPluginFault('apply/install-prepare', error)
		})
		return () => {
			disposed = true
		}
	}, 'dsh-ide: install-prepare')

	try {
		dsh.attachPeer()
		dsh.attachAgent()
	} catch (error) {
		reportPluginFault('apply/attach', error)
		throw /* plain-error: local invariant message text preserved (H21) */ new Error(`dsh-ide: apply failed — ${formatPluginError(error).split('\n')[0]}`, { cause: error })
	}
}
