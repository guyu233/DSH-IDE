/**
 * Web boot protocol of the client module system, shared by its Host and Client
 * halves: the `__DSH_BOOT__` wire types the Host half composes, the parsed
 * views and parser the Client half reads them through, and the `dsh.client`
 * declaration, isolation-mode, and module-specifier validators both halves and
 * the Client build preset apply.
 *
 * The module imports no Node built-in, no DOM global, and no runtime code of
 * either half, so the Host and Client projects both compile it.
 * @module @deepseek-ai/dsh-client-modules/src/protocol
 */
import type { SyncedConfigValues } from '@deepseek-ai/dsh-client-config/types';
import type { DshClientManifest } from '@deepseek-ai/dsh-package-manifest';
/** Unstable per-package test modes: a dedicated Script Realm, scoped stylesheets, or both. */
export type ClientIsolation = 'script' | 'style' | 'scriptandstyle';
/** Script placement and stylesheet scoping selected for a package. */
export interface ClientIsolationFlags {
    readonly script: boolean;
    readonly style: boolean;
}
/** Isolation of modules supplied by the shell or registered without a graph row. */
export declare const NO_ISOLATION: Readonly<{
    script: false;
    style: false;
}>;
/**
 * Recognize an explicit mode in a Loader entry, boot graph or development overlay.
 * @param value - Unvalidated mode.
 * @returns Whether the value names a Client isolation mode.
 */
export declare function isClientIsolation(value: unknown): value is ClientIsolation;
/**
 * Decode the isolation mode in a Loader entry or a boot graph row.
 * @param subject - Diagnostic prefix naming the entry or wire row.
 * @param field - Field name as it appears in the diagnostic.
 * @param value - Raw field value; `undefined` and `null` mean no isolation.
 * @returns Read-only script and style flags; both are false for an absent mode.
 * @throws {Error} when the value is present but is not a {@link ClientIsolation}.
 */
export declare function parseClientIsolation(subject: string, field: string, value: unknown): ClientIsolationFlags;
/**
 * One composed client entry pushed by the host (a graph row). Wire
 * single source: the host node half (package root) produces this same shape.
 * `immediately` marks stage-one prefetch. `inject` names package rows whose
 * factories must arrive before this row materializes, while Cordis separately
 * uses the same package edges to compose entries. `external` carries exact
 * non-inject module requests (see {@link WebBootGraph.entries}).
 */
export interface WebBootEntry {
    /** Entry name == package name. */
    id: string;
    /**
     * Revisioned single-resource combo reference used by HMR. It is relative to
     * the document, so the browser resolves it under whatever mount served the page.
     */
    url: string;
    /** Opaque plugin-artifact revision used for HMR cache busting. */
    rev: string;
    /** Package-name dependency edges used for factory arrival and plugin composition. */
    inject?: string[];
    /** Stage-one prefetch mark: load the script for factory registration during module-face boot. */
    immediately?: boolean;
    /** Non-baseline module specifiers this row requests; omitted when it requests none. */
    external?: string[];
    /** Browser-synced values of the plugin's top-level volatile Config fields, secrets removed; omitted when it has none. */
    config?: SyncedConfigValues;
    /** Unstable isolation switch copied from the row's Loader entry; omitted when the package is not isolated. */
    isolation?: ClientIsolation;
}
/** Initial scheduling phase for one revisioned combo script. */
export type WebBootBatchPhase = 'bootstrap' | 'application';
/** One initial combo script; a scheduling phase may span several descriptors. */
export interface WebBootBatch {
    /** Parser-blocking bootstrap or preloaded application scheduling. */
    phase: WebBootBatchPhase;
    /** Content-addressed combo script reference, document-relative like {@link WebBootEntry.url}. */
    url: string;
    /** Revision derived from the ordered entry revisions. */
    rev: string;
    /** Graph entry ids whose factories the script registers, in execution order. */
    entries: string[];
}
/** Host release identity; two releases are the same when both fields are equal. */
export interface WebBootRelease {
    /** Release version label. */
    version: string;
    /** Source commit fixed in when the Host was built; absent when the build recorded none. */
    commit?: string;
}
/** The composed client entry graph the host injects as `window.__DSH_BOOT__`. */
export interface WebBootGraph {
    /** Consistency anchor over the current entry and batch descriptors. */
    rev: string;
    /** Host release identity; absent from a Host that publishes none. */
    release?: WebBootRelease;
    /**
     * Composed entries in module-graph order — a dynamic package row precedes
     * rows whose `external` requests that package. Cordis activation order is
     * unrelated and remains owned by fiber service waiting.
     */
    entries: WebBootEntry[];
    /**
     * Initial combo descriptors. Every entry whose isolation excludes `script` belongs to exactly one
     * descriptor; a script-isolated entry belongs to none and loads from its own {@link WebBootEntry.url}.
     */
    batches: WebBootBatch[];
}
/** The npm-package view of one boot row: what the module table needs to fetch the bundle. */
export interface BootModuleRow {
    /** Entry name == package name (module-table key). */
    id: string;
    /** Revisioned single-resource combo reference: the fallback when the row's batch fails and the reload target after HMR invalidation. */
    url: string;
    /** Content-addressed combo reference used before the first HMR invalidation. */
    initialUrl: string;
    /** Opaque plugin-artifact revision used after HMR invalidation. */
    rev: string;
    /** Injected package rows whose factories arrive before this row materializes. */
    inject: string[];
    /** Module specifiers this row requests from the module table ([] when the wire omits them). */
    external: string[];
    /** Script and style isolation requested for this package; both false when the wire omits the mode. */
    isolation: ClientIsolationFlags;
}
/** The cordis-plugin view of one boot row: what entry composition needs (optional wire fields normalized). */
export interface BootPluginRow {
    /** Entry name == package name. */
    id: string;
    /** Package-name dependency edges ([] when the wire omits them). */
    inject: string[];
    /** Stage-one prefetch tier (false when the wire omits it). */
    immediately: boolean;
    /** Synced Config values; undefined when the row has none. */
    config?: SyncedConfigValues;
}
/** The parsed boot manifest: one wire, two consumer views. */
export interface BootManifest {
    /** Consistency anchor over the whole graph. */
    rev: string;
    /** Host release identity carried by the graph; absent when the Host publishes none. */
    release?: WebBootRelease;
    /** Rows as the module table consumes them. */
    modules: BootModuleRow[];
    /** Rows as entry composition consumes them. */
    plugins: BootPluginRow[];
}
/**
 * Validate an optional string-array field read from a `dsh.client` declaration
 * or from the boot wire.
 * @param subject - diagnostic prefix naming the package or the wire row.
 * @param field - field name as it appears in the diagnostic.
 * @param value - the raw field value.
 * @returns the validated array, or undefined when the field is absent.
 * @throws {Error} when the value is present but is not an array of strings.
 */
export declare function optionalStringArray(subject: string, field: string, value: unknown): string[] | undefined;
/**
 * Narrow an unknown parsed JSON value to the `dsh.client` declaration. Shared
 * by the node half's Loader scan and the roster generator, so both read a
 * package's browser declaration through one validator.
 * @param pkgName - package name used as the diagnostic prefix.
 * @param value - the raw `dsh.client` field of the package manifest.
 * @returns the validated declaration, or undefined when the field is absent.
 * @throws {Error} when the field is present but any member is malformed.
 */
export declare function parseDshClient(pkgName: string, value: unknown): DshClientManifest | undefined;
/**
 * The bare package-root specifier `specifier` names, or undefined for a subpath, a path, or any scheme-qualified
 * specifier (`cordis:` builtins, `node:` modules, URLs).
 * @param specifier - Loader row name.
 * @returns the package name, or undefined.
 */
export declare function exactPackageSpecifier(specifier: string): string | undefined;
/**
 * Normalize a module specifier onto the graph row that owns it: a plugin bundle
 * IS its package's client half, so `<id>/client` (the exports subpath external
 * bundles emit) and the bare package name resolve to the same exports. Both the
 * require path and graph composition normalize here, which is what lets each
 * importing package request the subpath its own code imports.
 * @param spec - module specifier as a bundle requires it or a declaration spells it.
 * @returns the specifier with a trailing `/client` removed.
 */
export declare function stripClientSuffix(spec: string): string;
/**
 * Parse `window.__DSH_BOOT__` into the two consumer views. Wire boundary:
 * a missing or malformed graph throws (the shell shows the loud failure —
 * a page without a valid manifest cannot boot anything).
 * @param wire - the raw `window.__DSH_BOOT__` value.
 * @returns the manifest with optional plugin-view fields normalized.
 */
export declare function parseBootManifest(wire: unknown): BootManifest;
/**
 * Read a Host graph's release without validating the rest of the graph, so releases stay comparable
 * when another release changes the graph format.
 * @param wire - JSON-decoded graph received from the Host.
 * @returns the release, or undefined when the graph carries none or it cannot be read.
 */
export declare function readRelease(wire: unknown): WebBootRelease | undefined;
//# sourceMappingURL=protocol.d.ts.map