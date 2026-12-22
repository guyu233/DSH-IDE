/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Host settings open/close + portal helpers for the DSH Settings **editor tab**.
 *
 * Product path: editor installs `__DSH_IDE_SETTINGS_HOST__`, Host SettingsRoot
 * portals the panel straight into that host (no body mount, no SlotHost adopt).
 */

import {
	DSH_SETTINGS_OPEN_COMMAND_ID,
	invokeDshShortcutCommandWhenReady,
} from '../../../../services/dshShell/common/dshShortcutInvoke.js';
import { DSH_PORTAL_ADOPTED_ATTR, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { mainWindow } from '../../../../../base/browser/window.js';

/** Editor host element where Host settings portal mounts under IDE. */
export const DSH_SETTINGS_HOST_GLOBAL = '__DSH_IDE_SETTINGS_HOST__';

/** Fired by SettingsRoot when open under IDE but the editor host is not ready. */
export const DSH_OPEN_SETTINGS_EDITOR_EVENT = 'dsh-ide:open-settings-editor';

/** Fired when the editor publishes `__DSH_IDE_SETTINGS_HOST__`. */
export const DSH_SETTINGS_HOST_READY_EVENT = 'dsh-ide:settings-host-ready';

/** Fired by SettingsRoot when the Host settings store closes under IDE. */
export const DSH_SETTINGS_CLOSED_EVENT = 'dsh-ide:settings-closed';

/** IDE asks SettingsRoot to close the Host store (keeps React state in sync). */
export const DSH_REQUEST_CLOSE_SETTINGS_EVENT = 'dsh-ide:request-close-settings';

export const DSH_SETTINGS_MODAL_SELECTOR = '[data-shortcut-modal="settings"]';

/** Publish the editor host so Host SettingsRoot can portal into it. */
export function installSettingsEditorHost(host: HTMLElement, surface?: IDshSurfaceService): () => void {
	const g = globalThis as Record<string, unknown>;
	g[DSH_SETTINGS_HOST_GLOBAL] = host;
	host.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'settings');
	surface?.markThemeHost(host);
	mainWindow.dispatchEvent(new CustomEvent(DSH_SETTINGS_HOST_READY_EVENT));
	return () => {
		if (g[DSH_SETTINGS_HOST_GLOBAL] === host) {
			delete g[DSH_SETTINGS_HOST_GLOBAL];
		}
		host.removeAttribute(DSH_PORTAL_ADOPTED_ATTR);
		surface?.unmarkThemeHost(host);
	};
}

function readSettingsEditorHost(): HTMLElement | undefined {
	const host = (globalThis as Record<string, unknown>)[DSH_SETTINGS_HOST_GLOBAL];
	return host instanceof HTMLElement && host.isConnected ? host : undefined;
}

/** Live settings dialog node, if the Host panel is open. */
export function findSettingsModal(): HTMLElement | undefined {
	return document.querySelector<HTMLElement>(DSH_SETTINGS_MODAL_SELECTOR) ?? undefined;
}

export function findSettingsPortalRoot(
	_surface: IDshSurfaceService,
	modal: HTMLElement | undefined = findSettingsModal(),
): HTMLElement | undefined {
	if (!modal) {
		return undefined;
	}
	const host = readSettingsEditorHost();
	if (host?.contains(modal)) {
		return modal;
	}
	return undefined;
}

export function isSettingsAdoptedIntoEditor(
	_surface: IDshSurfaceService,
	modal: HTMLElement | undefined = findSettingsModal(),
): boolean {
	if (!modal) {
		return false;
	}
	const host = readSettingsEditorHost();
	return !!host && host.contains(modal);
}

/**
 * Ensure the Host settings portal is mounting.
 * Prefer waiting for the shortcuts bridge so cold start is reliable.
 */
export async function requestOpenHostSettings(): Promise<boolean> {
	if (findSettingsModal()) {
		return true;
	}
	return invokeDshShortcutCommandWhenReady(DSH_SETTINGS_OPEN_COMMAND_ID, {
		region: 'page',
		modal: null,
		source: 'menu',
	});
}

/** Close the Host settings store via the published IDE event (no close-button sniff). */
export function requestCloseHostSettings(): void {
	mainWindow.dispatchEvent(new CustomEvent(DSH_REQUEST_CLOSE_SETTINGS_EVENT));
}

/**
 * Confirm the Host panel is already portaled into the editor host.
 * No SlotHost adopt / DOM reparent — IdeSettingsPortal owns the mount.
 */
export function adoptSettingsPortal(surface: IDshSurfaceService, host: HTMLElement): HTMLElement | undefined {
	const modal = findSettingsModal();
	if (!modal || !host.contains(modal)) {
		return undefined;
	}
	host.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'settings');
	surface.markThemeHost(host);
	return modal;
}

export function clearSettingsAdoptionMark(host: HTMLElement | undefined, surface?: IDshSurfaceService): void {
	host?.removeAttribute(DSH_PORTAL_ADOPTED_ATTR);
	if (host) { surface?.unmarkThemeHost(host); }
}
