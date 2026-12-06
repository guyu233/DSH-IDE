/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { IDshInTreePluginRef } from './dshClientInTreeAssets.js';
import {
	canLoadDshClientFromHostAsar,
	resolveDshHostAsarClientModulesRoot,
} from './dshClientHostAsarPolicy.js';

/**
 * Map a parsed `dsh-client-*` plugin ref onto a Desktop asar filesystem path.
 *
 * Layout (inside `@deepseek-ai`):
 *   `dsh-client-<dirName>/lib/...`  or  `…/lib/assets/...`
 *
 * Callers must already have passed {@link canLoadDshClientFromHostAsar}.
 * This helper only builds paths — it does not re-check policy.
 */
export function resolveDshHostAsarPluginFsPath(clientModulesRoot: string, ref: IDshInTreePluginRef): string {
	const packageDir = `dsh-client-${ref.dirName}`;
	if (ref.isAsset) {
		return joinFs(clientModulesRoot, packageDir, 'lib', 'assets', ...splitRel(ref.relativePath));
	}
	if (ref.relativePath === '' || ref.relativePath === '/') {
		return joinFs(clientModulesRoot, packageDir, 'lib', 'client.js');
	}
	// Host plugin URLs often use `/plugins/@scope/pkg/client.js` (no `lib/`).
	// Desktop packages keep files under `lib/`; normalize the common entry.
	if (ref.relativePath === 'client.js' || ref.relativePath === 'client.browser.js') {
		return joinFs(clientModulesRoot, packageDir, 'lib', ref.relativePath);
	}
	if (ref.relativePath.startsWith('lib/') || ref.relativePath.startsWith('lib\\')) {
		return joinFs(clientModulesRoot, packageDir, ...splitRel(ref.relativePath));
	}
	return joinFs(clientModulesRoot, packageDir, 'lib', ...splitRel(ref.relativePath));
}

/**
 * Candidate file URIs for a plugin reference under host-asar, or [] when
 * policy / borrow roots refuse the load.
 *
 * @param env - sandbox `process.env` from electron-browser (never free `process`).
 */
export function resolveDshHostAsarCandidateFsPaths(
	reference: string,
	inTreePackages: ReadonlySet<string>,
	parsePluginUrl: (raw: string) => IDshInTreePluginRef | undefined,
	entryCandidates: (fsPath: string) => readonly string[],
	env: NodeJS.Dict<string>,
): readonly string[] {
	const ref = parsePluginUrl(reference);
	if (ref === undefined) {
		return [];
	}
	if (!canLoadDshClientFromHostAsar({ dirName: ref.dirName, inTreePackages, env })) {
		return [];
	}
	const modulesRoot = resolveDshHostAsarClientModulesRoot(env);
	if (modulesRoot === undefined) {
		return [];
	}
	const primary = resolveDshHostAsarPluginFsPath(modulesRoot, ref);
	return entryCandidates(primary);
}

function splitRel(rel: string): string[] {
	return rel.replace(/^\/+/, '').split(/[/\\]/).filter(s => s.length > 0 && s !== '.' && s !== '..');
}

function joinFs(root: string, ...parts: string[]): string {
	const sep = root.includes('\\') ? '\\' : '/';
	const cleaned = parts.map(p => p.replace(/^[/\\]+|[/\\]+$/g, ''));
	return [root.replace(/[/\\]+$/, ''), ...cleaned].join(sep);
}
