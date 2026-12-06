/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { dshTrustedPolicy } from './dshTrustedTypes.js';

/**
 * The IDE-owned shell scaffold around the official DSH AppEntry.
 *
 * Layers, from the outside in:
 *
 *   surface  parked shell / clipping and stacking boundary (boot before canvases)
 *   frame    compose parking root (`#root`); sidebar/main portal into ViewPanes
 *   blocks   official DSH slot tree (`sidebar` / `main` on canvases,
 *            `main.conversation`, `conversation.composer`, `rightbar`, …)
 *
 * Connection chrome (ConnectionIndicator + reconnect) lives on the window-level
 * `IDshConnectionService`, not in this skeleton. The skeleton is only a content
 * placeholder until official blocks appear — no fake header actions / status.
 */

export interface IDshShellChrome {
	readonly host: HTMLElement;
	readonly surface: HTMLElement;
	readonly frame: HTMLElement;
	readonly root: HTMLElement;
	readonly skeleton: HTMLElement;
	/** Official `[data-slot]` names currently under `root` / canvas hosts. */
	listBlocks(): readonly string[];
	getBlock(slot: string): HTMLElement | undefined;
	/**
	 * Called whenever the tagged block set changes (including canvas portals).
	 */
	readonly onDidChangeBlocks: (listener: (blocks: readonly string[]) => void) => { dispose(): void };
	/** Observe a CanvasHost container for `[data-slot]` changes (portaled parts). */
	observeCanvas(container: HTMLElement): void;
	reveal(): void;
	dispose(): void;
}

const SKELETON_STYLE_ID = 'dsh-shell-skeleton-style';

export function createDshShellChrome(host: HTMLElement): IDshShellChrome {
	const doc = host.ownerDocument;
	const previousRoot = host.querySelector<HTMLElement>(':scope > #root');

	const surface = doc.createElement('div');
	surface.className = 'dsh-shell-layer dsh-shell-surface';
	surface.dataset.dshLayer = 'surface';
	surface.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;transform:translateZ(0);isolation:isolate;';

	const frame = doc.createElement('div');
	frame.className = 'dsh-shell-layer dsh-shell-frame';
	frame.dataset.dshLayer = 'frame';
	frame.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;';

	const root = previousRoot ?? doc.createElement('div');
	root.id = 'root';
	root.className = 'dsh-shell-root';
	root.dataset.dshLayer = 'root';
	root.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0;';
	if (root.parentElement !== frame) {
		frame.append(root);
	}

	const skeleton = createDshBootSkeleton(doc, 'main');
	surface.append(frame, skeleton);
	host.dataset.dshSkeleton = 'boot';
	if (surface.parentElement !== host) {
		host.append(surface);
	}

	host.classList.add('dsh-shell-host');
	host.dataset.dshShell = 'native';
	host.style.setProperty('contain', 'layout paint');
	host.style.setProperty('transform', 'translateZ(0)');

	const style = ensureSkeletonStyle(doc);
	let disposed = false;
	let revealTimer: number | undefined;
	let lastBlockNames = '';
	const blockListeners = new Set<(blocks: readonly string[]) => void>();

	const reveal = (): void => {
		if (disposed || skeleton.classList.contains('is-revealed')) {
			return;
		}
		skeleton.classList.add('is-revealed');
		revealTimer = window.setTimeout(() => skeleton.remove(), 220);
		host.dataset.dshShellStage = 'blocks';
		host.dataset.dshSkeleton = 'revealed';
	};

	const collectBlocks = (): string[] => {
		const blocks = new Set<string>();
		const scan = (scope: ParentNode): void => {
			for (const element of scope.querySelectorAll<HTMLElement>('[data-slot]')) {
				const slot = element.getAttribute('data-slot');
				if (slot === null || slot === '') {
					continue;
				}
				// Tag once — rewriting dataset on every scan forces style/attr work during resize.
				if (element.dataset.dshBlock !== slot) {
					element.dataset.dshBlock = slot;
				}
				blocks.add(slot);
			}
		};
		scan(root);
		// CanvasHost portals: slots live under ViewPane canvases, not only #root.
		for (const canvas of doc.querySelectorAll('[data-dsh-canvas]')) {
			scan(canvas);
		}
		return [...blocks].sort();
	};

	const tagBlocks = (): void => {
		if (disposed) {
			return;
		}
		const names = collectBlocks();
		host.dataset.dshBlocks = String(names.length);
		host.dataset.dshBlockNames = names.join(',');
		if (names.includes('main.conversation') && names.includes('conversation.composer')) {
			reveal();
		}
		const joined = names.join(',');
		if (joined !== lastBlockNames) {
			lastBlockNames = joined;
			for (const listener of [...blockListeners]) {
				listener(names);
			}
		}
	};

	/** Coalesce MutationObserver storms from Host React reflow while the sash moves. */
	let tagRaf = 0;
	const scheduleTagBlocks = (): void => {
		if (tagRaf !== 0 || disposed) {
			return;
		}
		tagRaf = (doc.defaultView ?? window).requestAnimationFrame(() => {
			tagRaf = 0;
			tagBlocks();
		});
	};

	const getBlock = (slot: string): HTMLElement | undefined => {
		// Prefer live portal targets under ViewPane canvases; fall back to parked root.
		for (const canvas of doc.querySelectorAll(`[data-dsh-canvas]`)) {
			const inCanvas = canvas.querySelector<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`);
			if (inCanvas) {
				return inCanvas;
			}
		}
		return root.querySelector<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`) ?? undefined;
	};

	const observer = new MutationObserver(scheduleTagBlocks);
	observer.observe(root, { childList: true, subtree: true });
	// Portals mount as direct body children; subtree:true on body re-scans the
	// whole workbench on every Host chat reflow during aux-bar sash drag.
	const documentObserver = new MutationObserver(scheduleTagBlocks);
	documentObserver.observe(doc.body, { childList: true, subtree: false });
	// Observe already-registered canvases; surface service also fires block events.
	for (const canvas of doc.querySelectorAll('[data-dsh-canvas]')) {
		observer.observe(canvas, { childList: true, subtree: true });
	}
	tagBlocks();

	return {
		host,
		surface,
		frame,
		root,
		skeleton,
		listBlocks: () => collectBlocks(),
		getBlock,
		observeCanvas: (container: HTMLElement) => {
			if (disposed) {
				return;
			}
			observer.observe(container, { childList: true, subtree: true });
			scheduleTagBlocks();
		},
		onDidChangeBlocks: (listener) => {
			blockListeners.add(listener);
			return {
				dispose: () => {
					blockListeners.delete(listener);
				},
			};
		},
		reveal,
		dispose: () => {
			if (disposed) {
				return;
			}
			disposed = true;
			observer.disconnect();
			documentObserver.disconnect();
			if (tagRaf !== 0) {
				(doc.defaultView ?? window).cancelAnimationFrame(tagRaf);
				tagRaf = 0;
			}
			blockListeners.clear();
			if (revealTimer !== undefined) {
				window.clearTimeout(revealTimer);
			}
			skeleton.remove();
			frame.remove();
			surface.remove();
			style.remove();
			delete host.dataset.dshSkeleton;
			delete host.dataset.dshChromeStatus;
		},
	};
}

function ensureSkeletonStyle(doc: Document): HTMLStyleElement {
	const existing = doc.getElementById(SKELETON_STYLE_ID) as HTMLStyleElement | null;
	if (existing !== null) {
		return existing;
	}
	const style = doc.createElement('style');
	style.id = SKELETON_STYLE_ID;
	style.dataset.dshShellSkeleton = '';
	style.textContent = `
.dsh-boot-skeleton {
	position: absolute;
	inset: 0;
	z-index: 20;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	background: var(--vscode-sideBar-background, var(--vscode-editor-background, #ffffff));
	color: var(--vscode-sideBar-foreground, var(--vscode-editor-foreground, #1f1f1f));
	overflow: hidden;
	opacity: 1;
	transition: opacity 200ms ease;
	pointer-events: none;
}
.dsh-boot-skeleton--flow {
	position: relative;
	inset: auto;
	flex: 1 1 auto;
	width: 100%;
	height: 100%;
	min-height: 0;
}
.dsh-boot-skeleton.is-revealed { opacity: 0; }
.dsh-boot-skeleton__body {
	display: flex; gap: 12px; min-height: 0; flex: 1 1 auto;
	padding: 14px;
	box-sizing: border-box;
}
.dsh-boot-skeleton__main {
	min-width: 0; flex: 1 1 auto;
	display: flex; flex-direction: column; gap: 10px;
}
.dsh-boot-skeleton__title { height: 22px; width: 72%; border-radius: 6px; }
.dsh-boot-skeleton__line { height: 10px; border-radius: 6px; }
.dsh-boot-skeleton__line--long { width: 92%; }
.dsh-boot-skeleton__line--mid { width: 76%; }
.dsh-boot-skeleton__line--short { width: 54%; }
.dsh-boot-skeleton__spacer-line { flex: 1 1 auto; }
.dsh-boot-skeleton__composer {
	height: 58px; margin-top: auto; border-radius: 14px;
	border: 1px solid var(--vscode-input-border, rgba(127,127,127,.25));
	background: var(--vscode-input-background, rgba(127,127,127,.06));
	display: flex; align-items: flex-end; gap: 8px; padding: 9px;
	box-sizing: border-box;
}
.dsh-boot-skeleton__composer-line {
	height: 8px; width: 70%; border-radius: 999px;
	background: var(--vscode-editor-foreground, #1f1f1f); opacity: .12;
	margin-bottom: 4px;
}
.dsh-boot-skeleton__rail {
	display: flex; flex-direction: column; gap: 8px; padding: 12px;
	box-sizing: border-box; flex: 1 1 auto;
}
.dsh-boot-skeleton__rail-dot {
	width: 28px; height: 28px; border-radius: 8px;
	background: var(--vscode-editor-foreground, #1f1f1f); opacity: .08;
}
.dsh-boot-skeleton__shine {
	background-image: linear-gradient(100deg, transparent 20%, rgba(255,255,255,.22) 40%, transparent 60%);
	background-size: 220% 100%;
	animation: dsh-skeleton-shine 1.6s ease-in-out infinite;
}
@keyframes dsh-skeleton-shine {
	from { background-position: 120% 0; }
	to { background-position: -120% 0; }
}
@media (prefers-reduced-motion: reduce) {
	.dsh-boot-skeleton__shine { animation: none; }
}
`;
	doc.head.append(style);
	return style;
}

export type DshBootSkeletonKind = 'main' | 'sidebar' | 'rightbar';

/**
 * Shared boot / offline skeleton for the parked shell host and visible CanvasHosts.
 * Connection copy stays in the status bar — this is structure only.
 * `flow: true` for document-flow ViewPane canvases; omit for absolute overlay on the parked host.
 */
export function createDshBootSkeleton(
	doc: Document,
	kind: DshBootSkeletonKind,
	options?: { flow?: boolean },
): HTMLElement {
	ensureSkeletonStyle(doc);
	const skeleton = doc.createElement('div');
	skeleton.className = options?.flow ? 'dsh-boot-skeleton dsh-boot-skeleton--flow' : 'dsh-boot-skeleton';
	skeleton.dataset.dshLayer = 'skeleton';
	skeleton.dataset.dshSkeletonKind = kind;
	skeleton.setAttribute('role', 'presentation');
	skeleton.setAttribute('aria-hidden', 'true');

	const skeletonHtml = kind === 'sidebar' || kind === 'rightbar'
		? `
		<div class="dsh-boot-skeleton__rail">
			<div class="dsh-boot-skeleton__rail-dot"></div>
			<div class="dsh-boot-skeleton__rail-dot"></div>
			<div class="dsh-boot-skeleton__rail-dot"></div>
			<div class="dsh-boot-skeleton__rail-dot"></div>
		</div>
	`
		: `
		<div class="dsh-boot-skeleton__body">
			<div class="dsh-boot-skeleton__main">
				<div class="dsh-boot-skeleton__title dsh-boot-skeleton__shine"></div>
				<div class="dsh-boot-skeleton__line dsh-boot-skeleton__line--long dsh-boot-skeleton__shine"></div>
				<div class="dsh-boot-skeleton__line dsh-boot-skeleton__line--mid dsh-boot-skeleton__shine"></div>
				<div class="dsh-boot-skeleton__line dsh-boot-skeleton__line--long dsh-boot-skeleton__shine"></div>
				<div class="dsh-boot-skeleton__line dsh-boot-skeleton__line--short dsh-boot-skeleton__shine"></div>
				<div class="dsh-boot-skeleton__spacer-line"></div>
				<div class="dsh-boot-skeleton__composer">
					<div class="dsh-boot-skeleton__composer-line dsh-boot-skeleton__shine"></div>
				</div>
			</div>
		</div>
	`;
	skeleton.innerHTML = (dshTrustedPolicy?.createHTML(skeletonHtml) ?? skeletonHtml) as string;
	return skeleton;
}
