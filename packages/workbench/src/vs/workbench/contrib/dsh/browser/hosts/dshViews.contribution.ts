/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { FileAccess } from '../../../../../base/common/network.js';
import { localize2, getNLSLanguage } from '../../../../../nls.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { ViewPaneContainer } from '../../../../browser/parts/views/viewPaneContainer.js';
import { IViewContainersRegistry, IViewDescriptor, IViewsRegistry, ViewContainer, ViewContainerLocation, Extensions as ViewExtensions } from '../../../../common/views.js';
import { DSH_CHAT_VIEW_CONTAINER_ID, DSH_CHAT_VIEW_ID } from './dshViewIds.js';
import { ChatUpdateRequiredView } from '../../../chat/browser/viewsWelcome/chatUpdateRequiredView.js';
import { MANAGED_SETTINGS_UPDATE_VIEW_ID, ManagedSettingsUpdateRequiredContext } from '../../../../services/policies/common/managedSettingsUpdate.js';
import { DshChatViewPane } from './dshChatViewPane.js';

/**
 * Product Conversation door (控制面契约 §1.0 DOOR).
 *
 * Stock-aligned: one ViewPane in the AuxBar Chat container. Session sidebar
 * lives inside `DshChatViewPane` (main + sidebar canvases + in-pane sash),
 * not as a sibling ViewPane. Ctor is `DshChatViewPane`, not stock ChatViewPane.
 */

const chatViewIcon: URI = FileAccess.asBrowserUri('vs/workbench/contrib/dsh/browser/media/dsh-whale.svg');

const chatViewContainer: ViewContainer = Registry.as<IViewContainersRegistry>(ViewExtensions.ViewContainersRegistry).registerViewContainer({
	id: DSH_CHAT_VIEW_CONTAINER_ID,
	title: localize2('dsh.viewContainer.label', "DSH"),
	icon: chatViewIcon,
	ctorDescriptor: new SyncDescriptor(ViewPaneContainer, [DSH_CHAT_VIEW_CONTAINER_ID, {
		mergeViewWithContainerWhenSingleView: true,
	}]),
	// Bust cached dual-pane sash sizes / view order from older layouts.
	storageId: `${DSH_CHAT_VIEW_CONTAINER_ID}.singlePane`,
	hideIfEmpty: true,
	order: 1,
}, ViewContainerLocation.AuxiliaryBar, { isDefault: true, doNotRegisterOpenCommand: true });

/**
 * Host locale short title: zh override, else `localize2`.
 *
 * The key MUST be a compile-time literal: the NLS plugin extracts localize2()
 * keys statically and fails the bundle with `key is not defined` when the first
 * argument is a runtime value (the `localize2(key, en)` form this used to take).
 * So callers pass the already-bound localize2 result instead of a key string.
 */
function dshPanelName(zh: string, localized: { original: string; value: string }) {
	const lang = getNLSLanguage() ?? '';
	if (lang.toLowerCase().startsWith('zh')) {
		return { original: localized.original, value: zh };
	}
	return localized;
}

const chatViewDescriptor: IViewDescriptor = {
	id: DSH_CHAT_VIEW_ID,
	containerIcon: chatViewContainer.icon,
	containerTitle: chatViewContainer.title.value,
	singleViewPaneContainerTitle: chatViewContainer.title.value,
	name: dshPanelName('会话', localize2('dsh.conversation.panel.label', 'Conversation')),
	canToggleVisibility: false,
	canMoveView: true,
	collapsed: false,
	order: 0,
	// No ViewsService openCommand — product Conversation opens only via
	// `dsh.toggleChat` → `revealDshProductChat` (ensureBooted + composer focus).
	ctorDescriptor: new SyncDescriptor(DshChatViewPane),
};
Registry.as<IViewsRegistry>(ViewExtensions.ViewsRegistry).registerViews([chatViewDescriptor], chatViewContainer);

Registry.as<IViewsRegistry>(ViewExtensions.ViewsRegistry).registerViews([{
	id: MANAGED_SETTINGS_UPDATE_VIEW_ID,
	name: chatViewDescriptor.name,
	containerIcon: chatViewIcon,
	singleViewPaneContainerTitle: chatViewContainer.title.value,
	canToggleVisibility: false,
	canMoveView: false,
	ctorDescriptor: new SyncDescriptor(ChatUpdateRequiredView),
	when: ManagedSettingsUpdateRequiredContext,
	// No product chord — managed-settings gate must not steal Conversation keys.
}], chatViewContainer);
