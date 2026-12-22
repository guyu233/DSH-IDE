/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import '../media/dshSettingsEditor.css';

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { localize, localize2 } from '../../../../../nls.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { EditorActivation } from '../../../../../platform/editor/common/editor.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { registerAction2, Action2 } from '../../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { EditorExtensions, IEditorFactoryRegistry } from '../../../../common/editor.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { IEditorResolverService, RegisteredEditorPriority } from '../../../../services/editor/common/editorResolverService.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DshSettingsEditor } from './dshSettingsEditor.js';
import { DshSettingsEditorInput, DshSettingsEditorInputSerializer } from './dshSettingsEditorInput.js';
import { DSH_OPEN_SETTINGS_COMMAND_ID, DSH_SETTINGS_EDITOR_ID, DSH_SETTINGS_SCHEME } from './dshSettingsIds.js';
import {
	DSH_OPEN_SETTINGS_EDITOR_EVENT,
	findSettingsModal,
	isSettingsAdoptedIntoEditor,
} from './dshSettingsHost.js';

const dshSettingsPaneRegistration = Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(
		DshSettingsEditor,
		DshSettingsEditor.ID,
		localize('dshSettingsEditor', "DSH Settings")
	),
	[new SyncDescriptor(DshSettingsEditorInput)]
);

const dshSettingsSerializerRegistration = Registry.as<IEditorFactoryRegistry>(EditorExtensions.EditorFactory).registerEditorSerializer(
	DshSettingsEditorInput.ID,
	DshSettingsEditorInputSerializer
);

const dshSettingsActionRegistration = registerAction2(class OpenDshSettingsAction extends Action2 {
	constructor() {
		super({
			id: DSH_OPEN_SETTINGS_COMMAND_ID,
			title: localize2('dsh.openSettings', 'DSH: Open Settings'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
			// Keybinding lives in keybindings/dshProductKeybindings.ts (product layer).
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		await openDshSettingsEditor(accessor);
	}
});

/** Wave 3: surface-owned registrations, disposed when `settings` is unloaded. */
export function disposeDshSettingsSurface(): void {
	dshSettingsActionRegistration.dispose();
	dshSettingsSerializerRegistration.dispose();
	dshSettingsPaneRegistration.dispose();
}

/**
 * Sole product entry for settings UI (also used by Accounts → DSH Settings).
 * DSH ViewContainer has no settings entry.
 */
export async function openDshSettingsEditor(accessor: ServicesAccessor): Promise<void> {
	const editorService = accessor.get(IEditorService);
	const dshSurfaceService = accessor.get(IDshSurfaceService);
	await dshSurfaceService.ensureBooted();
	await editorService.openEditor(DshSettingsEditorInput.getOrCreate(), { pinned: true });
}

/**
 * Ensure the DSH Settings editor tab is open when Host asks for settings under IDE
 * (`dsh-ide:open-settings-editor`).
 */
class DshSettingsPortalPromoteContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshSettingsPortalPromote';

	private opening = false;

	constructor(
		@IEditorService private readonly editorService: IEditorService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
	) {
		super();
		this._register(this.dshSurfaceService.onDidChangeBlocks(() => this.onBlocksChanged()));
		this._register(this.dshSurfaceService.onDidChangeState(() => this.onBlocksChanged()));
		const onIdeOpen = (): void => { this.ensureEditorOpen(); };
		mainWindow.addEventListener(DSH_OPEN_SETTINGS_EDITOR_EVENT, onIdeOpen);
		this._register({ dispose: () => mainWindow.removeEventListener(DSH_OPEN_SETTINGS_EDITOR_EVENT, onIdeOpen) });
	}

	private onBlocksChanged(): void {
		const modal = findSettingsModal();
		if (!modal || isSettingsAdoptedIntoEditor(this.dshSurfaceService, modal)) {
			return;
		}
		this.ensureEditorOpen();
	}

	private ensureEditorOpen(): void {
		if (this.opening) {
			return;
		}
		const existing = this.editorService.editors.find(editor => editor instanceof DshSettingsEditorInput);
		this.opening = true;
		// IDE-DEF-29: an already-open Settings tab must be REVEALED (not skipped) —
		// a Host `settings.open` while the tab sits behind another editor used to
		// leave the modal adopted into a background tab.
		void this.editorService.openEditor(existing ?? DshSettingsEditorInput.getOrCreate(), {
			pinned: true,
			activation: EditorActivation.ACTIVATE,
		}).finally(() => { this.opening = false; });
	}
}

registerWorkbenchContribution2(DshSettingsPortalPromoteContribution.ID, DshSettingsPortalPromoteContribution, WorkbenchPhase.AfterRestored);

class DshSettingsResolverContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshSettingsResolver';

	constructor(
		@IEditorResolverService editorResolverService: IEditorResolverService,
	) {
		super();
		this._register(editorResolverService.registerEditor(
			`${DSH_SETTINGS_SCHEME}:**/**`,
			{
				id: DSH_SETTINGS_EDITOR_ID,
				label: localize('dshSettingsEditor', "DSH Settings"),
				priority: RegisteredEditorPriority.builtin,
			},
			{
				singlePerResource: true,
				canSupportResource: resource => resource.scheme === DSH_SETTINGS_SCHEME,
			},
			{
				createEditorInput: () => ({ editor: DshSettingsEditorInput.getOrCreate() }),
			}
		));
	}
}

registerWorkbenchContribution2(DshSettingsResolverContribution.ID, DshSettingsResolverContribution, WorkbenchPhase.BlockStartup);
