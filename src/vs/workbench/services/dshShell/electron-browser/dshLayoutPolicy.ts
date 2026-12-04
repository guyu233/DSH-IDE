/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Minimal layout policy for dual-canvas compose mode.
 *
 * Chat/Sidebar mount DSH parts via CanvasHost portals — no hollow AppFrame,
 * no adopted-slot !important wars, no fiber setSidebar patching, no grid polls.
 * Settings still open via Accounts → DSH Settings; strip Host launcher/notice
 * nodes that may appear under canvas sidebars.
 */

const POLICY_STYLE_ID = 'dsh-ide-canvas-layout-policy';

export interface IDshLayoutPolicy {
	refresh(): void;
	dispose(): void;
}

/**
 * Install minimal CSS + settings-launcher strip for canvas-hosted compose.
 */
export function installCanvasLayoutPolicy(host: HTMLElement): IDshLayoutPolicy {
	const doc = host.ownerDocument;
	const style = ensurePolicyStyle(doc);
	host.dataset.dshComposeRoots = '1';
	host.dataset.dshCanvasLayout = '1';

	const stripHostSettingsEntries = (): void => {
		for (const selector of [
			'[data-dsh-canvas="sidebar"] [data-slot="settings.launcher"]',
			'[data-dsh-canvas="sidebar"] [data-dsh-block="settings.launcher"]',
			'[data-dsh-canvas="sidebar"] [class*="noticeRow"]',
			'[data-slot="settings.launcher"]',
			'[data-dsh-block="settings.launcher"]',
		]) {
			for (const el of doc.querySelectorAll(selector)) {
				el.remove();
			}
		}
		for (const el of doc.querySelectorAll('[data-dsh-canvas="sidebar"] button[aria-haspopup="dialog"]')) {
			el.remove();
		}
	};

	const refresh = (): void => {
		stripHostSettingsEntries();
	};

	refresh();
	const interval = doc.defaultView?.setInterval(refresh, 2000);

	return {
		refresh,
		dispose: () => {
			if (interval !== undefined) {
				doc.defaultView?.clearInterval(interval);
			}
			delete host.dataset.dshComposeRoots;
			delete host.dataset.dshCanvasLayout;
			style.remove();
		},
	};
}

function policyStyleText(): string {
	return `
/* Canvas hosts: document-flow fill; no absolute adopt hosts. */
[data-dsh-canvas="main"],
[data-dsh-canvas="sidebar"] {
	width: 100%;
	height: 100%;
	min-width: 0;
	min-height: 0;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	overflow: hidden;
	contain: strict;
}
[data-dsh-canvas="main"] [data-dsh-canvas-slot],
[data-dsh-canvas="sidebar"] [data-dsh-canvas-slot] {
	flex: 1 1 auto;
	min-width: 0;
	min-height: 0;
	width: 100%;
	height: 100%;
}
/* The dual-canvas frame is not a standalone DSH page: the conversation body
   must follow the actual canvas width instead of the 680px standalone minimum
   (that minimum is what clips transcripts in narrow AuxBar layouts). */
[data-dsh-canvas="main"] [data-slot="main.conversation"] [class*="body"] {
	--dsh-chat-content-width-resolved: min(calc(100% - 32px), 880px) !important;
	--dsh-chat-content-width: min(calc(100% - 32px), 880px) !important;
	--dsh-composer-card-max-width: min(calc(100% - 16px), 912px) !important;
}
[data-dsh-canvas="main"] {
	overflow-x: hidden;
}
/* Trajectory payload cells use nowrap spans wider than their hidden TD; wrap
   them so the content is readable instead of silently clipped in the pane. */
[data-dsh-canvas="main"] [class*="toolCallPayload"] {
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	max-width: 100%;
}
/* While a sash is being dragged the pointer only needs to reach the sash.
   Disabling hit-testing inside the DSH canvases avoids a full style/hit-test
   walk of the transcript DOM on every mouse-move frame. */
body:has(.monaco-sash.active) [data-dsh-canvas],
body:has(.monaco-sash.active) [data-dsh-canvas] * {
	pointer-events: none;
}
/* Parked compose root stays invisible; product UI lives in ViewPane canvases. */
[data-dsh-compose-park] {
	position: fixed !important;
	width: 0 !important;
	height: 0 !important;
	overflow: hidden !important;
	visibility: hidden !important;
	pointer-events: none !important;
}
/* Sidebar height chain inside canvas (WorkspaceBrowser stretch). */
[data-dsh-canvas="sidebar"] [class*="scrollRegion"],
[data-dsh-canvas="sidebar"] [class*="scrollArea"],
[data-dsh-canvas="sidebar"] [class*="regionArea"] {
	flex: 1 1 auto;
	min-height: 0;
	max-height: none;
}
[data-dsh-canvas="sidebar"] [data-slot="sidebar.workspaces"],
[data-dsh-canvas="sidebar"] [data-slot="sidebar.workspaces"] > * {
	flex: 1 1 auto;
	min-height: 0;
	max-height: none;
	align-self: stretch;
}
[data-dsh-canvas="sidebar"] [class*="footArea"] {
	flex: none;
	margin-top: auto;
}
`;
}

function ensurePolicyStyle(doc: Document): HTMLStyleElement {
	const text = policyStyleText();
	const existing = doc.getElementById(POLICY_STYLE_ID) as HTMLStyleElement | null;
	if (existing) {
		existing.textContent = text;
		return existing;
	}
	const style = doc.createElement('style');
	style.id = POLICY_STYLE_ID;
	style.textContent = text;
	doc.head.append(style);
	return style;
}
