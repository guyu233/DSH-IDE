/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { SyncDescriptor } from '../../../../../platform/instantiation/common/descriptors.js';
import { EditorPaneDescriptor, IEditorPaneRegistry } from '../../../../browser/editor.js';
import { EditorExtensions, IEditorFactoryRegistry } from '../../../../common/editor.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IEditorResolverService, RegisteredEditorPriority } from '../../../../services/editor/common/editorResolverService.js';
import { DshDocPreviewEditor } from './dshDocPreviewEditor.js';
import { DshDocPreviewEditorInput, DshDocPreviewEditorInputSerializer } from './docPreviewEditorInput.js';
import { DSH_DOC_PREVIEW_EDITOR_ID, DSH_DOC_PREVIEW_INPUT_ID, docPreviewKindForPath, type DshDocPreviewKind } from './docPreviewIds.js';

const paneRegistration = Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(DshDocPreviewEditor, DshDocPreviewEditor.ID, localize('dshDocPreview.editor', "Document Preview")),
	[new SyncDescriptor(DshDocPreviewEditorInput)]
);

const serializerRegistration = Registry.as<IEditorFactoryRegistry>(EditorExtensions.EditorFactory).registerEditorSerializer(
	DSH_DOC_PREVIEW_INPUT_ID, DshDocPreviewEditorInputSerializer
);

interface IDocPreviewAssociation {
	readonly pattern: string;
	readonly kind: DshDocPreviewKind;
	readonly label: string;
	readonly priority: RegisteredEditorPriority;
}

/** PDF/Office/Excel previews are the default for their binary formats; CSV/TSV/HTML stay opt-in. */
const ASSOCIATIONS: readonly IDocPreviewAssociation[] = [
	{ pattern: '*.pdf', kind: 'pdf', label: localize('dshDocPreview.pdf', "Document Preview (PDF)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.docx', kind: 'office', label: localize('dshDocPreview.office', "Document Preview (Office)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.doc', kind: 'office', label: localize('dshDocPreview.office', "Document Preview (Office)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.pptx', kind: 'office', label: localize('dshDocPreview.office', "Document Preview (Office)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.ppt', kind: 'office', label: localize('dshDocPreview.office', "Document Preview (Office)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.xlsx', kind: 'excel', label: localize('dshDocPreview.excel', "Document Preview (Spreadsheet)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.xls', kind: 'excel', label: localize('dshDocPreview.excel', "Document Preview (Spreadsheet)"), priority: RegisteredEditorPriority.default },
	{ pattern: '*.csv', kind: 'excel', label: localize('dshDocPreview.spreadsheetPreview', "Open Spreadsheet Preview"), priority: RegisteredEditorPriority.option },
	{ pattern: '*.tsv', kind: 'excel', label: localize('dshDocPreview.spreadsheetPreview', "Open Spreadsheet Preview"), priority: RegisteredEditorPriority.option },
	{ pattern: '*.html', kind: 'html', label: localize('dshDocPreview.html', "HTML Preview"), priority: RegisteredEditorPriority.option },
	{ pattern: '*.htm', kind: 'html', label: localize('dshDocPreview.html', "HTML Preview"), priority: RegisteredEditorPriority.option },
];

class DshDocPreviewResolverContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshDocPreviewResolver';

	constructor(@IEditorResolverService editorResolverService: IEditorResolverService) {
		super();
		for (const association of ASSOCIATIONS) {
			this._register(editorResolverService.registerEditor(
				association.pattern,
				{ id: DSH_DOC_PREVIEW_EDITOR_ID, label: association.label, priority: association.priority },
				{},
				{
					// All associations share one editor id, so `override` (Open With / _workbench.openWith)
				// can pick any of them: derive the renderer kind from the resource itself.
				createEditorInput: ({ resource }) => ({ editor: new DshDocPreviewEditorInput(resource, docPreviewKindForPath(resource.path) ?? association.kind) }),
				},
			));
		}
	}
}

registerWorkbenchContribution2(DshDocPreviewResolverContribution.ID, DshDocPreviewResolverContribution, WorkbenchPhase.BlockStartup);

export function disposeDshDocPreview(): void {
	serializerRegistration.dispose();
	paneRegistration.dispose();
}
