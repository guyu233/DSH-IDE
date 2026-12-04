/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Host settings open/close + portal helpers for the DSH Settings **editor tab**.
 *
 * Open path waits for the Host shortcuts bridge, then `invoke('settings.open')`,
 * then adopts `[data-document-portal]` into the editor tab.
 */

import {
	DSH_SETTINGS_OPEN_COMMAND_ID,
	invokeDshShortcutCommandWhenReady,
	isDshShortcutBridgeReady,
} from '../../../../services/dshShell/common/dshShortcutInvoke.js';
import { DSH_PORTAL_ADOPTED_ATTR, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';

export const DSH_SETTINGS_MODAL_SELECTOR = '[data-shortcut-modal="settings"]';

/** Live settings dialog node, if the Host panel is open. */
export function findSettingsModal(): HTMLElement | undefined {
	return document.querySelector<HTMLElement>(DSH_SETTINGS_MODAL_SELECTOR) ?? undefined;
}

export function findSettingsPortalRoot(
	surface: IDshSurfaceService,
	modal: HTMLElement | undefined = findSettingsModal(),
): HTMLElement | undefined {
	if (!modal) {
		return undefined;
	}
	const fromService = surface.findDocumentPortal(portal => portal.contains(modal) || portal === modal);
	if (fromService) {
		return fromService;
	}
	const portal = modal.closest<HTMLElement>('[data-document-portal]');
	if (portal) {
		return portal;
	}
	return modal.parentElement ?? modal;
}

export function isSettingsAdoptedIntoEditor(
	surface: IDshSurfaceService,
	modal: HTMLElement | undefined = findSettingsModal(),
): boolean {
	if (!modal) {
		return false;
	}
	const root = findSettingsPortalRoot(surface, modal);
	return !!root && surface.isPortalAdopted(root);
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

/** Sync probe used by poll loops (does not wait). */
export function canOpenHostSettingsNow(): boolean {
	return !!findSettingsModal() || isDshShortcutBridgeReady();
}

/** Close the Host settings panel via its close control (keeps React store in sync). */
export function requestCloseHostSettings(): void {
	const modal = findSettingsModal();
	if (!modal) {
		return;
	}
	const header = modal.querySelector<HTMLElement>('[class*="header"]');
	const close = header?.querySelector<HTMLElement>('button[class*="close"]')
		?? modal.querySelector<HTMLElement>('button[class*="close"]')
		?? Array.from(modal.querySelectorAll('button')).find(button => {
			const label = (button.getAttribute('aria-label') ?? button.textContent ?? '').toLowerCase();
			return label.includes('close') || label.includes('关闭');
		});
	if (close) {
		close.click();
		return;
	}
	modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
}

/** Adopt the live settings portal into `host` via the core PortalHost API. */
export function adoptSettingsPortal(surface: IDshSurfaceService, host: HTMLElement): HTMLElement | undefined {
	const modal = findSettingsModal();
	const root = findSettingsPortalRoot(surface, modal);
	if (!root || !modal) {
		return undefined;
	}
	if (!surface.isPortalAdopted(root)) {
		surface.adoptPortal(root, host);
	} else if (root.parentElement !== host) {
		host.appendChild(root);
	}
	root.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'settings');
	host.setAttribute(DSH_PORTAL_ADOPTED_ATTR, 'settings');
	return root;
}

export function clearSettingsAdoptionMark(host: HTMLElement | undefined): void {
	host?.removeAttribute(DSH_PORTAL_ADOPTED_ATTR);
}
