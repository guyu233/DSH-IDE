/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Orientation } from '../../../../../base/browser/ui/sash/sash.js';
import { URI } from '../../../../../base/common/uri.js';
import { FileAccess } from '../../../../../base/common/network.js';
import { KeyCode, KeyMod } from '../../../../../base/common/keyCodes.js';
import { localize, localize2, getNLSLanguage } from '../../../../../nls.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { ViewPaneContainer } from '../../../../browser/parts/views/viewPaneContainer.js';
import { IViewContainersRegistry, IViewDescriptor, IViewsRegistry, ViewContainer, ViewContainerLocation, Extensions as ViewExtensions } from '../../../../common/views.js';
import { ChatViewId, ChatViewContainerId } from '../../../chat/browser/chat.js';
import { ChatUpdateRequiredView } from '../../../chat/browser/viewsWelcome/chatUpdateRequiredView.js';
import { MANAGED_SETTINGS_UPDATE_VIEW_ID, ManagedSettingsUpdateRequiredContext } from '../../../../services/policies/common/managedSettingsUpdate.js';
import { DshChatViewPane } from './dshChatViewPane.js';
import { DshSidebarViewPane } from './dshSidebarViewPane.js';
import { DshSidebarViewId } from './dshViews.js';

/**
 * L6 product view registration for DSH.
 *
 * Lives in contrib/dsh (not stock chatParticipant): Host conversation + sidebar
 * panes inside the Auxiliary Bar ViewContainer. Reuses ChatViewId /
 * ChatViewContainerId so existing layout/keybinding call sites keep working.
 */

const chatViewIcon: URI = FileAccess.asBrowserUri('vs/workbench/contrib/dsh/browser/media/dsh-whale.svg');

const chatViewContainer: ViewContainer = Registry.as<IViewContainersRegistry>(ViewExtensions.ViewContainersRegistry).registerViewContainer({
	id: ChatViewContainerId,
	title: localize2('dsh.viewContainer.label', "DSH"),
	icon: chatViewIcon,
	ctorDescriptor: new SyncDescriptor(ViewPaneContainer, [ChatViewContainerId, {
		mergeViewWithContainerWhenSingleView: false,
		forceOrientation: Orientation.HORIZONTAL,
		hidePaneHeaders: true,
	}]),
	// Suffix busts sash sizes / view order cached from older layouts.
	storageId: `${ChatViewContainerId}.horizontal.sidebarRight`,
	hideIfEmpty: true,
	order: 1,
}, ViewContainerLocation.AuxiliaryBar, { isDefault: true, doNotRegisterOpenCommand: true });

/** Host `@deepseek-ai/dsh-client-ui-conversation` locale short title. */
function dshConversationPanelName() {
	const lang = getNLSLanguage() ?? '';
	if (lang.toLowerCase().startsWith('zh')) {
		return { original: 'Conversation', value: '会话界面' };
	}
	return localize2('dsh.conversation.panel.label', "Conversation");
}

/** Host `@deepseek-ai/dsh-client-ui-sidebar` locale short title. */
function dshSidebarPanelName() {
	const lang = getNLSLanguage() ?? '';
	if (lang.toLowerCase().startsWith('zh')) {
		return { original: 'Sidebar', value: '会话侧栏' };
	}
	return localize2('dsh.sidebar.panel.label', "Sidebar");
}

const chatViewDescriptor: IViewDescriptor = {
	id: ChatViewId,
	containerIcon: chatViewContainer.icon,
	containerTitle: chatViewContainer.title.value,
	singleViewPaneContainerTitle: chatViewContainer.title.value,
	name: dshConversationPanelName(),
	canToggleVisibility: true,
	canMoveView: true,
	collapsed: false,
	order: 0,
	weight: 70,
	openCommandActionDescriptor: {
		id: ChatViewContainerId,
		title: chatViewContainer.title,
		mnemonicTitle: localize({ key: 'miToggleDsh', comment: ['&& denotes a mnemonic'] }, "&&DSH"),
		keybindings: {
			primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyI,
			mac: {
				primary: KeyMod.CtrlCmd | KeyMod.WinCtrl | KeyCode.KeyI
			}
		},
		order: 1
	},
	ctorDescriptor: new SyncDescriptor(DshChatViewPane),
};
Registry.as<IViewsRegistry>(ViewExtensions.ViewsRegistry).registerViews([chatViewDescriptor], chatViewContainer);

const dshSidebarViewDescriptor: IViewDescriptor = {
	id: DshSidebarViewId,
	containerIcon: chatViewContainer.icon,
	containerTitle: chatViewContainer.title.value,
	singleViewPaneContainerTitle: chatViewContainer.title.value,
	name: dshSidebarPanelName(),
	canToggleVisibility: true,
	canMoveView: true,
	collapsed: false,
	order: 1,
	weight: 30,
	ctorDescriptor: new SyncDescriptor(DshSidebarViewPane),
};
Registry.as<IViewsRegistry>(ViewExtensions.ViewsRegistry).registerViews([dshSidebarViewDescriptor], chatViewContainer);

Registry.as<IViewsRegistry>(ViewExtensions.ViewsRegistry).registerViews([{
	id: MANAGED_SETTINGS_UPDATE_VIEW_ID,
	name: chatViewDescriptor.name,
	containerIcon: chatViewIcon,
	singleViewPaneContainerTitle: chatViewContainer.title.value,
	canToggleVisibility: false,
	canMoveView: false,
	ctorDescriptor: new SyncDescriptor(ChatUpdateRequiredView),
	when: ManagedSettingsUpdateRequiredContext,
	openCommandActionDescriptor: {
		id: 'workbench.action.chat.showUpdateRequired',
		title: localize2('chat.updateRequiredView', "Chat Update Requirement"),
		keybindings: {
			primary: KeyMod.CtrlCmd | KeyMod.Alt | KeyCode.KeyI,
			mac: { primary: KeyMod.CtrlCmd | KeyMod.WinCtrl | KeyCode.KeyI },
		},
	},
}], chatViewContainer);
