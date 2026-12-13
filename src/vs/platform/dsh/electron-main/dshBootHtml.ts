/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { filterDshBootManifest } from '../common/dshBootManifest.js';
import type { DshIndexInjection, IDshShellBoot } from '../common/dshProtocol.js';
/**
 * Remove DSH-IDE-incompatible leaves from the Host's inline boot manifest.
 *
 * The boot table is a JSON assignment inside index HTML. Filter it before the
 * module loader parses it, otherwise the removed plugin remains in both
 * `entries` and the physical bundle URL in `batches`.
 */
export function filterDshBootHtml(html: string): string {
	const boot = readDshBootManifest(html);
	const filtered = html.slice(0, boot.start) + JSON.stringify(filterDshBootManifest(boot.manifest)) + html.slice(boot.end);

	// Preload href/src attributes stay untouched: combo resources are served by
	// exact URL, so removing one module from a preload would 404 the whole batch.
	return filtered;
}

/** Read the filtered boot table without re-parsing it in callers. */
export function readDshBootManifest(html: string): { readonly manifest: unknown; readonly start: number; readonly end: number } {
	const match = /globalThis\s*\[\s*["']__DSH_BOOT__["']\s*\]\s*=\s*/u.exec(html);
	if (match === null) {
		throw new Error('dsh origin: boot manifest assignment not found');
	}

	const start = match.index + match[0].length;
	if (html[start] !== '{') {
		throw new Error('dsh origin: boot manifest is not an object');
	}
	const end = findJsonObjectEnd(html, start);
	if (end === -1) {
		throw new Error('dsh origin: boot manifest is not terminated');
	}

	try {
		return { manifest: JSON.parse(html.slice(start, end)), start, end };
	} catch (error) {
		throw new Error(`dsh origin: boot manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** Read the Host's boot table without applying the IDE filter (diagnostics/tests). */
export function extractDshBootManifest(html: string): unknown {
	return readDshBootManifest(html).manifest;
}

/**
 * Locate the official web shell and the bootstrap module registration.
 *
 * The Host's index always contains one module script under `assets/index-*`
 * and one bootstrap batch for `@deepseek-ai/dsh-client-modules`. When either is
 * absent the payload has no `shell` and the surface fails cleanly into Error;
 * there is no HTML replay fallback.
 */
export function extractDshShellBoot(html: string, baseUrl: string, manifest: unknown): IDshShellBoot | undefined {
	const scriptUrl = findShellAsset(html, 'script', baseUrl);
	const styleUrl = findShellAsset(html, 'style', baseUrl);
	const bootstrapUrl = findBootstrapUrl(manifest, baseUrl);
	if (scriptUrl === undefined || bootstrapUrl === undefined) {
		return undefined;
	}
	return {
		manifest,
		injections: extractDshIndexInjections(html),
		bootstrapUrl,
		scriptUrl,
		...(styleUrl === undefined ? {} : { styleUrl }),
	};
}

function findShellAsset(html: string, kind: 'script' | 'style', baseUrl: string): string | undefined {
	const pattern = kind === 'script'
		? /<script\b([^>]*)>/giu
		: /<link\b([^>]*)>/giu;
	let match: RegExpExecArray | null;
	while ((match = pattern.exec(html)) !== null) {
		const attributes = match[1] ?? '';
		if (kind === 'style' && !/rel\s*=\s*("|')?stylesheet/i.test(attributes)) {
			continue;
		}
		const reference = attribute(attributes, kind === 'script' ? 'src' : 'href');
		if (reference !== undefined && /\/assets\/index-[^/"']+\.(?:js|css)(?:\?|$)/i.test(reference)) {
			return toLocalUrl(reference, baseUrl);
		}
	}
	return undefined;
}

function findBootstrapUrl(manifest: unknown, baseUrl: string): string | undefined {
	const batches = (manifest as { readonly batches?: readonly { readonly phase?: string; readonly url?: string }[] }).batches;
	const bootstrap = batches?.find(batch => batch.phase === 'bootstrap' && typeof batch.url === 'string');
	return bootstrap?.url === undefined ? undefined : toLocalUrl(bootstrap.url, baseUrl);
}

/**
 * Keep only the index globals the DSH shell needs before it creates the
 * Cordis tree. `__DSH_BOOT__` and the module-loader facade are installed by the
 * renderer; the ready gate is resolved after these rows take effect.
 */
export function extractDshIndexInjections(html: string): DshIndexInjection[] {
	const injections: DshIndexInjection[] = [];
	// Do not forward `__DSH_INSPECTOR__`: its endpoint is the Desktop inspector
	// (`ws://127.0.0.1:<desktop>/ingest`). The workbench document Origin is
	// `vscode-file://vscode-app`, which that server rejects (403) — the renderer
	// then spams `WebSocket connection to 'ws://…/ingest' failed` and the Host
	// Connection chrome can surface the sibling `TypeError: Failed to fetch`.
	// The inspector module is already stripped in `DSH_BOOT_MODULES_TO_REMOVE`.
	const allowed = new Set(['__DSH_REMOTE_ACCESS__', '__DSH_CONTACT_CONFIG__']);
	const pattern = /globalThis\s*\[\s*("([^"]+)"|'([^']+)')\s*\]\s*=\s*/gu;
	let match: RegExpExecArray | null;
	while ((match = pattern.exec(html)) !== null) {
		const name = match[2] ?? match[3];
		if (!allowed.has(name)) {
			continue;
		}
		const start = match.index + match[0].length;
		if (html[start] !== '{') {
			continue;
		}
		const end = findJsonObjectEnd(html, start);
		if (end === -1) {
			continue;
		}
		try {
			injections.push({ kind: 'global', name, value: JSON.parse(html.slice(start, end)) });
		} catch {
			// A malformed optional global must not prevent the rest of boot.
		}
	}
	return injections;
}

function findJsonObjectEnd(source: string, start: number): number {
	let depth = 0;
	let inString = false;
	let escaped = false;

	for (let index = start; index < source.length; index++) {
		const character = source[index];
		if (inString) {
			if (escaped) {
				escaped = false;
			} else if (character === '\\') {
				escaped = true;
			} else if (character === '"') {
				inString = false;
			}
			continue;
		}

		if (character === '"') {
			inString = true;
		} else if (character === '{') {
			depth++;
		} else if (character === '}') {
			depth--;
			if (depth === 0) {
				return index + 1;
			}
		}
	}

	return -1;
}

function attribute(attributes: string, name: string): string | undefined {
	const pattern = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
	const match = pattern.exec(attributes);
	return match === null ? undefined : decodeHtmlAttribute(match[2] ?? match[3] ?? match[4]);
}

/** `src` and `href` are HTML attributes, so `&amp;` is one `&`, not five characters. */
const APOSTROPHE = String.fromCharCode(39);

function decodeHtmlAttribute(value: string): string {
	return value
		.replace(/&#x26;/gi, '&')
		.replace(/&#38;/g, '&')
		.replace(/&#x27;/gi, APOSTROPHE)
		.replace(/&#39;/g, APOSTROPHE)
		.replace(/&#x22;/gi, '"')
		.replace(/&#34;/g, '"')
		.replace(/&quot;/gi, '"')
		.replace(/&apos;/gi, APOSTROPHE)
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&amp;/gi, '&');
}

/** Same-origin (or relative) becomes `http://127.0.0.1:<port>/…`. */
function toLocalUrl(reference: string, baseUrl: string): string {
	if (reference.startsWith('data:') || reference.startsWith('blob:') || /^https?:\/\//i.test(reference)) {
		return reference;
	}
	const path = reference.replace(/^\.\//, '');
	return `${baseUrl}/${path.replace(/^\//, '')}`;
}
