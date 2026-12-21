/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Pure policy for the Workbench browser editor. The Electron adapter in
 * `electron-main/dshBrowserGuests` owns sessions and WebContents; this module
 * contains only the decisions that can be exercised by a plain Node probe.
 */

export interface IDshBrowserLease {
	lease: string;
	owner: unknown;
	partition: string;
	appHosts: readonly string[];
	attached: boolean;
}

export interface IDshBrowserAttachInput {
	src?: unknown;
	partition?: unknown;
}

const LEASE_URL_PREFIX = 'about:blank#';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function canParse(value: unknown): URL | undefined {
	if (typeof value !== 'string' || value.length === 0 || !URL.canParse(value)) {
		return undefined;
	}
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}

/** Normalize a caller-supplied application origin to a URL for host matching. */
export function applicationHostValue(value: unknown): string | undefined {
	const direct = canParse(value);
	if (direct) {
		return direct.hostname.toLowerCase();
	}
	if (typeof value !== 'string') {
		return undefined;
	}
	try {
		return new URL(`http://${value}`).hostname.toLowerCase();
	} catch {
		return undefined;
	}
}

/** Resolve application hosts from discovery (`dshLink.endpoint()` and `dshOrigin.baseUrl`). */
export function applicationHosts(...values: unknown[]): readonly string[] {
	const hosts = new Set<string>();
	for (const value of values) {
		const host = applicationHostValue(value);
		if (host) {
			hosts.add(host);
		}
	}
	return [...hosts];
}

/** The DSH Host and Workbench app origin are never valid guest navigation targets. */
export function isApplicationHost(url: URL, hosts: readonly string[]): boolean {
	const hostname = url.hostname.toLowerCase();
	return hosts.some(host => host === hostname || (LOOPBACK_HOSTS.has(hostname) && LOOPBACK_HOSTS.has(host)));
}

/** Navigation is limited to http/https without credentials or application hosts. */
export function allowedNavigation(value: unknown, hosts: readonly string[] = []): boolean {
	const url = canParse(value);
	if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
		return false;
	}
	if (url.username !== '' || url.password !== '' || isApplicationHost(url, hosts)) {
		return false;
	}
	return true;
}

/** Network requests also allow local data/scheme documents and websocket upgrades. */
export function allowedWebRequest(value: unknown, hosts: readonly string[]): boolean {
	const url = canParse(value);
	if (!url) {
		return false;
	}
	if (['about:', 'data:', 'blob:'].includes(url.protocol)) {
		return true;
	}
	if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
		return false;
	}
	return url.username === '' && url.password === '' && !isApplicationHost(url, hosts);
}

/** Extract the lease id from the inert `about:blank#<lease>` first document. */
export function leaseFromUrl(value: unknown): string | undefined {
	return typeof value === 'string' && value.startsWith(LEASE_URL_PREFIX)
		? value.slice(LEASE_URL_PREFIX.length)
		: undefined;
}

export interface IValidateAttachInput {
	params: IDshBrowserAttachInput;
	lease: IDshBrowserLease | undefined;
	owner: unknown;
}

/** Validate one owner/lease/partition attachment before the guest can load. */
export function validateAttach({ params, lease, owner }: IValidateAttachInput): boolean {
	const id = leaseFromUrl(params.src);
	return id !== undefined && id.length > 0 && lease !== undefined
		&& lease.lease === id && lease.owner === owner && !lease.attached
		&& params.partition === lease.partition;
}

/** The complete fixed webPreferences set installed by the main process. */
export function enforcedWebPreferences(devTools: boolean, partition: string): Record<string, unknown> {
	return {
		partition,
		nodeIntegration: false,
		nodeIntegrationInWorker: false,
		nodeIntegrationInSubFrames: false,
		contextIsolation: true,
		sandbox: true,
		webSecurity: true,
		allowRunningInsecureContent: false,
		webviewTag: false,
		plugins: false,
		navigateOnDragDrop: false,
		disableDialogs: true,
		devTools,
	};
}

/** Strip renderer preferences and install the fixed set; only the dispatch flag survives. */
export function validateWebPreferences(preferences: Record<string, unknown>, devTools: boolean, partition: string): void {
	for (const key of Object.keys(preferences)) {
		if (key !== 'disablePopups') {
			Reflect.deleteProperty(preferences, key);
		}
	}
	Object.assign(preferences, enforcedWebPreferences(devTools, partition));
}

/** Stable partition naming: one workspace identity maps to one storage partition. */
export function partitionForWorkspace(workspace: string, uuid: string): string {
	return `dsh-sidebar-browser-${uuid}`;
}

export function isWorkspaceIdentity(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0 && value.length <= 4096;
}

/** Normalize an address-bar command argument while preserving query and hash. */
export function normalizeBrowserUrl(value: unknown): string | undefined {
	if (typeof value !== 'string') {
		return undefined;
	}
	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return undefined;
	}
	const candidate = URL.canParse(trimmed) ? trimmed : `https://${trimmed}`;
	if (!URL.canParse(candidate)) {
		return undefined;
	}
	const url = new URL(candidate);
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		return undefined;
	}
	url.protocol = url.protocol.toLowerCase();
	url.hostname = url.hostname.toLowerCase();
	return url.href;
}

/** Identity used by the same-URL reveal rule: scheme, host, path and query, but not hash. */
export function browserUrlKey(value: unknown): string | undefined {
	const normalized = normalizeBrowserUrl(value);
	if (normalized === undefined) {
		return undefined;
	}
	const url = new URL(normalized);
	url.hash = '';
	return url.href;
}

export interface IBrowserOpenOptions {
	url?: unknown;
	openToSide?: unknown;
	viewColumn?: unknown;
	reuseUrlFilter?: unknown;
}

/** Parse the string/object argument accepted by `workbench.action.browser.open`. */
export function parseBrowserOpenArgs(value: unknown): IBrowserOpenOptions {
	if (typeof value === 'string') {
		return { url: value };
	}
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return {};
	}
	const candidate = value as Record<string, unknown>;
	const result: IBrowserOpenOptions = {};
	if ('url' in candidate) {
		result.url = candidate.url;
	}
	if (candidate.openToSide === true) {
		result.openToSide = true;
	}
	if (candidate.viewColumn !== undefined) {
		result.viewColumn = candidate.viewColumn;
	}
	if (candidate.reuseUrlFilter === false) {
		result.reuseUrlFilter = false;
	}
	return result;
}
