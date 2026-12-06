/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IStringDictionary } from '../../../../../../../base/common/collections.js';
import { localize } from '../../../../../../../nls.js';
import { ActionListItemKind, IActionListItem } from '../../../../../../../platform/actionWidget/browser/actionList.js';
import { IActionWidgetDropdownAction } from '../../../../../../../platform/actionWidget/browser/actionWidgetDropdown.js';
import { ChatEntitlement, isProUser } from '../../../../../../services/chat/common/chatEntitlementService.js';
import { IModelControlEntry, ILanguageModelChatMetadataAndIdentifier, IModelsControlManifest } from '../../../../common/languageModels.js';

export function getControlModelsForEntitlement(manifest: IModelsControlManifest, entitlement: ChatEntitlement): IStringDictionary<IModelControlEntry> {
	return isProUser(entitlement) && entitlement !== ChatEntitlement.EDU ? manifest.paid : manifest.free;
}

export function getModelPickerControlModels(
	manifest: IModelsControlManifest,
	entitlement: ChatEntitlement,
	models: readonly ILanguageModelChatMetadataAndIdentifier[],
): IStringDictionary<IModelControlEntry> {
	if (entitlement !== ChatEntitlement.Unknown) {
		return getControlModelsForEntitlement(manifest, entitlement);
	}

	const availableModelIds = new Set(models
		.filter(model => !model.metadata.isBYOK && !model.metadata.byokModelIdentifier && !!model.metadata.targetChatSessionType)
		.map(model => model.metadata.id));
	const controlModels: IStringDictionary<IModelControlEntry> = {};
	for (const tier of [manifest.free, manifest.paid]) {
		for (const [id, entry] of Object.entries(tier)) {
			if (entry.featured && availableModelIds.has(id)) {
				controlModels[id] = { ...entry, exists: true };
			} else if (entry.demoted && !controlModels[id]) {
				// A demotion holds whoever is signed in, so it is not filtered away with
				// the curated list the way a recommendation is.
				controlModels[id] = { ...entry, exists: false };
			}
		}
	}
	return controlModels;
}

export function getModelPickerAccessibilityProvider(isSearch = false, multiple = false) {
	return {
		getAriaLabel(element: IActionListItem<IActionWidgetDropdownAction>) {
			if (element.kind !== ActionListItemKind.Action) {
				return [element.label, element.detail, ...(element.additionalBadges?.map(badge => badge.label) ?? [])].filter(Boolean).join(', ') || null;
			}
			const description = element.ariaDescription ?? (typeof element.description === 'string' ? element.description : element.description?.value);
			const currentModel = isSearch && element.item?.checked ? (multiple ? localize('chat.modelPicker.selectedModel', "Selected") : localize('chat.modelPicker.currentModel', "Current model")) : undefined;
			return [element.label, element.badge, ...(element.additionalBadges?.map(badge => badge.label) ?? []), description, currentModel].filter((part): part is string => !!part).join(', ');
		},
		isChecked(element: IActionListItem<IActionWidgetDropdownAction>) {
			if (isSearch || element.isSectionToggle) {
				return undefined;
			}
			return element.kind === ActionListItemKind.Action ? !!element.item?.checked : undefined;
		},
		getRole: (element: IActionListItem<IActionWidgetDropdownAction>) => {
			if (isSearch) {
				return element.kind === ActionListItemKind.Action ? 'option' : 'separator';
			}
			if (element.isSectionToggle) {
				return 'menuitem';
			}
			switch (element.kind) {
				case ActionListItemKind.Action:
					return multiple ? 'menuitemcheckbox' : 'menuitemradio';
				case ActionListItemKind.Separator:
				default:
					return 'separator';
			}
		},
		getWidgetRole: () => isSearch ? 'listbox' : 'menu',
	} as const;
}
