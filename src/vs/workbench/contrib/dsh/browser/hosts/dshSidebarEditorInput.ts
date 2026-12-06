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
import { DSH_SIDEBAR_EDITOR_ID, DSH_SIDEBAR_SCHEME } from './dshSidebarIds.js';

const dshSidebarEditorIcon = registerIcon(
	'dsh-sidebar-editor-label-icon',
	Codicon.layoutSidebarRight,
	localize('dshRightbarEditorLabelIcon', 'Icon of the DSH Rightbar editor label.')
);

/**
 * Singleton editor input for the official DSH rightbar (Settings-style tab).
 * Left session sidebar remains an AuxBar ViewPane.
 */
export class DshSidebarEditorInput extends EditorInput {

	static readonly ID = DSH_SIDEBAR_EDITOR_ID;

	static readonly RESOURCE = URI.from({
		scheme: DSH_SIDEBAR_SCHEME,
		path: 'rightbar',
	});

	private static _instance: DshSidebarEditorInput | undefined;

	static getOrCreate(): DshSidebarEditorInput {
		if (!DshSidebarEditorInput._instance || DshSidebarEditorInput._instance.isDisposed()) {
			DshSidebarEditorInput._instance = new DshSidebarEditorInput();
		}
		return DshSidebarEditorInput._instance;
	}

	override get typeId(): string {
		return DshSidebarEditorInput.ID;
	}

	override get editorId(): string | undefined {
		return DshSidebarEditorInput.ID;
	}

	override get capabilities(): EditorInputCapabilities {
		return EditorInputCapabilities.Readonly | EditorInputCapabilities.Singleton;
	}

	readonly resource = DshSidebarEditorInput.RESOURCE;

	override getName(): string {
		return localize('dshRightbarEditorName', "DSH Rightbar");
	}

	override getIcon(): ThemeIcon {
		return dshSidebarEditorIcon;
	}

	override matches(other: EditorInput | IUntypedEditorInput): boolean {
		if (super.matches(other)) {
			return true;
		}
		return other instanceof DshSidebarEditorInput;
	}
}

export class DshSidebarEditorInputSerializer implements IEditorSerializer {

	canSerialize(_editorInput: EditorInput): boolean {
		return true;
	}

	serialize(_editorInput: EditorInput): string {
		return '';
	}

	deserialize(_instantiationService: IInstantiationService): EditorInput {
		return DshSidebarEditorInput.getOrCreate();
	}
}
