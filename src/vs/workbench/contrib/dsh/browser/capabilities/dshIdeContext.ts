/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { isAbsolute } from '../../../../../base/common/path.js';
import { URI } from '../../../../../base/common/uri.js';
import { ICodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { IMarker, IMarkerService, MarkerSeverity } from '../../../../../platform/markers/common/markers.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { EditorResourceAccessor, SideBySideEditor } from '../../../../common/editor.js';
import { joinPath } from '../../../../../base/common/resources.js';

/** Workspace-relative label when possible; otherwise the fs path / uri string. */
export function relativePathLabel(workspace: IWorkspaceContextService, resource: URI): string {
	const folder = workspace.getWorkspaceFolder(resource);
	if (folder) {
		const folderPath = folder.uri.path.endsWith('/') ? folder.uri.path : `${folder.uri.path}/`;
		if (resource.path.startsWith(folderPath) || resource.path === folder.uri.path) {
			const rel = resource.path.slice(folder.uri.path.length).replace(/^\//, '');
			return rel.length > 0 ? rel : folder.name;
		}
	}
	return resource.scheme === 'file' ? resource.fsPath : resource.toString();
}

/**
 * Absolute filesystem path for DSH `@` file mentions (aligned with Desktop
 * ui-reference absoluteMention). Falls back to relativePathLabel for non-file URIs.
 */
export function absolutePathLabel(workspace: IWorkspaceContextService, resource: URI): string {
	if (resource.scheme === 'file') {
		return resource.fsPath.replace(/\\/g, '/');
	}
	if (resource.scheme === 'vscode-remote') {
		// Keep authority-relative path as a stable absolute-looking string.
		return resource.path;
	}
	return relativePathLabel(workspace, resource);
}

/** Resolve a model/tool path: absolute stays absolute; else join the first workspace folder. */
export function resolveWorkspacePath(workspace: IWorkspaceContextService, path: string): URI {
	const trimmed = path.trim();
	if (trimmed.length === 0) {
		throw new Error('path is empty');
	}
	if (isAbsolute(trimmed) || /^[a-zA-Z]:[\\/]/.test(trimmed)) {
		return URI.file(trimmed);
	}
	const folders = workspace.getWorkspace().folders;
	if (folders.length === 0) {
		throw new Error('No workspace folder is open in the IDE.');
	}
	return joinPath(folders[0].uri, trimmed.replace(/\\/g, '/'));
}

export function activeCodeEditor(codeEditorService: ICodeEditorService): ICodeEditor {
	const editor = codeEditorService.getActiveCodeEditor() ?? codeEditorService.getFocusedCodeEditor();
	if (editor === null) {
		throw new Error('No active editor in the IDE.');
	}
	return editor;
}

export function activeResource(editorService: IEditorService, codeEditorService: ICodeEditorService): URI {
	const editor = codeEditorService.getActiveCodeEditor() ?? codeEditorService.getFocusedCodeEditor();
	const modelUri = editor?.getModel()?.uri;
	if (modelUri !== undefined) {
		return modelUri;
	}
	const resource = EditorResourceAccessor.getOriginalUri(editorService.activeEditor, { supportSideBySide: SideBySideEditor.PRIMARY })
		?? editorService.activeEditor?.resource;
	if (resource === undefined) {
		throw new Error('No active file in the IDE.');
	}
	return resource;
}

export interface IDshSelectionFacts {
	readonly path: string;
	readonly languageId: string;
	readonly startLine: number;
	readonly startColumn: number;
	readonly endLine: number;
	readonly endColumn: number;
	readonly text: string;
	readonly empty: boolean;
}

export function readSelection(
	workspace: IWorkspaceContextService,
	codeEditorService: ICodeEditorService,
): IDshSelectionFacts {
	const editor = activeCodeEditor(codeEditorService);
	const model = editor.getModel();
	if (model === null) {
		throw new Error('No active editor in the IDE.');
	}
	const selection = editor.getSelection();
	if (selection === null) {
		throw new Error('No selection in the active editor.');
	}
	const text = model.getValueInRange(selection);
	return {
		path: absolutePathLabel(workspace, model.uri),
		languageId: model.getLanguageId(),
		startLine: selection.startLineNumber,
		startColumn: selection.startColumn,
		endLine: selection.endLineNumber,
		endColumn: selection.endColumn,
		text,
		empty: text.trim().length === 0,
	};
}

export interface IDshDiagnosticItem {
	readonly path: string;
	readonly severity: 'error' | 'warning' | 'info' | 'hint';
	readonly message: string;
	readonly startLine: number;
	readonly startColumn: number;
	readonly endLine: number;
	readonly endColumn: number;
	readonly source?: string;
	readonly code?: string;
}

function severityLabel(severity: MarkerSeverity): IDshDiagnosticItem['severity'] {
	if (severity === MarkerSeverity.Error) {
		return 'error';
	}
	if (severity === MarkerSeverity.Warning) {
		return 'warning';
	}
	if (severity === MarkerSeverity.Info) {
		return 'info';
	}
	return 'hint';
}

function markerToItem(workspace: IWorkspaceContextService, marker: IMarker): IDshDiagnosticItem {
	return {
		path: relativePathLabel(workspace, marker.resource),
		severity: severityLabel(marker.severity),
		message: marker.message,
		startLine: marker.startLineNumber,
		startColumn: marker.startColumn,
		endLine: marker.endLineNumber,
		endColumn: marker.endColumn,
		source: marker.source,
		code: typeof marker.code === 'string' ? marker.code : marker.code?.value,
	};
}

export function readDiagnostics(
	workspace: IWorkspaceContextService,
	markerService: IMarkerService,
	resource: URI | undefined,
	limit = 50,
): { readonly path?: string; readonly count: number; readonly truncated: boolean; readonly items: IDshDiagnosticItem[] } {
	const markers = resource !== undefined
		? markerService.read({ resource, ignoreResourceFilters: true })
		: markerService.read({ ignoreResourceFilters: true });
	const relevant = markers.filter(marker =>
		marker.severity === MarkerSeverity.Error || marker.severity === MarkerSeverity.Warning);
	const items = relevant.slice(0, limit).map(marker => markerToItem(workspace, marker));
	return {
		path: resource !== undefined ? relativePathLabel(workspace, resource) : undefined,
		count: relevant.length,
		truncated: relevant.length > items.length,
		items,
	};
}
