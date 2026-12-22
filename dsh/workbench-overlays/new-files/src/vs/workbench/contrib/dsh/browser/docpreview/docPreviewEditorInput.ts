/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Codicon } from '../../../../../base/common/codicons.js';
import { URI } from '../../../../../base/common/uri.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { basename } from '../../../../../base/common/path.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { EditorInputCapabilities, IEditorSerializer, IUntypedEditorInput } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { DSH_DOC_PREVIEW_EDITOR_ID, DSH_DOC_PREVIEW_INPUT_ID, type DshDocPreviewKind } from './docPreviewIds.js';

interface ISerializedDshDocPreviewInput {
	readonly resource: string;
	readonly kind: DshDocPreviewKind;
}

/** One document preview tab: a file resource plus the renderer kind chosen by its resolver. */
export class DshDocPreviewEditorInput extends EditorInput {

	static readonly ID = DSH_DOC_PREVIEW_INPUT_ID;

	constructor(readonly resource: URI, readonly kind: DshDocPreviewKind) {
		super();
	}

	override get typeId(): string {
		return DshDocPreviewEditorInput.ID;
	}

	override get editorId(): string | undefined {
		return DSH_DOC_PREVIEW_EDITOR_ID;
	}

	override get capabilities(): EditorInputCapabilities {
		return EditorInputCapabilities.Readonly;
	}

	override getName(): string {
		return basename(this.resource.path);
	}

	override getIcon(): ThemeIcon {
		switch (this.kind) {
			case 'pdf': return Codicon.filePdf;
			case 'office': return Codicon.fileText;
			case 'excel': return Codicon.table;
			case 'html': return Codicon.code;
		}
	}

	override matches(other: EditorInput | IUntypedEditorInput): boolean {
		if (super.matches(other)) {
			return true;
		}
		return other instanceof DshDocPreviewEditorInput && other.kind === this.kind && other.resource.toString() === this.resource.toString();
	}
}

export class DshDocPreviewEditorInputSerializer implements IEditorSerializer {

	canSerialize(editorInput: EditorInput): boolean {
		return editorInput instanceof DshDocPreviewEditorInput;
	}

	serialize(editorInput: EditorInput): string {
		if (!(editorInput instanceof DshDocPreviewEditorInput)) {
			return '';
		}
		const payload: ISerializedDshDocPreviewInput = { resource: editorInput.resource.toString(), kind: editorInput.kind };
		return JSON.stringify(payload);
	}

	deserialize(_instantiationService: IInstantiationService, serializedEditor: string): EditorInput | undefined {
		try {
			const payload = JSON.parse(serializedEditor) as ISerializedDshDocPreviewInput;
			if (typeof payload?.resource === 'string' && (payload.kind === 'pdf' || payload.kind === 'office' || payload.kind === 'excel' || payload.kind === 'html')) {
				return new DshDocPreviewEditorInput(URI.parse(payload.resource), payload.kind);
			}
		} catch {
			// Corrupt serialized state restores nothing; the workbench shows no editor for it.
		}
		return undefined;
	}
}
