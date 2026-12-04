/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { addDisposableListener, getWindow } from '../../../../../base/browser/dom.js';
import { StandardMouseEvent } from '../../../../../base/browser/mouseEvent.js';
import { IAction, Separator, toAction } from '../../../../../base/common/actions.js';
import { IDisposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { createConfigureKeybindingAction } from '../../../../../platform/actions/common/menuService.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { IContextMenuService } from '../../../../../platform/contextview/browser/contextView.js';
import { IKeybindingService } from '../../../../../platform/keybinding/common/keybinding.js';
import { CONFIGURE_DICTATION_INSTRUCTIONS_ACTION_ID } from '../actions/configureVoiceInstructionsAction.js';
import { DictationSettingId } from './chatSpeechToTextService.js';
import { SHOW_DICTATION_ONBOARDING_COMMAND } from './dictationOnboarding.js';

/** Command that opens the microphone picker used by dictation. */
export const SELECT_MICROPHONE_COMMAND = 'workbench.action.chat.selectSpeechToTextMicrophone';
/** Command that cancels the active/preparing dictation session. */
const CANCEL_DICTATION_COMMAND = 'workbench.action.chat.cancelSpeechToText';
/** Command that opens the Settings editor. */
const OPEN_SETTINGS_COMMAND = 'workbench.action.openSettings';
/** Narrows the Settings editor to dictation settings. */
const DICTATION_SETTINGS_QUERY = 'dictation';
/** Setting that enables dictation; toggled off by "Disable". */
const DICTATION_ENABLED_SETTING = 'dictation.enabled';

function createSelectMicrophoneAction(commandService: ICommandService): IAction {
	return toAction({
		id: SELECT_MICROPHONE_COMMAND,
		label: localize('mic.selectMicrophone', "Select Microphone"),
		run: () => commandService.executeCommand(SELECT_MICROPHONE_COMMAND),
	});
}

function createDisableDictationAction(commandService: ICommandService, configurationService: IConfigurationService): IAction {
	return toAction({
		id: 'chat.dictation.disable',
		label: localize('dictation.disable', "Disable"),
		run: async () => {
			await commandService.executeCommand(CANCEL_DICTATION_COMMAND);
			await configurationService.updateValue(DICTATION_ENABLED_SETTING, false);
		},
	});
}

function createShowDictationOnboardingAction(commandService: ICommandService): IAction {
	return toAction({
		id: SHOW_DICTATION_ONBOARDING_COMMAND,
		label: localize('dictation.showIntroduction', "Show Introduction"),
		run: () => commandService.executeCommand(SHOW_DICTATION_ONBOARDING_COMMAND),
	});
}

function createToggleButtonAction(configurationService: IConfigurationService): IAction {
	const shown = configurationService.getValue<boolean>(DictationSettingId.ShowButton) !== false;
	return toAction({
		id: 'chat.dictation.toggleButton',
		label: localize('dictation.microphoneButton', "Microphone Button"),
		checked: shown,
		run: () => configurationService.updateValue(DictationSettingId.ShowButton, !shown),
	});
}

function createDictationSettingsAction(commandService: ICommandService): IAction {
	return toAction({
		id: 'chat.dictation.openSettings',
		label: localize('dictation.openSettings', "Open Settings"),
		run: () => commandService.executeCommand(OPEN_SETTINGS_COMMAND, { query: DICTATION_SETTINGS_QUERY }),
	});
}

function createConfigureInstructionsAction(commandService: ICommandService): IAction {
	return toAction({
		id: CONFIGURE_DICTATION_INSTRUCTIONS_ACTION_ID,
		label: localize('dictation.configureInstructions', "Configure Instructions"),
		run: () => commandService.executeCommand(CONFIGURE_DICTATION_INSTRUCTIONS_ACTION_ID),
	});
}

/**
 * Actions for the dictation mic button context menu.
 */
export function getDictationContextMenuActions(commandService: ICommandService, configurationService: IConfigurationService, keybindingService: IKeybindingService, keybindingCommandId: string): IAction[] {
	return Separator.join(
		[
			createConfigureKeybindingAction(commandService, keybindingService, keybindingCommandId),
			createToggleButtonAction(configurationService),
			createDisableDictationAction(commandService, configurationService),
		],
		[
			createDictationSettingsAction(commandService),
			createConfigureInstructionsAction(commandService),
			createShowDictationOnboardingAction(commandService),
			createSelectMicrophoneAction(commandService),
		],
	);
}

/**
 * Wire a right-click context menu onto a mic button.
 */
export function addMicButtonContextMenuListener(container: HTMLElement, getActions: () => IAction[], contextMenuService: IContextMenuService): IDisposable {
	return addDisposableListener(container, 'contextmenu', e => {
		e.preventDefault();
		e.stopPropagation();
		const event = new StandardMouseEvent(getWindow(container), e);
		contextMenuService.showContextMenu({
			getAnchor: () => event,
			getActions,
		});
	});
}
