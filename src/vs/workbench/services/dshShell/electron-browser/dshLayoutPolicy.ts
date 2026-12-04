/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * IDE layout policy for AppFrame leftovers after SlotHost adopt.
 *
 * Chat adopts `main` and Sidebar adopts `sidebar` — park the hollow AppFrame
 * (`dsh-compose-hollow`) and stop viewport/setSidebar thrash once both columns
 * are out. Host settings launcher / notices are removed from the adopted tree
 * (not CSS-hidden). Bottom dock plugins are dropped at boot + module-loader fence.
 */

const POLICY_STYLE_ID = 'dsh-ide-external-sidebar-policy';
/** Above Host SIDEBAR_AUTO_COLLAPSE so the left slot mounts expanded content. */
const FORCED_VIEWPORT_MIN = 1200;
const FORCED_SIDEBAR_WIDTH = 280;

export interface IDshLayoutPolicy {
	/** Re-run layout collapse (call right after adopt so Chat does not keep an empty left gutter). */
	refresh(): void;
	dispose(): void;
}

interface IDshLayoutActions {
	setViewportWidth?: (width: number) => void;
	setSidebar?: (px: number) => void;
	toggleSidebar?: () => void;
}

/**
 * Install CSS + layout patches that park the hollow AppFrame after
 * `main` / `sidebar` are adopted into workbench Views.
 */
export function installExternalSidebarLayoutPolicy(host: HTMLElement): IDshLayoutPolicy {
	const doc = host.ownerDocument;
	const style = ensurePolicyStyle(doc);
	host.dataset.dshExternalSidebar = '1';
	host.dataset.dshComposeRoots = '1';

	let trackHidden = false;
	let patchedActions: IDshLayoutActions | undefined;

	/**
	 * After adoptBlock(), the live `[data-slot=sidebar]` node leaves `host` and
	 * lives in the workbench conversation sidebar View. The only in-host marker left is
	 * the sentinel. Querying `[data-dsh-adopted-slot]` on `host` always misses.
	 */
	const isSidebarAdoptedExternally = (): boolean => {
		if (host.querySelector('[data-dsh-sidebar-sentinel="sidebar"]')) {
			return true;
		}
		return !!doc.querySelector('[data-dsh-adopted-slot="sidebar"]');
	};

	const isMainAdoptedExternally = (): boolean => {
		if (host.querySelector('[data-dsh-sidebar-sentinel="main"]')) {
			return true;
		}
		return !!doc.querySelector('[data-dsh-adopted-slot="main"]');
	};

	const hideTrackWhenReady = (): void => {
		if (trackHidden) {
			return;
		}
		// Only after the workbench View has adopted the live node. Collapsing
		// earlier races adoptBlock() and deletes `[data-slot=sidebar]` — the
		// right pane then stays on "Waiting for DSH Sidebar...".
		if (!isSidebarAdoptedExternally()) {
			return;
		}
		trackHidden = true;
		host.classList.add('dsh-external-sidebar');
	};

	/**
	 * Settings open only via Accounts → DSH Settings. Delete Host launcher /
	 * notice nodes from the adopted sidebar (and any in-frame remnants).
	 */
	let trackCollapsed = false;
	let settingsStripped = false;

	const stripHostSettingsEntries = (): void => {
		if (settingsStripped) {
			// Cheap presence check — avoid six full-document queries every poll.
			if (!doc.querySelector('[data-dsh-adopted-slot="sidebar"] [data-slot="settings.launcher"], [data-dsh-adopted-slot="sidebar"] [class*="noticeRow"], [data-slot="settings.launcher"]')) {
				return;
			}
		}
		let removed = false;
		for (const selector of [
			'[data-dsh-adopted-slot="sidebar"] [data-slot="settings.launcher"]',
			'[data-dsh-adopted-slot="sidebar"] [data-dsh-block="settings.launcher"]',
			'[data-dsh-adopted-slot="sidebar"] [class*="noticeRow"]',
			'[data-slot="settings.launcher"]',
			'[data-dsh-block="settings.launcher"]',
		]) {
			for (const el of doc.querySelectorAll(selector)) {
				el.remove();
				removed = true;
			}
		}
		// Host AccountMenu often mounts as aria-haspopup=dialog next to the foot row.
		for (const el of doc.querySelectorAll('[data-dsh-adopted-slot="sidebar"] button[aria-haspopup="dialog"]')) {
			el.remove();
			removed = true;
		}
		if (removed || settingsStripped === false) {
			settingsStripped = true;
		}
	};

	const collapseAppFrameTrack = (): void => {
		if (!isSidebarAdoptedExternally()) {
			return;
		}
		if (!trackCollapsed) {
			for (const el of host.querySelectorAll<HTMLElement>('[data-slot="sidebar"]')) {
				if (el.hasAttribute('data-dsh-adopted-slot')) {
					continue;
				}
				// Remount leftovers only — never the node waiting for adoptBlock.
				el.remove();
			}
			for (const el of host.querySelectorAll('[data-slot="shell.leading"]')) {
				el.remove();
			}
			// Collapse every AppFrame left-track candidate, not only the first match.
			for (const col of host.querySelectorAll<HTMLElement>('[class*="_sidebarCol"], [class*="sidebarCol"], [data-slot="sidebar-column"]')) {
				if (col.querySelector('[data-slot="sidebar"]:not([data-dsh-adopted-slot])')) {
					continue;
				}
				col.remove();
			}
			// Residual AppFrame splitters / drag handles between sidebar and main.
			for (const sash of host.querySelectorAll(
				'[class*="_sidebarSash"], [class*="sidebarSash"], [class*="SidebarSash"], [data-slot="sidebar-sash"], [data-dsh-block="sidebar-sash"]'
			)) {
				sash.remove();
			}
			for (const el of host.querySelectorAll('[data-slot="shell.bottom"], [data-shell-bottom]')) {
				el.remove();
			}
			if (isMainAdoptedExternally()) {
				for (const el of host.querySelectorAll<HTMLElement>('[data-slot="main"]')) {
					if (el.hasAttribute('data-dsh-adopted-slot')) {
						continue;
					}
					el.remove();
				}
				host.classList.add('dsh-compose-hollow');
			}
			trackCollapsed = true;
		}
		// AppFrame may rewrite inline grid tracks; re-assert without re-walking removals.
		for (const frame of host.querySelectorAll<HTMLElement>('[class*="_frame"]')) {
			if (isMainAdoptedExternally()) {
				frame.style.setProperty('display', 'none', 'important');
			}
		}
		stripHostSettingsEntries();
	};

	const findLayoutActions = (): IDshLayoutActions | undefined => {
		const roots: HTMLElement[] = [];
		const frame = host.querySelector<HTMLElement>('[class*="_frame"]');
		if (frame) {
			roots.push(frame);
		}
		roots.push(host);
		for (const root of roots) {
			const fiberKey = Object.keys(root).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
			if (!fiberKey) {
				continue;
			}
			let fiber: { memoizedProps?: Record<string, unknown>; pendingProps?: Record<string, unknown>; return?: unknown } | null =
				(root as unknown as Record<string, unknown>)[fiberKey] as typeof fiber;
			for (let i = 0; i < 64 && fiber; i++) {
				const props = (fiber.memoizedProps || fiber.pendingProps) as { actions?: IDshLayoutActions } | undefined;
				if (props?.actions && typeof props.actions === 'object') {
					return props.actions;
				}
				fiber = fiber.return as typeof fiber;
			}
		}
		return undefined;
	};

	/**
	 * Clamp AppFrame viewport reports and keep sidebar preference expanded so
	 * ui-sidebar mounts `[data-slot=sidebar]` even when the Chat pane is narrow.
	 * Host toggle is removed — the workbench View owns visibility.
	 */
	const ensureLayoutPatched = (): void => {
		const actions = findLayoutActions();
		if (!actions) {
			return;
		}
		const adopted = isSidebarAdoptedExternally();
		// Columns live in ViewPanes — avoid setSidebar/viewport spam once both
		// sidebar and main are adopted (hollow park).
		if (adopted && isMainAdoptedExternally()) {
			hideTrackWhenReady();
			collapseAppFrameTrack();
			return;
		}
		if (patchedActions !== actions) {
			patchedActions = actions;
			const originalSetViewport = actions.setViewportWidth?.bind(actions);
			if (originalSetViewport) {
				actions.setViewportWidth = (width: number) => {
					originalSetViewport(Math.max(width, FORCED_VIEWPORT_MIN));
				};
			}
			const originalSetSidebar = actions.setSidebar?.bind(actions);
			if (originalSetSidebar) {
				actions.setSidebar = (px: number) => {
					// Keep an expanded preference forever after adopt. Zeroing the
					// preference flips SidebarRoot into rail/collapsed mode inside
					// our ViewPane (labels vanish, footArea hides). The AppFrame
					// left gutter is killed by CSS grid overrides, not sidebar=0.
					originalSetSidebar(isSidebarAdoptedExternally() ? Math.max(px, FORCED_SIDEBAR_WIDTH) : px);
				};
			}
			delete actions.toggleSidebar;
			actions.setViewportWidth?.(FORCED_VIEWPORT_MIN);
			// Set expanded preference once at patch time. Repeating setSidebar on
			// every poll forces Host React layout while the aux-bar sash moves.
			actions.setSidebar?.(FORCED_SIDEBAR_WIDTH);
		} else if (!adopted) {
			actions.setSidebar?.(FORCED_SIDEBAR_WIDTH);
		}
		if (adopted) {
			hideTrackWhenReady();
			collapseAppFrameTrack();
		}
	};

	const refresh = (): void => {
		// Steady state: only cheap settings presence + grid re-assert.
		if (trackHidden && trackCollapsed && patchedActions && isSidebarAdoptedExternally()) {
			// React may remount the left track; fall back to a full collapse pass.
			if (host.querySelector('[class*="_sidebarCol"], [class*="sidebarCol"], [data-slot="sidebar-column"], [data-slot="shell.leading"], [data-slot="shell.bottom"]')) {
				trackCollapsed = false;
				collapseAppFrameTrack();
				return;
			}
			for (const frame of host.querySelectorAll<HTMLElement>('[class*="_frame"]')) {
				frame.style.setProperty('grid-template-columns', '0px minmax(0, 1fr) minmax(0, 0px)', 'important');
				frame.style.setProperty('grid-template-rows', 'minmax(0, 1fr) 0px', 'important');
			}
			stripHostSettingsEntries();
			return;
		}
		ensureLayoutPatched();
		stripHostSettingsEntries();
		hideTrackWhenReady();
		if (isSidebarAdoptedExternally()) {
			collapseAppFrameTrack();
		}
	};

	refresh();

	// Fast poll until adopted+collapsed, then slow keep-alive against React remounts.
	let interval = doc.defaultView?.setInterval(() => {
		refresh();
		if (trackHidden && trackCollapsed && isSidebarAdoptedExternally()) {
			if (interval !== undefined) {
				doc.defaultView?.clearInterval(interval);
			}
			interval = doc.defaultView?.setInterval(refresh, 2000);
		}
	}, 100);

	return {
		refresh,
		dispose: () => {
			if (interval !== undefined) {
				doc.defaultView?.clearInterval(interval);
			}
			delete host.dataset.dshExternalSidebar;
			delete host.dataset.dshComposeRoots;
			host.classList.remove('dsh-external-sidebar', 'dsh-compose-hollow');
			style.remove();
		},
	};
}

function policyStyleText(): string {
	return `
/* AppFrame left track off ONLY after sidebar is adopted into the workbench view.
 * Do not collapse .dsh-surface-host frames before adopt — that keeps Host from
 * mounting data-slot=sidebar (0-width track) and races ViewPane adoption. */
.dsh-external-sidebar [data-slot="sidebar"]:not([data-dsh-adopted-slot]),
.dsh-external-sidebar [data-slot="shell.leading"],
.dsh-external-sidebar [class*="_sidebarCol"],
.dsh-external-sidebar [class*="sidebarCol"],
.dsh-external-sidebar [data-slot="sidebar-column"],
.dsh-external-sidebar [class*="_sidebarSash"],
.dsh-external-sidebar [class*="sidebarSash"],
.dsh-external-sidebar [data-slot="sidebar-sash"],
.dsh-external-sidebar [data-dsh-sidebar-sentinel] {
	display: none !important;
	width: 0 !important;
	min-width: 0 !important;
	max-width: 0 !important;
	height: 0 !important;
	overflow: hidden !important;
	flex: 0 0 0px !important;
	padding: 0 !important;
	border: none !important;
	pointer-events: none !important;
}
/* Left + bottom grid tracks must collapse after adopt; display:none alone still leaves track size. */
.dsh-external-sidebar [class*="_frame"] {
	grid-template-columns: 0px minmax(0, 1fr) minmax(0, 0px) !important;
	grid-template-rows: minmax(0, 1fr) 0px !important;
}
/* Compose: both main and sidebar live in ViewPanes — hide parked AppFrame. */
.dsh-compose-hollow [class*="_frame"] {
	display: none !important;
}
[data-dsh-adopted-slot="main"] {
	width: 100% !important;
	height: 100% !important;
	min-width: 0 !important;
	min-height: 0 !important;
	max-width: none !important;
	max-height: none !important;
	display: flex !important;
	flex-direction: column !important;
	box-sizing: border-box !important;
	overflow: hidden !important;
}
/* Adopted sidebar fills the ViewPane; never show the 56px rail mode.
 * Host SidebarRoot is height:100% + scrollRegion flex:1; WorkspaceBrowser
 * defaults to flex:none / max-height:100cqh (content-sized). Force the
 * height chain so stretching the workbench sidebar paints to the bottom. */
[data-dsh-adopted-slot="sidebar"] {
	width: 100% !important;
	height: 100% !important;
	min-width: 0 !important;
	min-height: 0 !important;
	max-width: none !important;
	max-height: none !important;
	display: flex !important;
	flex-direction: column !important;
	align-self: stretch !important;
	box-sizing: border-box !important;
	overflow: hidden !important;
}
/* Beat Host's inline width from AppFrame props (style={{ width }}). */
[data-dsh-adopted-slot="sidebar"][style] {
	width: 100% !important;
	height: 100% !important;
}
/* scrollRegion / scrollArea / regionArea: occupy leftover column height. */
[data-dsh-adopted-slot="sidebar"] [class*="scrollRegion"],
[data-dsh-adopted-slot="sidebar"] [class*="scrollArea"],
[data-dsh-adopted-slot="sidebar"] [class*="regionArea"] {
	flex: 1 1 auto !important;
	min-height: 0 !important;
	max-height: none !important;
}
/* WorkspaceBrowser .root:not(.rail) { flex:none; max-height:100cqh } — stretch. */
[data-dsh-adopted-slot="sidebar"] [data-slot="sidebar.workspaces"],
[data-dsh-adopted-slot="sidebar"] [data-slot="sidebar.workspaces"] > * {
	flex: 1 1 auto !important;
	min-height: 0 !important;
	max-height: none !important;
	height: auto !important;
	align-self: stretch !important;
}
/* Keep foot seat at the bottom even when settings/account nodes are stripped. */
[data-dsh-adopted-slot="sidebar"] [class*="footArea"] {
	flex: none !important;
	margin-top: auto !important;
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
