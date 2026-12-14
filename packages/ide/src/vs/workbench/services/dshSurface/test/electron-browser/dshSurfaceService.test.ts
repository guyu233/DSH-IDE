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

	test('hands every pane the same conversation canvas', () => {
		const surface = createSurface();
		const canvas = surface.getMainCanvas();
		assert.strictEqual(surface.getMainCanvas(), canvas);

		const firstPane = document.createElement('div');
		firstPane.className = 'dsh-test-pane';
		document.body.append(firstPane);
		firstPane.append(canvas);
		let registrations = 0;
		store.add(surface.onDidChangeCanvases(() => registrations++));
		surface.mountMainCanvas(canvas);
		assert.strictEqual(registrations, 1);

		// A re-created pane adopts the same node: the ui-layout AppFrame portal keeps its
		// container, so the DSH subtree is not remounted.
		const secondPane = document.createElement('div');
		secondPane.className = 'dsh-test-pane';
		document.body.append(secondPane);
		secondPane.append(surface.getMainCanvas());
		surface.mountMainCanvas(canvas);
		assert.strictEqual(registrations, 1);
		assert.strictEqual(canvas.parentElement, secondPane);

		cleanupDom();
	});

	test('parks the canvas instead of unmounting it when a pane goes away', () => {
		const surface = createSurface();
		const canvas = surface.getMainCanvas();
		const pane = document.createElement('div');
		pane.className = 'dsh-test-pane';
		document.body.append(pane);
		pane.append(canvas);
		surface.mountMainCanvas(canvas);

		surface.parkMainCanvas();
		const parking = document.querySelector('.dsh-surface-parking');
		assert.ok(parking);
		assert.strictEqual(canvas.parentElement, parking);
		assert.ok(canvas.isConnected);
		assert.strictEqual(surface.getMainCanvas(), canvas);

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
});
