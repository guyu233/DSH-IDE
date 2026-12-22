/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { Event } from '../../../../../base/common/event.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import type { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import type { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { ColorScheme } from '../../../../../platform/theme/common/theme.js';
import type { IDshConnectionService } from '../../../dshConnection/common/dshConnection.js';
import { DshSurfaceService } from '../../electron-browser/dshSurfaceService.js';
import { DSH_THEME_HOST_SELECTOR } from '../../../dshShell/common/dshShellStyleScope.js';

suite('DSH surface canvas lifetime', () => {

	const store = ensureNoDisposablesAreLeakedInTestSuite();

	function createSurface(): DshSurfaceService {
		const workspace = {
			onDidChangeWorkspaceFolders: Event.None,
			getWorkspace: () => ({ folders: [] }),
		} as unknown as IWorkspaceContextService;
		const connection = {
			bindSurfaceActions() { },
			attachHost() { },
			notifyConnecting() { },
			notifySurfaceBooted() { },
			notifyDisconnected() { },
			notifyHostConnectionState() { },
			notifyBlocks() { },
		} as unknown as IDshConnectionService;
		const theme = {
			getColorTheme: () => ({ type: ColorScheme.DARK }),
			onDidColorThemeChange: Event.None,
		} as unknown as IThemeService;
		return store.add(new DshSurfaceService(workspace, connection, theme));
	}

	function cleanupDom(): void {
		for (const selector of ['#dsh-shell-skeleton-style', '.dsh-surface-parking', '.dsh-surface-host', '.dsh-test-pane']) {
			for (const element of document.querySelectorAll(selector)) {
				element.remove();
			}
		}
	}

	test('mounts the single host box into a pane and re-parents the same node', () => {
		const surface = createSurface();
		const host = surface.getSurfaceHost();
		assert.strictEqual(surface.getSurfaceHost(), host);

		const firstPane = document.createElement('div');
		firstPane.className = 'dsh-test-pane';
		document.body.append(firstPane);
		let registrations = 0;
		store.add(surface.onDidChangeCanvases(() => registrations++));
		surface.mountSurfaceHost(firstPane);
		assert.strictEqual(host.parentElement, firstPane);

		// A re-created pane adopts the same node: the embedded AppFrame grid keeps
		// its container, so the DSH subtree is not remounted.
		const secondPane = document.createElement('div');
		secondPane.className = 'dsh-test-pane';
		document.body.append(secondPane);
		surface.mountSurfaceHost(secondPane);
		assert.strictEqual(surface.getSurfaceHost(), host);
		assert.strictEqual(host.parentElement, secondPane);
		assert.strictEqual(registrations, 0);

		cleanupDom();
	});

	test('parks the host in a zero-box node instead of unmounting it', () => {
		const surface = createSurface();
		const host = surface.getSurfaceHost();
		const pane = document.createElement('div');
		pane.className = 'dsh-test-pane';
		document.body.append(pane);
		surface.mountSurfaceHost(pane);
		assert.strictEqual(host.parentElement, pane);

		surface.parkSurfaceHost();
		const parking = document.querySelector('.dsh-surface-parking');
		assert.ok(parking);
		assert.strictEqual(host.parentElement, parking);
		assert.ok(host.isConnected);
		assert.strictEqual(surface.getSurfaceHost(), host);
		// No fake geometry while parked (WB-Q4): the frame must not be handed a
		// synthetic 1024×768 viewport.
		assert.strictEqual(host.style.width, '');
		assert.strictEqual(host.style.height, '');
		assert.strictEqual(host.style.visibility, 'hidden');

		cleanupDom();
	});

	test('publishes [data-slot] names from the host subtree', async () => {
		const surface = createSurface();
		const host = surface.getSurfaceHost();
		const slot = document.createElement('div');
		slot.setAttribute('data-slot', 'main.conversation');
		host.append(slot);
		await Promise.resolve();
		await Promise.resolve();
		assert.ok(surface.listBlocks().includes('main.conversation'));
		slot.setAttribute('data-slot', 'conversation.composer');
		await Promise.resolve();
		await Promise.resolve();
		assert.ok(surface.listBlocks().includes('conversation.composer'));
		assert.ok(!surface.listBlocks().includes('main.conversation'));
		cleanupDom();
	});

	test('theme bridge exposes a connected floating portal root among theme roots', () => {
		createSurface();
		const theme = (globalThis as { __DSH_IDE_THEME__?: {
			getFloatingPortalRoot(): HTMLElement | undefined;
			getRoots(): readonly HTMLElement[];
		} }).__DSH_IDE_THEME__;
		assert.ok(theme);
		const floating = theme!.getFloatingPortalRoot();
		assert.ok(floating instanceof HTMLElement);
		assert.ok(floating!.isConnected);
		assert.ok(floating!.hasAttribute('data-dsh-floating-portal'));
		assert.ok(theme!.getRoots().includes(floating!));
		cleanupDom();
		floating?.remove();
	});

	test('body third-party portal orphans become theme roots without painting body', async () => {
		createSurface();
		const theme = (globalThis as { __DSH_IDE_THEME__?: {
			getRoots(): readonly HTMLElement[];
		} }).__DSH_IDE_THEME__;
		assert.ok(theme);

		const orphan = document.createElement('div');
		orphan.className = 'dsham_modalRoot';
		document.body.append(orphan);

		await new Promise<void>((resolve) => {
			queueMicrotask(() => resolve());
		});

		assert.ok(orphan.hasAttribute('data-dsh-body-theme-orphan'));
		assert.ok(theme!.getRoots().includes(orphan));
		assert.ok(!theme!.getRoots().includes(document.body as unknown as HTMLElement));

		orphan.remove();
		await new Promise<void>((resolve) => {
			queueMicrotask(() => resolve());
		});
		assert.ok(!theme!.getRoots().includes(orphan));
		cleanupDom();
	});

	test('all theme roots (host, canvas, floating, orphan, adopted) carry the single marker selector', async () => {
		const surface = createSurface();
		const theme = (globalThis as { __DSH_IDE_THEME__?: { getRoots(): readonly HTMLElement[] } }).__DSH_IDE_THEME__;
		assert.ok(theme);
		const host = surface.getSurfaceHost();
		const canvas = surface.getRightbarCanvas();
		const floating = theme!.getRoots().find((node) => node.hasAttribute('data-dsh-floating-portal'));
		assert.ok(floating, 'floating portal root should be registered');
		const orphan = document.createElement('div');
		orphan.className = 'dsham_modalRoot';
		document.body.append(orphan);
		const adoptedTarget = document.createElement('div');
		document.body.append(adoptedTarget);
		const portal = document.createElement('div');
		adoptedTarget.append(portal);
		assert.strictEqual(surface.adoptPortal(portal, adoptedTarget), true);
		surface.markThemeHost(document.body);
		// MutationObserver delivers the orphan registration on a microtask.
		await Promise.resolve();
		await Promise.resolve();
		const roots = theme!.getRoots();
		for (const node of [host, canvas, floating!, orphan, adoptedTarget]) {
			assert.ok(roots.includes(node), 'expected theme root');
			assert.ok(node.matches(DSH_THEME_HOST_SELECTOR), 'theme root must match selector');
			assert.ok(node.hasAttribute('data-dsh-theme-host'));
		}
		assert.ok(!document.body.hasAttribute('data-dsh-theme-host'));
		assert.ok(!document.body.matches(DSH_THEME_HOST_SELECTOR));
		// Unmarking removes the node from the roots.
		surface.unmarkThemeHost(adoptedTarget);
		assert.ok(!theme!.getRoots().includes(adoptedTarget));
		orphan.remove();
		adoptedTarget.remove();
		cleanupDom();
	});
});
