/**
 * Loads browser plugins for the Cordis Loader. Registration defers module execution until first import.
 * Synchronous require can only use registered factories, so dependencies and local chunks must register
 * first. Only immediately loaded rows can provide additional module IDs.
 * @see [Lazy-CJS model](../../README.md#lazy-cjs-model)
 */
export { NO_ISOLATION, exactPackageSpecifier, isClientIsolation, optionalStringArray, parseBootManifest, parseClientIsolation, parseDshClient, readRelease, stripClientSuffix, } from "../protocol.js";
//# sourceMappingURL=manifest.js.map