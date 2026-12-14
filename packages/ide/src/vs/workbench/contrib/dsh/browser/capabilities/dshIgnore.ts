/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { joinPath, relativePath } from '../../../../../base/common/resources.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';

/**
 * `.dshignore` (gitignore syntax, subset) — blocks Agent/@/ide.* reads of matching paths.
 * Terminal/bash are intentionally not covered (same caveat as Cursor's .cursorignore).
 */

interface IIgnoreRule {
	readonly negate: boolean;
	readonly directoryOnly: boolean;
	readonly regex: RegExp;
}

export class DshIgnoreMatcher {
	private readonly rules: IIgnoreRule[] = [];
	private loadedFor: string | undefined;

	constructor(
		private readonly workspace: IWorkspaceContextService,
		private readonly fileService: IFileService,
	) { }

	async ensureLoaded(): Promise<void> {
		const folders = this.workspace.getWorkspace().folders;
		const key = folders.map(f => f.uri.toString()).join('|');
		if (this.loadedFor === key) {
			return;
		}
		this.rules.length = 0;
		this.loadedFor = key;
		for (const folder of folders) {
			await this.loadFile(joinPath(folder.uri, '.dshignore'), folder.uri);
		}
	}

	/** Workspace-relative POSIX path, or absolute if outside folders. */
	isIgnored(resource: URI): boolean {
		if (this.rules.length === 0) {
			return false;
		}
		const folder = this.workspace.getWorkspaceFolder(resource);
		if (!folder) {
			return false;
		}
		let rel = relativePath(folder.uri, resource);
		if (rel === undefined) {
			return false;
		}
		rel = rel.replace(/\\/g, '/');
		const isDir = rel.endsWith('/');
		const path = isDir ? rel.slice(0, -1) : rel;
		let ignored = false;
		for (const rule of this.rules) {
			if (rule.directoryOnly && !isDir) {
				// Still match path prefixes for files under ignored dirs via **/ pattern.
			}
			if (rule.regex.test(path) || rule.regex.test(path + '/')) {
				ignored = !rule.negate;
			}
		}
		return ignored;
	}

	private async loadFile(file: URI, _root: URI): Promise<void> {
		try {
			const content = (await this.fileService.readFile(file)).value.toString();
			for (const raw of content.split(/\r?\n/)) {
				const line = raw.trim();
				if (line.length === 0 || line.startsWith('#')) {
					continue;
				}
				const rule = compileIgnoreLine(line);
				if (rule !== undefined) {
					this.rules.push(rule);
				}
			}
		} catch {
			/* missing .dshignore is fine */
		}
	}
}

function compileIgnoreLine(line: string): IIgnoreRule | undefined {
	let pattern = line;
	let negate = false;
	if (pattern.startsWith('!')) {
		negate = true;
		pattern = pattern.slice(1);
	}
	if (pattern.length === 0) {
		return undefined;
	}
	const directoryOnly = pattern.endsWith('/');
	if (directoryOnly) {
		pattern = pattern.slice(0, -1);
	}
	const anchored = pattern.startsWith('/');
	if (anchored) {
		pattern = pattern.slice(1);
	}
	const regex = globToRegExp(pattern, anchored || pattern.includes('/'));
	return { negate, directoryOnly, regex };
}

/** Minimal gitignore glob → RegExp (supports *, **, ?, and path segments). */
function globToRegExp(glob: string, matchFromStart: boolean): RegExp {
	let source = '';
	for (let i = 0; i < glob.length; i++) {
		const ch = glob[i];
		if (ch === '*' && glob[i + 1] === '*') {
			source += '.*';
			i++;
			if (glob[i + 1] === '/') {
				i++;
			}
			continue;
		}
		if (ch === '*') {
			source += '[^/]*';
			continue;
		}
		if (ch === '?') {
			source += '[^/]';
			continue;
		}
		if ('+|(){}^$'.includes(ch) || ch === '.' || ch === '[' || ch === ']' || ch === '\\') {
			source += '\\' + ch;
			continue;
		}
		source += ch;
	}
	const body = matchFromStart ? `^${source}(?:/.*)?$` : `(^|/)${source}(?:/.*)?$`;
	return new RegExp(body);
}
