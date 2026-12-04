/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../../base/common/codicons.js';
import { URI } from '../../../../../base/common/uri.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { localize } from '../../../../../nls.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { registerIcon } from '../../../../../platform/theme/common/iconRegistry.js';
import { EditorInputCapabilities, IEditorSerializer, IUntypedEditorInput } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { DSH_SETTINGS_EDITOR_ID, DSH_SETTINGS_SCHEME } from './dshSettingsIds.js';

const dshSettingsEditorIcon = registerIcon(
	'dsh-settings-editor-label-icon',
	Codicon.settingsGear,
	localize('dshSettingsEditorLabelIcon', 'Icon of the DSH Settings editor label.')
);

/**
 * Singleton editor input for DSH Settings (Cursor / Grok Build Settings style tab).
 */
export class DshSettingsEditorInput extends EditorInput {

	static readonly ID = DSH_SETTINGS_EDITOR_ID;

	static readonly RESOURCE = URI.from({
		scheme: DSH_SETTINGS_SCHEME,
		path: 'settings',
	});

	private static _instance: DshSettingsEditorInput | undefined;

	static getOrCreate(): DshSettingsEditorInput {
		if (!DshSettingsEditorInput._instance || DshSettingsEditorInput._instance.isDisposed()) {
			DshSettingsEditorInput._instance = new DshSettingsEditorInput();
		}
		return DshSettingsEditorInput._instance;
	}

	override get typeId(): string {
		return DshSettingsEditorInput.ID;
	}

	override get editorId(): string | undefined {
		return DshSettingsEditorInput.ID;
	}

	override get capabilities(): EditorInputCapabilities {
		return EditorInputCapabilities.Readonly | EditorInputCapabilities.Singleton;
	}

	readonly resource = DshSettingsEditorInput.RESOURCE;

	override getName(): string {
		return localize('dshSettingsEditorName', "DSH Settings");
	}

	override getIcon(): ThemeIcon {
		return dshSettingsEditorIcon;
	}

	override matches(other: EditorInput | IUntypedEditorInput): boolean {
		if (super.matches(other)) {
			return true;
		}
		return other instanceof DshSettingsEditorInput;
	}
}

export class DshSettingsEditorInputSerializer implements IEditorSerializer {

	canSerialize(_editorInput: EditorInput): boolean {
		return true;
	}

	serialize(_editorInput: EditorInput): string {
		return '';
	}

	deserialize(_instantiationService: IInstantiationService): EditorInput {
		return DshSettingsEditorInput.getOrCreate();
	}
}
