/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import '../media/dshBrowserEditor.css';

import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { localize } from '../../../../../nls.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { EditorExtensions, IEditorFactoryRegistry } from '../../../../common/editor.js';
import { registerWorkbenchContribution2, WorkbenchPhase, IWorkbenchContribution } from '../../../../common/contributions.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { DshBrowserEditor } from './dshBrowserEditor.js';
import { DshBrowserEditorInput, DshBrowserEditorInputSerializer } from './dshBrowserEditorInput.js';
import { activateDshBrowserPane, registerDshBrowserActions } from './dshBrowserCommands.js';

Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(DshBrowserEditor, DshBrowserEditor.ID, localize('dshBrowser.editor', 'DSH Browser')),
	[new SyncDescriptor(DshBrowserEditorInput)]
);

Registry.as<IEditorFactoryRegistry>(EditorExtensions.EditorFactory).registerEditorSerializer(
	DshBrowserEditorInput.ID,
	DshBrowserEditorInputSerializer
);

registerDshBrowserActions();

/** Keep `browserFocused` and the command target aligned with the active browser pane. */
class DshBrowserFocusContribution extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.dshBrowserFocus';

	constructor(
		@IEditorService private readonly editorService: IEditorService,
		@IContextKeyService private readonly contextKeyService: IContextKeyService,
	) {
		super();
		this._register(this.editorService.onDidActiveEditorChange(() => this.update()));
		this.update();
	}

	private update(): void {
		const pane = this.editorService.activeEditorPane instanceof DshBrowserEditor
			? this.editorService.activeEditorPane
			: undefined;
		activateDshBrowserPane(pane, this.contextKeyService);
	}
}

registerWorkbenchContribution2(DshBrowserFocusContribution.ID, DshBrowserFocusContribution, WorkbenchPhase.AfterRestored);
