/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { generateUuid } from '../../../../../base/common/uuid.js';
import { Codicon } from '../../../../../base/common/codicons.js';
import { URI } from '../../../../../base/common/uri.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { localize } from '../../../../../nls.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { EditorInputCapabilities, IEditorSerializer, IUntypedEditorInput } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { DSH_BROWSER_EDITOR_ID, DSH_BROWSER_SCHEME } from './dshBrowserIds.js';

interface ISerializedDshBrowserEditorInput {
	readonly url: string;
	readonly title?: string;
}

/** One persisted Workbench browser tab; `resource` is its stable tab identity. */
export class DshBrowserEditorInput extends EditorInput {

	static readonly ID = DSH_BROWSER_EDITOR_ID;

	private _title: string | undefined;
	private _url: string;

	constructor(url: string, title?: string, readonly readonlyResource: URI = URI.from({ scheme: DSH_BROWSER_SCHEME, path: `/${generateUuid()}` })) {
		super();
		this._url = url;
		this._title = title;
	}

	override get typeId(): string {
		return DshBrowserEditorInput.ID;
	}

	override get editorId(): string | undefined {
		return DshBrowserEditorInput.ID;
	}

	override get capabilities(): EditorInputCapabilities {
		return EditorInputCapabilities.Readonly;
	}

	override get resource(): URI {
		return this.readonlyResource;
	}

	get url(): string {
		return this._url;
	}

	setUrl(url: string): void {
		if (this._url === url) {
			return;
		}
		this._url = url;
		if (!this._title) {
			this._onDidChangeLabel.fire();
		}
	}

	setTitle(title: string | undefined): void {
		if (this._title === title) {
			return;
		}
		this._title = title;
		this._onDidChangeLabel.fire();
	}

	override getName(): string {
		if (this._title && this._title.length > 0) {
			return this._title;
		}
		if (this._url.length > 0) {
			try {
				return new URL(this._url).hostname || this._url;
			} catch {
				return this._url;
			}
		}
		return localize('dshBrowser.title', 'Browser');
	}

	override getIcon(): ThemeIcon {
		return Codicon.globe;
	}

	override matches(other: EditorInput | IUntypedEditorInput): boolean {
		// Each browser tab has its own resource identity; same URL is revealed by the open command
		// (browserUrlKey), never by collapsing two distinct tabs into one.
		return super.matches(other);
	}
}

/** Restores browser tabs across restarts with the same resource identity. */
export class DshBrowserEditorInputSerializer implements IEditorSerializer {

	canSerialize(editorInput: EditorInput): boolean {
		return editorInput instanceof DshBrowserEditorInput;
	}

	serialize(editorInput: EditorInput): string {
		if (!(editorInput instanceof DshBrowserEditorInput)) {
			return '';
		}
		const payload: ISerializedDshBrowserEditorInput = { url: editorInput.url, title: editorInput.getName() };
		return JSON.stringify(payload);
	}

	deserialize(_instantiationService: IInstantiationService, serializedEditor: string): EditorInput {
		try {
			const payload = JSON.parse(serializedEditor) as ISerializedDshBrowserEditorInput;
			if (typeof payload.url === 'string') {
				return new DshBrowserEditorInput(payload.url, typeof payload.title === 'string' ? payload.title : undefined);
			}
		} catch {
			// Corrupt state restores as an empty browser tab.
		}
		return new DshBrowserEditorInput('');
	}
}
