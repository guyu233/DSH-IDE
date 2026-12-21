/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/** Native Workbench document preview ids (PDF / Office / spreadsheet / HTML). */
export const DSH_DOC_PREVIEW_EDITOR_ID = 'workbench.editor.dshDocPreview';
export const DSH_DOC_PREVIEW_INPUT_ID = 'workbench.input.dshDocPreview';

export type DshDocPreviewKind = 'pdf' | 'office' | 'excel' | 'html';

/** Runtime ESM entry file names under `docpreview/runtime/` (built by build/next/docPreview.ts). */
export const DSH_DOC_PREVIEW_RUNTIME: Readonly<Record<DshDocPreviewKind, string>> = {
	pdf: 'pdf.js',
	office: 'office.js',
	excel: 'excel.js',
	html: 'html.js',
};

/** File extension → preview kind for resolver associations. */
export function docPreviewKindForPath(path: string): DshDocPreviewKind | undefined {
	const lower = path.toLowerCase();
	if (lower.endsWith('.pdf')) { return 'pdf'; }
	if (lower.endsWith('.doc') || lower.endsWith('.docx') || lower.endsWith('.ppt') || lower.endsWith('.pptx')) { return 'office'; }
	if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv') || lower.endsWith('.tsv')) { return 'excel'; }
	if (lower.endsWith('.html') || lower.endsWith('.htm')) { return 'html'; }
	return undefined;
}
