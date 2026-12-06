/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Shape of `window.__DSH_IDE__` installed by `dsh-ide-plugin/catalog/client.js`.
 * Lives in services (not contrib) so Surface + product hosts share one type.
 */
export interface IDshClientBridge {
	compose(text: string): boolean;
	focus(): boolean;
	setWorkspace(path: string): boolean;
	getWorkspace?(): string | null;
	/** Human-UI only: dispatch `dsh-ide:command` into the workbench. */
	runCommand?(id: string, ...args: unknown[]): boolean;
}

export function getDshClientBridge(): IDshClientBridge | undefined {
	const api = (globalThis as { __DSH_IDE__?: IDshClientBridge }).__DSH_IDE__;
	if (api === undefined || typeof api.focus !== 'function') {
		return undefined;
	}
	return api;
}

/** Require a live compose-capable bridge or throw a user-facing message. */
export function requireDshClientBridge(): IDshClientBridge {
	const api = getDshClientBridge();
	if (api === undefined || typeof api.compose !== 'function') {
		throw new Error('DSH 面板还没有加载完成，等一下再试。');
	}
	return api;
}
