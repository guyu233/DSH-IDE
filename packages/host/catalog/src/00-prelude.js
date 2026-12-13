(() => {
// Editor = DSH open-in-app × VS Code open-folder.
//
//   1) open-in-app half: selectSessionDirectory → POST { app, path }
//   2) VS Code half:     Host spawns  <ide> … <path>  (same as `code <folder>`)
//
// Create-or-focus is VS Code's single-instance job; we do not track windows.
// Official `/open-in-app/open` catalog can't list this fork, so the wire is
// `/dsh-ide/launch` with the same { app, path } shape.
const NS = 'dsh-ide'
const APP_ID = 'dsh-ide'
const LAUNCH_ROUTE = '/dsh-ide/launch'
const STARTUP_ROUTE = '/dsh-ide/startup'
const EDITOR_AI_ROUTE = '/dsh-ide/editor-ai'
const EDITOR_AI_KINDS = Object.freeze(['tab', 'inlineEdit'])
const LAUNCH_TIMEOUT_MS = 20_000
/** Last resolved routes for getEditorModel / lazy UI (kind → route). */
const lastEditorAiRoutes = { tab: null, inlineEdit: null }
let React
let launchBusy = false
let launchRevision = 0

const launchListeners = new Set()
const pendingControllers = new Set()
/**
 * Reset per-mount launch state. The four counters/sets below are module-level
 * only because the ModuleLoader loads one browser module per package; they
 * must be cleared when installBridge() unmounts, or a second apply() in the
 * same page sees a stale busy flag and a dead listener set.
 */
function resetBridgeState() {
	launchBusy = false
	launchRevision = 0
	launchListeners.clear()
	pendingControllers.clear()
	// Editor-AI route cache is per-mount: a stale route would pin the previous
	// Host generation's model after remount. Cleared with the rest (LAYERS.md).
	lastEditorAiRoutes.tab = null
	lastEditorAiRoutes.inlineEdit = null
}
const launchStore = {
	getSnapshot: () => launchRevision,
	subscribe(listener) {
		launchListeners.add(listener)
		return () => launchListeners.delete(listener)
	},
	publish() {
		for (const listener of [...launchListeners]) listener()
	},
}

// Runtime strings (ModuleLoader browser half cannot require package JSON).
// Catalog/meta truth stays in catalog/locale/*.json - regenerate via scripts/sync-client-locale.mjs.