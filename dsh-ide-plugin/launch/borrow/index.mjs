/**
 * DSH Desktop resource borrow layer — install-time only (γ).
 *
 *   discoverDsh() → materializeBorrow({ root, version, appDir })
 *
 * Runtime hot path reads ready-stamp + borrow-manifest; it must not call materialize.
 * IDE reads borrow-manifest.json / DSH_IDE_BORROWED_* env after launch.
 */
export { discoverDsh } from './discover.mjs'
export {
	EXE_NAME,
	borrowManifestPath,
	readyStampPath,
	shimBinDir,
	stateRoot,
	userDataDir,
	extensionsDir,
} from './paths.mjs'
export { LINK_INTO_APP, PATH_ONLY, PRUNE_AFTER_BORROW } from './catalog.mjs'
export { materializeBorrow, readBorrowManifest } from './materialize.mjs'
export { resolveSystemExecutable } from './system-path.mjs'
