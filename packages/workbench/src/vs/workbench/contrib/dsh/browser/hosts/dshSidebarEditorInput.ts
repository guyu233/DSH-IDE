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

/**
 * Rightbar kinds removed in the IDE shell by TF-3/TF-4: their DSH rightbar views no longer exist here
 * (files -> Explorer, terminal -> IDE terminal, browser -> native browser editor, text -> text editor).
 * Restored tabs of these kinds fall back to the Start (guide) tab instead of opening an empty host.
 */
export const REMOVED_IDE_RIGHTBAR_KINDS: ReadonlySet<string> = new Set(['files', 'terminal', 'browser', 'text', 'guide-entry']);

interface ISerializedDshSidebarEditorInput {
	readonly kind: string;
	readonly title?: string;
}

/** Generate the persisted per-kind resource without leaking raw kind text into the scheme. */
export function rightbarResourceForKind(kind: string): URI {
	return URI.from({
		scheme: DSH_SIDEBAR_SCHEME,
		path: `rightbar/${encodeURIComponent(kind)}`,
	});
}

/** Parse a restored `dsh-sidebar://rightbar/<kind>` URI; malformed input yields undefined. */
export function kindFromRightbarResource(resource: URI | undefined): string | undefined {
	if (resource?.scheme !== DSH_SIDEBAR_SCHEME) {
		return undefined;
	}
	const parts = resource.path.replace(/^\//, '').split('/');
	if (parts[0] !== 'rightbar' || !parts[1]) {
		return undefined;
	}
	try {
		return decodeURIComponent(parts[1]);
	} catch {
		return undefined;
	}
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

/**
 * The rightbar registry has no icon field: map kinds in the IDE and fall back
 * to `layout-sidebar-right` for unknown kinds.
 */
export function rightbarKindIcon(kind: string): ThemeIcon {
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

/** Decide whether a user gesture should open a new tab or simply reveal an existing one. */
export enum DshRightbarTabDecision {
	Open = 1,
	Reveal = 2,
	Ignore = 0,
}

export function decideRightbarTab(kind: string, openKinds: readonly string[], activeKind: string | undefined): DshRightbarTabDecision {
	if (!kind) {
		return DshRightbarTabDecision.Ignore;
	}
	if (activeKind === kind) {
		return DshRightbarTabDecision.Ignore;
	}
	return openKinds.includes(kind) ? DshRightbarTabDecision.Reveal : DshRightbarTabDecision.Open;
}

/** Pure mirror reducer: DSH `kinds` is the only source of truth; never emits open/close. */
export function syncRightbarTabs(current: readonly string[], next: readonly string[]): { readonly open: readonly string[]; readonly close: readonly string[]; readonly kinds: readonly string[] } {
	const nextKinds = [...new Set(next.filter(kind => !!kind))];
	const currentSet = new Set(current);
	const nextSet = new Set(nextKinds);
	return {
		open: nextKinds.filter(kind => !currentSet.has(kind)),
		close: [...current].filter(kind => !nextSet.has(kind)),
		kinds: nextKinds,
	};
}

/** Per-tool editor input for the official DSH rightbar canvas. */
export class DshSidebarEditorInput extends EditorInput {

	static readonly ID = DSH_SIDEBAR_EDITOR_ID;

	private static readonly _byKind = new Map<string, DshSidebarEditorInput>();

	static getOrCreate(): DshSidebarEditorInput {
		return DshSidebarEditorInput.forKind(DSH_RIGHTBAR_GUIDE_KIND);
	}

	static forKind(kind: string, title?: string): DshSidebarEditorInput {
		// TF-27: a removed kind owns no body in either shell (files/terminal/browser/text; the IDE
		// start page's guide-entry provider kind), so no caller can mint an editor for one.
		const owned = REMOVED_IDE_RIGHTBAR_KINDS.has(kind) ? DSH_RIGHTBAR_GUIDE_KIND : kind;
		const existing = DshSidebarEditorInput._byKind.get(owned);
		if (existing && !existing.isDisposed()) {
			if (title !== undefined && title.length > 0 && existing._title !== title) {
				existing._title = title;
				existing._onDidChangeLabel.fire();
			}
			return existing;
		}
		const input = new DshSidebarEditorInput(owned, title);
		DshSidebarEditorInput._byKind.set(owned, input);
		return input;
	}

	static fromResource(resource: URI): DshSidebarEditorInput | undefined {
		const kind = kindFromRightbarResource(resource);
		if (kind === undefined || REMOVED_IDE_RIGHTBAR_KINDS.has(kind)) {
			return undefined;
		}
		return DshSidebarEditorInput.forKind(kind);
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
		// One input per kind; multiple kinds may be open side by side.
		return EditorInputCapabilities.Readonly;
	}

	/** Computed lazily: `kind` is a parameter property assigned after field initializers. */
	override get resource(): URI {
		return rightbarResourceForKind(this.kind);
	}

	override getName(): string {
		return (this._title && this._title.length > 0) ? this._title : defaultTitleForKind(this.kind);
	}

	override getIcon(): ThemeIcon {
		return rightbarKindIcon(this.kind);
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
				// TF-4: a persisted tab of a removed rightbar kind restores as the Start tab, never as an empty host.
				if (REMOVED_IDE_RIGHTBAR_KINDS.has(payload.kind)) {
					return DshSidebarEditorInput.getOrCreate();
				}
				return DshSidebarEditorInput.forKind(payload.kind, payload.title);
			}
		} catch {
			// Legacy/corrupt state falls back to the guide tab.
		}
		return DshSidebarEditorInput.getOrCreate();
	}
}
