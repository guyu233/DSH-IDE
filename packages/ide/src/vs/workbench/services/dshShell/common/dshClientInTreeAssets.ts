/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Map ModuleLoader `/plugins/@deepseek-ai/dsh-client-*` URLs onto repo
 * `dsh/client/<dir>/lib/...` paths.
 *
 * Combo routes (`/plugins/??...`) stay on the Host; only single-package
 * chunk and asset paths are remapped.
 */

export interface IDshInTreePluginRef {
	/** npm package id, e.g. `@deepseek-ai/dsh-client-ui-conversation`. */
	readonly packageName: string;
	/** Folder under `dsh/client/`, e.g. `ui-conversation`. */
	readonly dirName: string;
	/**
	 * Path under that package's `lib/` (chunks) or `lib/assets/` (asset route).
	 * Empty when the URL only names the package.
	 */
	readonly relativePath: string;
	/** True when the URL used the `/assets/` segment. */
	readonly isAsset: boolean;
}

const PLUGIN_PATH = /(?:^|\/)plugins\/(@[^/]+\/[^/]+)(?:\/(.*))?$/;
const ASSET_TAIL = /^assets\/(.*)$/;

/**
 * Convert `@deepseek-ai/dsh-client-ui-conversation` → `ui-conversation`.
 * Returns undefined for packages outside the `dsh-client-` namespace.
 */
export function dshClientPackageDirName(packageName: string): string | undefined {
	const prefix = '@deepseek-ai/dsh-client-';
	if (!packageName.startsWith(prefix)) {
		return undefined;
	}
	const rest = packageName.slice(prefix.length);
	return rest.length > 0 ? rest : undefined;
}

/**
 * Parse a ModuleLoader plugin URL (absolute or document-relative) into an
 * in-tree package reference. Combo (`??`) and non-client packages return undefined.
 */
export function parseDshInTreePluginUrl(raw: string): IDshInTreePluginRef | undefined {
	let pathname: string;
	try {
		if (/^[a-z][a-z\d+.-]*:/i.test(raw)) {
			pathname = new URL(raw).pathname;
		} else {
			pathname = (raw.split(/[?#]/, 1)[0] ?? raw);
		}
	} catch {
		return undefined;
	}

	pathname = pathname.replace(/\\/g, '/');

	const htmlAt = pathname.indexOf('.html/');
	if (htmlAt >= 0) {
		pathname = pathname.slice(htmlAt + '.html'.length);
	}
	const workbenchAt = pathname.indexOf('/workbench/');
	if (workbenchAt >= 0) {
		pathname = pathname.slice(workbenchAt + '/workbench'.length);
	}

	if (pathname.includes('??')) {
		return undefined;
	}

	const match = PLUGIN_PATH.exec(pathname);
	if (!match) {
		return undefined;
	}
	return toRef(match[1]!, match[2] ?? '');
}

function toRef(packageName: string, tail: string): IDshInTreePluginRef | undefined {
	const dirName = dshClientPackageDirName(packageName);
	if (dirName === undefined) {
		return undefined;
	}
	let decodedTail = tail;
	try {
		decodedTail = decodeURIComponent(tail);
	} catch {
		decodedTail = tail;
	}
	const asset = ASSET_TAIL.exec(decodedTail);
	if (asset) {
		return {
			packageName,
			dirName,
			relativePath: asset[1] ?? '',
			isAsset: true,
		};
	}
	return {
		packageName,
		dirName,
		relativePath: decodedTail,
		isAsset: false,
	};
}

/**
 * Absolute filesystem path for an in-tree plugin ref under `clientRoot`
 * (typically `<repo>/dsh/client`).
 */
export function resolveDshInTreePluginFsPath(clientRoot: string, ref: IDshInTreePluginRef): string {
	if (ref.isAsset) {
		return joinFs(clientRoot, ref.dirName, 'lib', 'assets', ...splitRel(ref.relativePath));
	}
	if (ref.relativePath === '' || ref.relativePath === '/') {
		return joinFs(clientRoot, ref.dirName, 'lib', 'client.js');
	}
	return joinFs(clientRoot, ref.dirName, 'lib', ...splitRel(ref.relativePath));
}

/**
 * Prefer `client.js`; fall back to `client.browser.js` (connection package).
 */
export function dshInTreeClientEntryCandidates(fsPath: string): readonly string[] {
	if (fsPath.replace(/\\/g, '/').endsWith('/lib/client.js')) {
		const browser = fsPath.replace(/client\.js$/i, 'client.browser.js');
		return [fsPath, browser];
	}
	return [fsPath];
}

function splitRel(rel: string): string[] {
	return rel.replace(/^\/+/, '').split('/').filter(s => s.length > 0 && s !== '.' && s !== '..');
}

function joinFs(root: string, ...parts: string[]): string {
	const sep = root.includes('\\') ? '\\' : '/';
	const cleaned = parts.map(p => p.replace(/^[/\\]+|[/\\]+$/g, ''));
	return [root.replace(/[/\\]+$/, ''), ...cleaned].join(sep);
}

/** True when `raw` names a single in-tree-capable dsh-client plugin path. */
export function isDshInTreePluginUrl(raw: string): boolean {
	return parseDshInTreePluginUrl(raw) !== undefined;
}
