/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { DSH_BOOT_MODULES_TO_REMOVE, filterDshBootManifest, removeModuleFromBatchUrl } from '../common/dshBootManifest.js';
import type { DshBootStep, DshIndexInjection, IDshShellBoot } from '../common/dshProtocol.js';
/**
 * Remove DSH-IDE-incompatible leaves from the Host's inline boot manifest.
 *
 * The boot table is a JSON assignment, not an HTML node that
 * {@link extractBootSteps} can split. It has to be filtered before the
 * module loader parses it, otherwise the removed plugin is still present in
 * both `entries` and the physical bundle URL in `batches`.
 */
export function filterDshBootHtml(html: string): string {
	const boot = readDshBootManifest(html);
	const filtered = html.slice(0, boot.start) + JSON.stringify(filterDshBootManifest(boot.manifest)) + html.slice(boot.end);

	// The page also emits a `<link rel="preload" as="script">` for the full
	// application batch. It is not replayed by `extractBootSteps`, but leaving
	// the removed leaf in that URL would still download it. Strip the same
	// module path from href/src attributes so the preload and the boot table
	// agree.
	return filtered.replace(/\b(href|src)\s*=\s*("([^"]*)"|'([^']*)')/giu, (match, attribute: string, quoted: string) => {
		const quote = quoted[0];
		let value = quoted.slice(1, -1);
		for (const moduleId of DSH_BOOT_MODULES_TO_REMOVE) {
			value = removeModuleFromBatchUrl(value, moduleId);
		}
		return value === quoted.slice(1, -1) ? match : `${attribute}=${quote}${value}${quote}`;
	});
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
 * absent, the caller should keep using the ordered-step replay path.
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
	const allowed = new Set(['__DSH_REMOTE_ACCESS__', '__DSH_INSPECTOR__', '__DSH_CONTACT_CONFIG__']);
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

/**
 * Turn the Host's index.html into an ordered list of steps.
 *
 * Only three node kinds matter: stylesheets, external scripts, inline scripts.
 * Every same-origin address becomes an absolute local-origin address, including
 * the ones buried inside the inline boot table, so nothing depends on the
 * document base of the workbench.
 */
export function extractBootSteps(html: string, baseUrl: string): DshBootStep[] {
	const steps: DshBootStep[] = [];
	const node = /<script\b(?<scriptAttrs>[^>]*)>(?<scriptText>[\s\S]*?)<\/script>|<link\b(?<linkAttrs>[^>]*)>|<style\b[^>]*>(?<styleText>[\s\S]*?)<\/style>/gi;
	let match: RegExpExecArray | null;
	while ((match = node.exec(html)) !== null) {
		const groups = match.groups ?? {};
		if (groups.linkAttrs !== undefined) {
			if (!/rel\s*=\s*("|')?stylesheet/i.test(groups.linkAttrs)) {
				continue;
			}
			const href = attribute(groups.linkAttrs, 'href');
			if (href !== undefined) {
				steps.push({ kind: 'style', url: toLocalUrl(href, baseUrl) });
			}
			continue;
		}
		if (groups.styleText !== undefined) {
			if (groups.styleText.trim() !== '') {
				steps.push({ kind: 'style-text', text: groups.styleText });
			}
			continue;
		}
		const attributes = groups.scriptAttrs ?? '';
		const text = groups.scriptText ?? '';
		const type = (attribute(attributes, 'type') ?? '').toLowerCase();
		if (type === 'application/json' || type === 'importmap' || type === 'speculationrules') {
			continue;
		}
		const src = attribute(attributes, 'src');
		if (src !== undefined && src !== '') {
			steps.push({ kind: 'script', url: toLocalUrl(src, baseUrl), module: type === 'module' });
			continue;
		}
		if (text.trim() !== '') {
			steps.push({ kind: 'inline', text: rewriteInlineUrls(text, baseUrl), module: type === 'module' });
		}
	}
	return steps;
}

function attribute(attributes: string, name: string): string | undefined {
	const pattern = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
	const match = pattern.exec(attributes);
	return match === null ? undefined : decodeHtmlAttribute(match[2] ?? match[3] ?? match[4]);
}

/** `src` and `href` are HTML attributes, so `&amp;` is one `&`, not five characters. */
function decodeHtmlAttribute(value: string): string {
	return value
		.replace(/&#x26;/gi, '&')
		.replace(/&#38;/g, '&')
		.replace(/&#x27;/gi, "'")
		.replace(/&#39;/g, "'")
		.replace(/&#x22;/gi, '"')
		.replace(/&#34;/g, '"')
		.replace(/&quot;/gi, '"')
		.replace(/&apos;/gi, "'")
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

/**
 * Inside the boot table, URLs are document-relative strings (`plugins/…`).
 * Prefix them so they resolve to the local origin regardless of document base.
 */
function rewriteInlineUrls(text: string, baseUrl: string): string {
	return text.replace(/(["'`])((?:\.\/)?(?:plugins|assets|api)\/)/g, (_match, quote: string, path: string) => {
		return `${quote}${baseUrl}/${path.replace(/^\.\//, '')}`;
	});
}

