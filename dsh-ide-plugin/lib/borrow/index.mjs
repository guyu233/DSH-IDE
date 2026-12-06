/**
 * DSH Desktop resource borrow layer — the only Host entry for install-dir reuse.
 *
 *   discoverDsh() → materializeBorrow({ root, version, appDir })
 *
 * IDE reads borrow-manifest.json / DSH_IDE_BORROWED_* env after launch.
 */
export { discoverDsh, findInstallRoot, readElectronVersion } from './discover.mjs'
export {
	BORROW_MANIFEST_VERSION,
	ELECTRON_RESOURCE_FILES,
	ELECTRON_RUNTIME_FILES,
	EXE_NAME,
	INSTALL_REL,
	borrowManifestPath,
	runtimeDir,
	shimBinDir,
	stateRoot,
} from './paths.mjs'
export { LINK_INTO_APP, PATH_ONLY, PRUNE_AFTER_BORROW } from './catalog.mjs'
export { materializeBorrow, readBorrowManifest } from './materialize.mjs'
export { resolveSystemExecutable } from './system-path.mjs'
