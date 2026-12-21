/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Official DSH rightbar product surface: per-tool IDE editor tabs.
 *
 * The DSH side publishes `IDshRightbarTabs` on the canvas bridge; `kinds` is
 * the single source of truth. IDE tab gestures call `open(kind)` / `close(kind)`,
 * and kinds-driven mirroring never calls back into the DSH adapter.
 */
import '../media/dshSidebarEditor.css';

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../base/common/uri.js';
import { localize, localize2 } from '../../../../../nls.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { registerAction2, Action2 } from '../../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { EditorExtensions, IEditorFactoryRegistry, IEditorIdentifier } from '../../../../common/editor.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IEditorResolverService, RegisteredEditorPriority } from '../../../../services/editor/common/editorResolverService.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DshSidebarEditor } from './dshSidebarEditor.js';
import { decideRightbarTab, DshRightbarTabDecision, DshSidebarEditorInput, DshSidebarEditorInputSerializer, kindFromRightbarResource, rightbarResourceForKind, syncRightbarTabs } from './dshSidebarEditorInput.js';
import { DSH_OPEN_SIDEBAR_COMMAND_ID, DSH_RIGHTBAR_GUIDE_KIND, DSH_SIDEBAR_EDITOR_ID, DSH_SIDEBAR_SCHEME } from './dshSidebarIds.js';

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

/** Wave 3 lifecycle: surface-owned registrations, disposed when `rightbar` is unloaded. */
export function disposeDshRightbarSurface(): void {
	dshRightbarActionRegistration.dispose();
	dshRightbarSerializerRegistration.dispose();
	dshRightbarPaneRegistration.dispose();
}

/** Sole product entry for official rightbar UI (F1 + guide tab). */
export async function openDshRightbarEditor(accessor: ServicesAccessor, kind: string = DSH_RIGHTBAR_GUIDE_KIND, title?: string): Promise<void> {
	const editorService = accessor.get(IEditorService);
	const dshSurfaceService = accessor.get(IDshSurfaceService);
	await dshSurfaceService.ensureBooted();
	const editor = DshSidebarEditorInput.forKind(kind, title);
	const found = editorService.findEditors(editor.resource);
	// Reuse the existing input (singleton/reveal); never create a second tab.
	await editorService.openEditor(found.length > 0 ? found[0].editor : editor, { pinned: true });
	// User gesture: DSH must focus/open the same kind. Its `open` is idempotent.
	dshSurfaceService.rightbarTabs?.open(kind);
}

function editorsForKind(editorService: IEditorService, kind: string): IEditorIdentifier[] {
	return [...editorService.findEditors(rightbarResourceForKind(kind))];
}

function kindFromEditor(editor: { readonly resource?: URI | undefined; readonly kind?: string }): string | undefined {
	if (typeof editor.kind === 'string' && editor.kind.length > 0) {
		return editor.kind;
	}
	return kindFromRightbarResource(editor.resource);
}

/**
 * Mirror DSH `rightbarTabs.kinds` into Workbench editor tabs. The reducer is
 * pure and this contribution is the only owner of open/close work: it never
 * calls `open/close` back into DSH while mirroring.
 */
class DshRightbarTabsContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshRightbarTabs';

	private unsubscribeTabs: (() => void) | undefined;
	private unsubscribeTabsSource: unknown;
	private currentKinds: readonly string[] = [];
	private inFlight = false;
	/** A kinds change arrived while a gesture was mirroring; re-read once it settles. */
	private pendingSync = false;

	constructor(
		@IEditorService private readonly editorService: IEditorService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
	) {
		super();
		this._register(this.editorService.onDidActiveEditorChange(() => this.onActiveEditorChanged()));
		this._register(this.editorService.onDidCloseEditor(event => this.onEditorClosed(event)));
		// The bridge is created in the surface service constructor, so the adapter
		// may arrive later; subscribe to bridge changes as well as direct tabs changes.
		this._register(this.dshSurfaceService.onDidChangeCanvases(() => this.attachTabs()));
		this._register(this.editorService.onDidEditorsChange(() => this.attachTabs()));
		this.attachTabs();
		// LY-5: no rightbar tab is open at startup, yet the slot must stay mounted:
		// create + register the single host canvas now and park it in the zero-box
		// container. The frame's rightbar slot then renders into it (React subtree
		// alive, dockkit store never destroyed) before any tab exists.
		this.dshSurfaceService.parkRightbarCanvas();
	}

	private attachTabs(): void {
		const tabs = this.dshSurfaceService.rightbarTabs;
		if (!tabs || tabs === this.unsubscribeTabsSource) {
			return;
		}
		this.unsubscribe();
		this.unsubscribeTabsSource = tabs;
		this.unsubscribeTabs = tabs.subscribe(() => this.onTabsChanged());
		this.onTabsChanged();
	}

	private unsubscribe(): void {
		this.unsubscribeTabs?.();
		this.unsubscribeTabs = undefined;
		this.unsubscribeTabsSource = undefined;
	}

	private onTabsChanged(): void {
		if (this.inFlight) {
			// The gesture's own publish must not be dropped: without it currentKinds
			// would keep the pre-gesture kinds and the next re-open would be a no-op.
			this.pendingSync = true;
			return;
		}
		const tabs = this.dshSurfaceService.rightbarTabs;
		if (!tabs) {
			this.unsubscribe();
			return;
		}
		const next = tabs.kinds.map(entry => entry.kind);
		const plan = syncRightbarTabs(this.currentKinds, next);
		this.currentKinds = plan.kinds;
		if (plan.open.length === 0 && plan.close.length === 0) {
			return;
		}
		this.inFlight = true;
		void (async () => {
			try {
				for (const kind of plan.close) {
					await this.closeEditorsForKind(kind);
				}
				for (const entry of tabs.kinds) {
					if (!plan.open.includes(entry.kind)) {
						continue;
					}
					await this.openEditorForKind(entry.kind, entry.title);
				}
			} finally {
				this.inFlight = false;
				this.flushPendingSync();
			}
		})();
	}

	/** Re-read the kinds after an in-flight gesture settles (user close/open → DSH publish). */
	private flushPendingSync(): void {
		if (!this.pendingSync) {
			return;
		}
		this.pendingSync = false;
		this.onTabsChanged();
	}

	private async openEditorForKind(kind: string, title?: string): Promise<void> {
		const input = DshSidebarEditorInput.forKind(kind, title);
		const found = this.editorService.findEditors(input.resource);
		await this.editorService.openEditor(found.length > 0 ? found[0].editor : input, { pinned: true });
	}

	private async closeEditorsForKind(kind: string): Promise<void> {
		const editors = editorsForKind(this.editorService, kind);
		if (editors.length > 0) {
			await this.editorService.closeEditors(editors);
		}
	}

	private onActiveEditorChanged(): void {
		const active = this.editorService.activeEditor;
		const kind = active instanceof DshSidebarEditorInput ? active.kind : kindFromRightbarResource(active?.resource);
		if (!kind) {
			return;
		}
		const tabs = this.dshSurfaceService.rightbarTabs;
		if (!tabs || this.inFlight) {
			return;
		}
		const decision = decideRightbarTab(kind, this.currentKinds, undefined);
		if (decision === DshRightbarTabDecision.Ignore) {
			return;
		}
		this.inFlight = true;
		try {
			tabs.open(kind);
		} finally {
			this.inFlight = false;
			this.flushPendingSync();
		}
	}

	private onEditorClosed(event: { readonly editor: { readonly resource?: URI | undefined; readonly kind?: string } }): void {
		const kind = kindFromEditor(event.editor);
		if (!kind) {
			return;
		}
		// A close may be a mirror of DSH kinds removal; inFlight suppresses the
		// reverse close. Otherwise this is a user gesture and DSH must collapse kind.
		const tabs = this.dshSurfaceService.rightbarTabs;
		if (!tabs || this.inFlight) {
			return;
		}
		this.inFlight = true;
		try {
			tabs.close(kind);
		} finally {
			this.inFlight = false;
			this.flushPendingSync();
		}
	}
}

registerWorkbenchContribution2(DshRightbarTabsContribution.ID, DshRightbarTabsContribution, WorkbenchPhase.AfterRestored);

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
