/**
 * Enrolls the browser module system as ctx.modules. The shell must bootstrap it before Cordis can load
 * plugins. Reuse those same exports for the package's graph entry.
 * @see [Boot manifest injection](../../README.md#boot-manifest-injection)
 * @module @deepseek-ai/dsh-client-modules/client
 */
import type { Context } from '@deepseek-ai/cordis';
import { ClientModuleSystem } from './system.ts';
import type { ClientBootstrapModule, ClientModuleCreateOptions, ClientModuleLoaderTarget } from './manifest.ts';
export { ClientModuleSystem };
export { tearDownEntryFiber } from './entry-lifecycle.ts';
export type { ClientReleaseChange } from './release-change.ts';
export type { ClientEntries, ClientEntryState } from './entries.ts';
export { exactPackageSpecifier, parseBootManifest, parseDshClient, stripClientSuffix } from './manifest.ts';
export type { BootManifest, BootModuleRow, BootPluginRow, ClientBootstrapModule, ClientBundleRegistration, ClientIsolation, ClientModuleCreateOptions, ClientModuleLoader, ClientModuleLoaderTarget, ClientModuleRecord, ClientModuleSystemOptions, DshWindow, WebBootEntry, WebBootGraph, WebBootRelease, } from './manifest.ts';
/**
 * Build the live module system from the HTML facade's materialized modules bundle.
 * @param target - Stable registration facade whose pending queue becomes the live sink.
 * @param bootstrapModule - This bundle's id and already-materialized exports.
 * @param options - Raw boot graph, delivered manifests, and optional bundle transport.
 * @returns The created module system.
 */
export declare function createClientModuleSystem(target: ClientModuleLoaderTarget, bootstrapModule: ClientBootstrapModule, options: ClientModuleCreateOptions): ClientModuleSystem;
/** Required service: the Loader whose internal module system and synced configuration this plugin publishes. */
export declare const inject: string[];
/**
 * Enroll the kernel-built module system as `ctx.modules` and its synced configuration lookup as `ctx.config`.
 * @param ctx - client root context.
 */
export declare function apply(ctx: Context): void;
//# sourceMappingURL=index.d.ts.map