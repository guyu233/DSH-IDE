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
import { DSH_RIGHTBAR_GUIDE_KIND, DSH_SIDEBAR_EDITOR_ID, DSH_SIDEBAR_SCHEME } from './dshSidebarIds.js';

const dshSidebarEditorIcon = registerIcon(
	'dsh-sidebar-editor-label-icon',
	Codicon.layoutSidebarRight,
	localize('dshRightbarEditorLabelIcon', 'Icon of the DSH Rightbar editor label.')
);

interface ISerializedDshSidebarEditorInput {
	readonly kind: string;
	readonly title?: string;
}

function resourceForKind(kind: string): URI {
	return URI.from({
		scheme: DSH_SIDEBAR_SCHEME,
		path: `rightbar/${kind}`,
	});
}

function defaultTitleForKind(kind: string): string {
	switch (kind) {
		case DSH_RIGHTBAR_GUIDE_KIND:
			return localize('dshRightbarStart', "Start");
		case 'timeline':
			return localize('dshRightbarTimeline', "Timeline");
		case 'session-inspector-log':
			return localize('dshRightbarSessionLog', "Session log");
		case 'files':
			return localize('dshRightbarFiles', "Files");
		case 'browser':
			return localize('dshRightbarBrowser', "Browser");
		default:
			return kind;
	}
}

function iconForKind(kind: string): ThemeIcon {
	switch (kind) {
		case DSH_RIGHTBAR_GUIDE_KIND:
			return Codicon.compass;
		case 'timeline':
			return Codicon.history;
		case 'session-inspector-log':
			return Codicon.output;
		case 'files':
			return Codicon.folder;
		case 'browser':
			return Codicon.globe;
		default:
			return dshSidebarEditorIcon;
	}
}

/**
 * Per-tool editor input for the official DSH rightbar canvas.
 * Each kind (`guide`, `timeline`, …) is one IDE tab; all share {@link DshSidebarEditor}.
 */
export class DshSidebarEditorInput extends EditorInput {

	static readonly ID = DSH_SIDEBAR_EDITOR_ID;

	private static readonly _byKind = new Map<string, DshSidebarEditorInput>();

	/** Open or reuse the Start (`guide`) tab. */
	static getOrCreate(): DshSidebarEditorInput {
		return DshSidebarEditorInput.forKind(DSH_RIGHTBAR_GUIDE_KIND);
	}

	/** Open or reuse the IDE tab for a tool kind. */
	static forKind(kind: string, title?: string): DshSidebarEditorInput {
		const existing = DshSidebarEditorInput._byKind.get(kind);
		if (existing && !existing.isDisposed()) {
			if (title !== undefined && title.length > 0 && existing._title !== title) {
				existing._title = title;
				existing._onDidChangeLabel.fire();
			}
			return existing;
		}
		const input = new DshSidebarEditorInput(kind, title);
		DshSidebarEditorInput._byKind.set(kind, input);
		return input;
	}

	static fromResource(resource: URI): DshSidebarEditorInput | undefined {
		if (resource.scheme !== DSH_SIDEBAR_SCHEME) {
			return undefined;
		}
		const parts = resource.path.replace(/^\//, '').split('/');
		if (parts[0] !== 'rightbar' || !parts[1]) {
			return undefined;
		}
		return DshSidebarEditorInput.forKind(parts[1]);
	}

	private _title: string | undefined;

	constructor(
		readonly kind: string = DSH_RIGHTBAR_GUIDE_KIND,
		title?: string,
	) {
		super();
		this._title = title;
		this._register({
			dispose: () => {
				const current = DshSidebarEditorInput._byKind.get(this.kind);
				if (current === this) {
					DshSidebarEditorInput._byKind.delete(this.kind);
				}
			}
		});
	}

	override get typeId(): string {
		return DshSidebarEditorInput.ID;
	}

	override get editorId(): string | undefined {
		return DshSidebarEditorInput.ID;
	}

	override get capabilities(): EditorInputCapabilities {
		// No Singleton — one open input per kind is allowed concurrently.
		return EditorInputCapabilities.Readonly;
	}

	/**
	 * Computed on demand: a class-field initializer would run before the
	 * `kind` parameter property is assigned, producing `rightbar/undefined`
	 * and breaking editor resolution for every rightbar input.
	 */
	override get resource(): URI {
		return resourceForKind(this.kind);
	}

	override getName(): string {
		return (this._title && this._title.length > 0) ? this._title : defaultTitleForKind(this.kind);
	}

	override getIcon(): ThemeIcon {
		return iconForKind(this.kind);
	}

	override matches(other: EditorInput | IUntypedEditorInput): boolean {
		if (super.matches(other)) {
			return true;
		}
		return other instanceof DshSidebarEditorInput && other.kind === this.kind;
	}
}

export class DshSidebarEditorInputSerializer implements IEditorSerializer {

	canSerialize(editorInput: EditorInput): boolean {
		return editorInput instanceof DshSidebarEditorInput;
	}

	serialize(editorInput: EditorInput): string {
		if (!(editorInput instanceof DshSidebarEditorInput)) {
			return '';
		}
		const payload: ISerializedDshSidebarEditorInput = {
			kind: editorInput.kind,
			title: editorInput.getName(),
		};
		return JSON.stringify(payload);
	}

	deserialize(_instantiationService: IInstantiationService, serializedEditor: string): EditorInput {
		try {
			const payload = JSON.parse(serializedEditor) as ISerializedDshSidebarEditorInput;
			if (payload?.kind) {
				return DshSidebarEditorInput.forKind(payload.kind, payload.title);
			}
		} catch {
			// fall through
		}
		return DshSidebarEditorInput.getOrCreate();
	}
}
