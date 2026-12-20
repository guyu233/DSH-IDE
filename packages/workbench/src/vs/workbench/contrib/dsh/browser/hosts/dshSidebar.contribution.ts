/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Official DSH rightbar product surface: per-tool IDE editor tabs
 * (`DshSidebarEditor`). Body dock is not the host.
 */
import '../media/dshSidebarEditor.css';

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../base/common/uri.js';
import { localize, localize2 } from '../../../../../nls.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { registerAction2, Action2 } from '../../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { getActiveWindow, addDisposableListener } from '../../../../../base/browser/dom.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { EditorExtensions, IEditorFactoryRegistry, IEditorIdentifier } from '../../../../common/editor.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IEditorResolverService, RegisteredEditorPriority } from '../../../../services/editor/common/editorResolverService.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DshSidebarEditor } from './dshSidebarEditor.js';
import { DshSidebarEditorInput, DshSidebarEditorInputSerializer } from './dshSidebarEditorInput.js';
import {
	DSH_CLOSE_RIGHTBAR_EVENT,
	DSH_OPEN_SIDEBAR_COMMAND_ID,
	DSH_REVEAL_RIGHTBAR_EVENT,
	DSH_RIGHTBAR_CLOSE_EVENT,
	DSH_RIGHTBAR_DISPOSE_EVENT,
	DSH_RIGHTBAR_GUIDE_KIND,
	DSH_RIGHTBAR_OPEN_EVENT,
	DSH_SIDEBAR_EDITOR_ID,
	DSH_SIDEBAR_SCHEME,
} from './dshSidebarIds.js';

export {
	DSH_CLOSE_RIGHTBAR_EVENT,
	DSH_REVEAL_RIGHTBAR_EVENT,
	DSH_RIGHTBAR_CLOSE_EVENT,
	DSH_RIGHTBAR_DISPOSE_EVENT,
	DSH_RIGHTBAR_FOCUS_EVENT,
	DSH_RIGHTBAR_OPEN_EVENT,
} from './dshSidebarIds.js';

const dshRightbarPaneRegistration = Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(
		DshSidebarEditor,
		DshSidebarEditor.ID,
		localize('dshRightbarEditor', "DSH Rightbar")
	),
	[new SyncDescriptor(DshSidebarEditorInput)]
);

const dshRightbarSerializerRegistration = Registry.as<IEditorFactoryRegistry>(EditorExtensions.EditorFactory).registerEditorSerializer(
	DshSidebarEditorInput.ID,
	DshSidebarEditorInputSerializer
);

const dshRightbarActionRegistration = registerAction2(class OpenDshRightbarAction extends Action2 {
	constructor() {
		super({
			id: DSH_OPEN_SIDEBAR_COMMAND_ID,
			title: localize2('dsh.openRightbar', 'DSH: Open Rightbar'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await openDshRightbarEditor(accessor);
	}
});

/** Wave 3: surface-owned registrations, disposed when `rightbar` is unloaded. */
export function disposeDshRightbarSurface(): void {
	dshRightbarActionRegistration.dispose();
	dshRightbarSerializerRegistration.dispose();
	dshRightbarPaneRegistration.dispose();
}

/** Sole product entry for official rightbar UI (F1 + reveal → Start). */
export async function openDshRightbarEditor(accessor: ServicesAccessor, kind: string = DSH_RIGHTBAR_GUIDE_KIND, title?: string): Promise<void> {
	const editorService = accessor.get(IEditorService);
	const dshSurfaceService = accessor.get(IDshSurfaceService);
	await dshSurfaceService.ensureBooted();
	await editorService.openEditor(DshSidebarEditorInput.forKind(kind, title), { pinned: true });
}

async function openRightbarKind(editorService: IEditorService, dshSurfaceService: IDshSurfaceService, kind: string, title?: string): Promise<void> {
	await dshSurfaceService.ensureBooted();
	await editorService.openEditor(DshSidebarEditorInput.forKind(kind, title), { pinned: true });
}

function resourceForKind(kind: string): URI {
	return URI.from({ scheme: DSH_SIDEBAR_SCHEME, path: `rightbar/${kind}` });
}

/** Resolve open rightbar editors by resource (includes groupId for closeEditors). */
function editorsForKind(editorService: IEditorService, kind: string): IEditorIdentifier[] {
	// `findEditors` hands back a readonly snapshot; closeEditors takes a mutable list.
	return [...editorService.findEditors(resourceForKind(kind))];
}

function kindFromEditor(editor: { readonly resource?: URI | undefined; readonly kind?: string }): string | undefined {
	if (typeof editor.kind === 'string' && editor.kind.length > 0) {
		return editor.kind;
	}
	const resource = editor.resource;
	if (!resource || resource.scheme !== DSH_SIDEBAR_SCHEME) {
		return undefined;
	}
	const parts = resource.path.replace(/^\//, '').split('/');
	return parts[0] === 'rightbar' && parts[1] ? parts[1] : undefined;
}

/**
 * Client → IDE open/close mirror, plus legacy reveal/close-all.
 * IDE tab close → dispose event so dockkit stays consistent.
 */
class DshRightbarBridgeContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshRightbarBridge';

	private opening = false;
	/** Kinds closed because the client asked — do not bounce dispose back. */
	private readonly closingFromClient = new Set<string>();

	constructor(
		@IEditorService private readonly editorService: IEditorService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
	) {
		super();
		const win = getActiveWindow();
		this._register(addDisposableListener(win, DSH_REVEAL_RIGHTBAR_EVENT, () => {
			void this.revealGuide();
		}));
		this._register(addDisposableListener(win, DSH_RIGHTBAR_OPEN_EVENT, (event: Event) => {
			const detail = (event as CustomEvent<{ kind?: string; title?: string }>).detail;
			if (!detail?.kind) {
				return;
			}
			void this.openKind(detail.kind, detail.title);
		}));
		this._register(addDisposableListener(win, DSH_RIGHTBAR_CLOSE_EVENT, (event: Event) => {
			const detail = (event as CustomEvent<{ kind?: string }>).detail;
			if (!detail?.kind) {
				return;
			}
			void this.closeKind(detail.kind);
		}));
		this._register(addDisposableListener(win, DSH_CLOSE_RIGHTBAR_EVENT, () => {
			void this.closeAll();
		}));
		this._register(this.editorService.onDidCloseEditor(e => {
			const kind = kindFromEditor(e.editor);
			if (!kind) {
				return;
			}
			if (this.closingFromClient.has(kind)) {
				return;
			}
			win.dispatchEvent(new CustomEvent(DSH_RIGHTBAR_DISPOSE_EVENT, { detail: { kind } }));
		}));
	}

	private async revealGuide(): Promise<void> {
		await this.openKind(DSH_RIGHTBAR_GUIDE_KIND);
	}

	private async openKind(kind: string, title?: string): Promise<void> {
		if (this.opening) {
			await openRightbarKind(this.editorService, this.dshSurfaceService, kind, title);
			return;
		}
		this.opening = true;
		try {
			await openRightbarKind(this.editorService, this.dshSurfaceService, kind, title);
		} finally {
			this.opening = false;
		}
	}

	private async closeKind(kind: string): Promise<void> {
		const editors = editorsForKind(this.editorService, kind);
		if (editors.length === 0) {
			return;
		}
		this.closingFromClient.add(kind);
		try {
			await this.editorService.closeEditors(editors);
		} finally {
			this.closingFromClient.delete(kind);
		}
	}

	private async closeAll(): Promise<void> {
		const editors = this.editorService.editors
			.map(editor => kindFromEditor(editor))
			.filter((kind): kind is string => !!kind)
			.flatMap(kind => editorsForKind(this.editorService, kind));
		if (editors.length === 0) {
			return;
		}
		for (const { editor } of editors) {
			const kind = kindFromEditor(editor);
			if (kind) {
				this.closingFromClient.add(kind);
			}
		}
		try {
			await this.editorService.closeEditors(editors);
		} finally {
			this.closingFromClient.clear();
		}
	}
}

registerWorkbenchContribution2(DshRightbarBridgeContribution.ID, DshRightbarBridgeContribution, WorkbenchPhase.AfterRestored);

class DshRightbarResolverContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshRightbarResolver';

	constructor(
		@IEditorResolverService editorResolverService: IEditorResolverService,
	) {
		super();
		this._register(editorResolverService.registerEditor(
			`${DSH_SIDEBAR_SCHEME}:**/**`,
			{
				id: DSH_SIDEBAR_EDITOR_ID,
				label: localize('dshRightbarEditor', "DSH Rightbar"),
				priority: RegisteredEditorPriority.builtin,
			},
			{
				singlePerResource: true,
				canSupportResource: resource => resource.scheme === DSH_SIDEBAR_SCHEME,
			},
			{
				createEditorInput: ({ resource }) => ({
					editor: DshSidebarEditorInput.fromResource(resource) ?? DshSidebarEditorInput.getOrCreate(),
				}),
			}
		));
	}
}

registerWorkbenchContribution2(DshRightbarResolverContribution.ID, DshRightbarResolverContribution, WorkbenchPhase.BlockStartup);
