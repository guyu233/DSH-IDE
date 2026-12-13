/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { spy } from 'sinon';
import { $, append, Dimension } from '../../../../../base/browser/dom.js';
import { Orientation } from '../../../../../base/browser/ui/sash/sash.js';
import { PaneView } from '../../../../../base/browser/ui/splitview/paneview.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { Event } from '../../../../../base/common/event.js';
import { toDisposable } from '../../../../../base/common/lifecycle.js';
import { mock } from '../../../../../base/test/common/mock.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { ViewPane } from '../../../../browser/parts/views/viewPane.js';
import { ViewPaneContainer } from '../../../../browser/parts/views/viewPaneContainer.js';
import { IViewContainerModel, IViewDescriptor, IViewDescriptorService, ViewContainer, ViewContainerLocation } from '../../../../common/views.js';
import { IExtensionService } from '../../../../services/extensions/common/extensions.js';
import { IWorkbenchLayoutService, Position } from '../../../../services/layout/browser/layoutService.js';
import { TestLayoutService, workbenchInstantiationService } from '../../workbenchTestServices.js';

/** Minimal concrete ViewPane so a real pane is materialized in the container. */
class TestViewPane extends ViewPane { }

suite('ViewPaneContainer', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();

	test('keeps pane-internal bottom spacing independent of inter-panel spacing', async () => {
		const instantiationService = workbenchInstantiationService(undefined, store);
		const layoutService = new class extends TestLayoutService {
			compact = false;
			spacing = 4;
			floating = true;
			position = Position.BOTTOM;
			override isModernUICompact() { return this.compact; }
			override getPanelSpacing() { return this.spacing; }
			override isFloatingPanelsEnabled() { return this.floating; }
			override getPanelPosition() { return this.position; }
		}();
		instantiationService.stub(IWorkbenchLayoutService, layoutService);
		const viewContainer: ViewContainer = {
			id: 'test.viewPaneContainer',
			title: { value: 'Test', original: 'Test' },
			ctorDescriptor: new SyncDescriptor(ViewPaneContainer),
		};
		const model = new class extends mock<IViewContainerModel>() {
			override readonly visibleViewDescriptors = [];
			override readonly onDidAddVisibleViewDescriptors = Event.None;
			override readonly onDidRemoveVisibleViewDescriptors = Event.None;
			override readonly onDidChangeActiveViewDescriptors = Event.None;
			override setSizes() { }
		}();
		let location = ViewContainerLocation.Sidebar;
		instantiationService.stub(IViewDescriptorService, new class extends mock<IViewDescriptorService>() {
			override getViewContainerById() { return viewContainer; }
			override getViewContainerModel() { return model; }
			override getViewContainerLocation() { return location; }
			override canMoveViews() { return false; }
			override readonly onDidChangeContainerLocation = Event.None;
		}());
		const element = append(mainWindow.document.body, $('.view-pane-container-test'));
		store.add(toDisposable(() => element.remove()));
		const container = store.add(instantiationService.createInstance(ViewPaneContainer, viewContainer.id, { mergeViewWithContainerWhenSingleView: false }));
		container.create(element);
		await instantiationService.get(IExtensionService).whenInstalledExtensionsRegistered();
		const childLayout = spy(PaneView.prototype, 'layout');
		store.add(toDisposable(() => childLayout.restore()));

		for (const compact of [false, true]) {
			layoutService.compact = compact;
			for (const spacing of [0, 4, 16]) {
				layoutService.spacing = spacing;
				container.layout(new Dimension(300, 600));
			}
		}
		layoutService.compact = false;
		location = ViewContainerLocation.Panel;
		layoutService.position = Position.TOP;
		container.layout(new Dimension(300, 600));
		layoutService.floating = false;
		container.layout(new Dimension(300, 600));

		assert.deepStrictEqual(childLayout.args, [
			[595, 300], [595, 300], [595, 300],
			[599, 300], [599, 300], [599, 300],
			[599, 300], [600, 300],
		]);
	});

	// Baseline for the DEFAULT (option-free) container path: orientation comes
	// from the view-container location and stock pane headers stay visible.
	// This pins the stock contract that remains after DSH removed the private
	// `forceOrientation` / `hidePaneHeaders` container options (R1).
	test('default (no private options): derives orientation from location and keeps pane headers visible', async () => {
		const instantiationService = workbenchInstantiationService(undefined, store);
		const layoutService = new class extends TestLayoutService {
			position = Position.TOP;
			override getPanelPosition() { return this.position; }
		}();
		instantiationService.stub(IWorkbenchLayoutService, layoutService);

		const viewDescriptor: IViewDescriptor = {
			id: 'test.defaultView',
			name: { value: 'Default', original: 'Default' },
			ctorDescriptor: new SyncDescriptor(TestViewPane),
		};
		const viewContainer: ViewContainer = {
			id: 'test.viewPaneContainer.default',
			title: { value: 'Test', original: 'Test' },
			ctorDescriptor: new SyncDescriptor(ViewPaneContainer),
		};
		const model = new class extends mock<IViewContainerModel>() {
			override readonly viewContainer = viewContainer;
			override readonly title = 'Test';
			override readonly icon = undefined;
			override readonly keybindingId = undefined;
			override readonly onDidChangeContainerInfo = Event.None;
			override readonly allViewDescriptors = [viewDescriptor];
			override readonly onDidChangeAllViewDescriptors = Event.None;
			override readonly activeViewDescriptors = [viewDescriptor];
			override readonly onDidChangeActiveViewDescriptors = Event.None;
			override readonly visibleViewDescriptors = [viewDescriptor];
			override readonly onDidAddVisibleViewDescriptors = Event.None;
			override readonly onDidRemoveVisibleViewDescriptors = Event.None;
			override readonly onDidMoveVisibleViewDescriptors = Event.None;
			override isVisible() { return true; }
			override setVisible() { }
			override isCollapsed() { return false; }
			override setCollapsed() { }
			override getSize() { return undefined; }
			override setSizes() { }
			override move() { }
		}();
		let location = ViewContainerLocation.AuxiliaryBar;
		instantiationService.stub(IViewDescriptorService, new class extends mock<IViewDescriptorService>() {
			override getViewContainerById() { return viewContainer; }
			override getViewContainerModel() { return model; }
			override getViewContainerLocation() { return location; }
			override getViewContainerByViewId() { return viewContainer; }
			override getViewDescriptorById() { return viewDescriptor; }
			override getDefaultContainerById() { return viewContainer; }
			override getViewLocationById() { return location; }
			override canMoveViews() { return false; }
			override readonly onDidChangeContainerLocation = Event.None;
			override readonly onDidChangeViewContainers = Event.None;
			override readonly onDidChangeLocation = Event.None;
		}());

		const element = append(mainWindow.document.body, $('.view-pane-container-test-default'));
		store.add(toDisposable(() => element.remove()));
		const container = store.add(instantiationService.createInstance(ViewPaneContainer, viewContainer.id, { mergeViewWithContainerWhenSingleView: false }));
		container.create(element);
		await instantiationService.get(IExtensionService).whenInstalledExtensionsRegistered();

		// (a) AuxiliaryBar -> stock location-derived VERTICAL orientation (not forced).
		container.layout(new Dimension(300, 600));
		assert.strictEqual((container as any).paneview.orientation, Orientation.VERTICAL);

		// (b) Default headers are visible.
		const paneItems: { pane: ViewPane }[] = (container as any).paneItems;
		assert.strictEqual(paneItems.length, 1);
		assert.strictEqual(paneItems[0].pane.headerVisible, true);

		// (c) Panel at TOP -> stock derivation HORIZONTAL (isHorizontal(TOP) === true).
		location = ViewContainerLocation.Panel;
		layoutService.position = Position.TOP;
		container.layout(new Dimension(300, 600));
		assert.strictEqual((container as any).paneview.orientation, Orientation.HORIZONTAL);
	});
});
