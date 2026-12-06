/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { basename } from '../../../../../base/common/resources.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IModelService } from '../../../../../editor/common/services/model.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IMarkerService } from '../../../../../platform/markers/common/markers.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { EditorResourceAccessor, SaveReason, SideBySideEditor } from '../../../../common/editor.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { ITextFileService } from '../../../../services/textfile/common/textfiles.js';
import { API_OPEN_DIFF_EDITOR_COMMAND_ID } from '../../../../browser/parts/editor/editorCommands.js';
import { ISCMService } from '../../../scm/common/scm.js';
import { ITerminalService } from '../../../terminal/browser/terminal.js';
import {
	activeResource,
	readDiagnostics,
	relativePathLabel,
	resolveWorkspacePath,
} from './dshIdeContext.js';
import { rememberDiffProposal } from './dshDiffProposals.js';
import { DshIgnoreMatcher } from './dshIgnore.js';

const DIFF_SCHEME = 'dsh-ide-diff';
const BUFFER_PREVIEW_CHARS = 400;

export class DshCapabilityHandlers {

	private readonly diffContents = new Map<string, string>();
	private diffProviderRegistered = false;
	private diffSeq = 0;
	private readonly ignore: DshIgnoreMatcher;

	constructor(
		private readonly workspace: IWorkspaceContextService,
		private readonly codeEditorService: ICodeEditorService,
		private readonly editorService: IEditorService,
		private readonly markerService: IMarkerService,
		private readonly textFileService: ITextFileService,
		private readonly textModelService: ITextModelService,
		private readonly modelService: IModelService,
		private readonly languageService: ILanguageService,
		private readonly scmService: ISCMService,
		private readonly commandService: ICommandService,
		private readonly terminalService: ITerminalService,
		fileService: IFileService,
	) {
		this.ignore = new DshIgnoreMatcher(workspace, fileService);
	}

	async execute(capability: string, args: unknown): Promise<unknown> {
		await this.ignore.ensureLoaded();
		switch (capability) {
			case 'ide.context':
				return this.contextSnapshot();
			case 'ide.diagnostics':
				return this.diagnostics(asRecord(args));
			case 'ide.openFile':
				return this.openFile(asRecord(args));
			case 'ide.showDiff':
				return this.showDiff(asRecord(args));
			case 'ide.buffers':
				return this.buffers(asRecord(args));
			case 'ide.format':
				return this.formatDocument(asRecord(args));
			case 'ide.attach.diff':
				return this.attachDiff();
			case 'ide.attach.terminal':
				return this.attachTerminal();
			default:
				throw new Error(`Unknown IDE capability: ${capability}`);
		}
	}

	private assertNotIgnored(resource: URI): void {
		if (this.ignore.isIgnored(resource)) {
			throw new Error(`${relativePathLabel(this.workspace, resource)} is blocked by .dshignore`);
		}
	}

	/** Short facts for Host systemPrompt.context (not a model tool). */
	private contextSnapshot() {
		const folders = this.workspace.getWorkspace().folders.map(folder => ({
			name: folder.name,
			path: folder.uri.fsPath || folder.uri.toString(),
		}));

		let activeFile: string | undefined;
		let cursor: { line: number; column: number } | undefined;
		try {
			const resource = activeResource(this.editorService, this.codeEditorService);
			activeFile = relativePathLabel(this.workspace, resource);
			const position = this.codeEditorService.getActiveCodeEditor()?.getPosition();
			if (position) {
				cursor = { line: position.lineNumber, column: position.column };
			}
		} catch {
			/* no active editor */
		}

		const openEditors: string[] = [];
		for (const editor of this.editorService.visibleEditors) {
			const resource = EditorResourceAccessor.getOriginalUri(editor, { supportSideBySide: SideBySideEditor.PRIMARY })
				?? editor.resource;
			if (resource === undefined) {
				continue;
			}
			if (this.ignore.isIgnored(resource)) {
				continue;
			}
			const label = relativePathLabel(this.workspace, resource);
			if (!openEditors.includes(label)) {
				openEditors.push(label);
			}
			if (openEditors.length >= 12) {
				break;
			}
		}

		if (activeFile !== undefined) {
			try {
				const active = activeResource(this.editorService, this.codeEditorService);
				if (this.ignore.isIgnored(active)) {
					activeFile = undefined;
					cursor = undefined;
				}
			} catch {
				/* keep */
			}
		}

		return { folders, activeFile, cursor, openEditors };
	}

	private diagnostics(args: Record<string, unknown>) {
		const scope = args['scope'] === 'workspace' ? 'workspace' : 'file';
		if (scope === 'workspace') {
			const report = readDiagnostics(this.workspace, this.markerService, undefined);
			const items = report.items.filter(item => {
				try {
					return !this.ignore.isIgnored(resolveWorkspacePath(this.workspace, item.path));
				} catch {
					return true;
				}
			});
			return { ...report, items, count: items.length, truncated: items.length < report.count };
		}
		const path = optionalString(args['path']);
		const resource = path !== undefined
			? resolveWorkspacePath(this.workspace, path)
			: activeResource(this.editorService, this.codeEditorService);
		this.assertNotIgnored(resource);
		return readDiagnostics(this.workspace, this.markerService, resource);
	}

	private async openFile(args: Record<string, unknown>) {
		const path = requiredString(args['path'], 'path');
		const resource = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(resource);
		const line = optionalPositiveInt(args['line']);
		const column = optionalPositiveInt(args['column']);
		await this.editorService.openEditor({
			resource,
			options: {
				pinned: true,
				revealIfOpened: true,
				selection: line !== undefined
					? {
						startLineNumber: line,
						startColumn: column ?? 1,
						endLineNumber: line,
						endColumn: column ?? 1,
					}
					: undefined,
			},
		});
		return {
			path: relativePathLabel(this.workspace, resource),
			line: line ?? null,
			column: column ?? null,
			opened: true,
		};
	}

	/** Internal post-write hook — not a model-facing tool. */
	private async formatDocument(args: Record<string, unknown>) {
		const path = requiredString(args['path'], 'path');
		const resource = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(resource);
		await this.editorService.openEditor({
			resource,
			options: { pinned: false, revealIfOpened: true, preserveFocus: true },
		});
		try {
			await this.commandService.executeCommand('editor.action.formatDocument');
		} catch {
			return {
				path: relativePathLabel(this.workspace, resource),
				formatted: false,
				reason: 'no formatter',
			};
		}
		if (this.textFileService.isDirty(resource)) {
			await this.textFileService.save(resource, { reason: SaveReason.EXPLICIT });
		}
		return {
			path: relativePathLabel(this.workspace, resource),
			formatted: true,
		};
	}

	private ensureDiffProvider(): void {
		if (this.diffProviderRegistered) {
			return;
		}
		this.diffProviderRegistered = true;
		this.textModelService.registerTextModelContentProvider(DIFF_SCHEME, {
			provideTextContent: async (resource) => {
				const existing = this.modelService.getModel(resource);
				if (existing) {
					return existing;
				}
				const text = this.diffContents.get(resource.path) ?? '';
				const language = this.languageService.createByFilepathOrFirstLine(resource);
				return this.modelService.createModel(text, language, resource, false);
			},
		});
	}

	private async showDiff(args: Record<string, unknown>) {
		const path = requiredString(args['path'], 'path');
		const modified = requiredString(args['modified'], 'modified');
		const original = optionalString(args['original']);
		const title = optionalString(args['title']) ?? `${basename(resolveWorkspacePath(this.workspace, path))} (proposed)`;
		const fileUri = resolveWorkspacePath(this.workspace, path);
		this.assertNotIgnored(fileUri);

		this.ensureDiffProvider();
		const id = `${++this.diffSeq}`;
		const modifiedUri = URI.from({ scheme: DIFF_SCHEME, path: `/modified/${id}/${basename(fileUri)}` });
		this.diffContents.set(modifiedUri.path, modified);

		let originalUri: URI;
		if (original !== undefined) {
			originalUri = URI.from({ scheme: DIFF_SCHEME, path: `/original/${id}/${basename(fileUri)}` });
			this.diffContents.set(originalUri.path, original);
		} else {
			originalUri = fileUri;
			try {
				await this.textFileService.read(fileUri, { acceptTextOnly: true });
			} catch {
				originalUri = URI.from({ scheme: DIFF_SCHEME, path: `/original/${id}/${basename(fileUri)}` });
				this.diffContents.set(originalUri.path, '');
			}
		}

		await this.commandService.executeCommand(API_OPEN_DIFF_EDITOR_COMMAND_ID, originalUri, modifiedUri, title);
		const pathLabel = relativePathLabel(this.workspace, fileUri);
		rememberDiffProposal({
			id,
			pathLabel,
			fileUri,
			modifiedUri,
			originalUri,
			modified,
			title,
			createdAt: Date.now(),
		});
		return {
			path: pathLabel,
			title,
			opened: true,
			proposalId: id,
			pending: true,
			hint: 'Human must Accept/Reject in the IDE (dsh.acceptProposedDiff / dsh.rejectProposedDiff). Do not assume the file was written.',
		};
	}

	private buffers(args: Record<string, unknown>) {
		const path = optionalString(args['path']);
		if (path !== undefined) {
			const resource = resolveWorkspacePath(this.workspace, path);
			this.assertNotIgnored(resource);
			if (!this.textFileService.isDirty(resource)) {
				throw new Error(`${relativePathLabel(this.workspace, resource)} is not a dirty buffer.`);
			}
			const model = this.modelService.getModel(resource);
			if (model === null) {
				throw new Error(`No text model for ${path}.`);
			}
			return {
				path: relativePathLabel(this.workspace, resource),
				dirty: true,
				languageId: model.getLanguageId(),
				text: model.getValue(),
			};
		}

		const items: {
			readonly path: string;
			readonly languageId: string;
			readonly length: number;
			readonly preview: string;
		}[] = [];
		for (const model of this.modelService.getModels()) {
			if (!this.textFileService.isDirty(model.uri) || this.ignore.isIgnored(model.uri)) {
				continue;
			}
			const text = model.getValue();
			items.push({
				path: relativePathLabel(this.workspace, model.uri),
				languageId: model.getLanguageId(),
				length: text.length,
				preview: text.length <= BUFFER_PREVIEW_CHARS
					? text
					: `${text.slice(0, BUFFER_PREVIEW_CHARS)}\n…`,
			});
			if (items.length >= 40) {
				break;
			}
		}
		return { count: items.length, buffers: items };
	}

	/** Payload for @Diff compose (not a model tool). */
	private attachDiff() {
		const repositories = [];
		for (const repository of this.scmService.repositories) {
			const provider = repository.provider;
			const branch = provider.activeRepositoryName.get()
				?? provider.statusBarCommands.get()?.[0]?.title
				?? null;
			const changes: { readonly path: string; readonly group: string }[] = [];
			for (const group of provider.groups) {
				for (const resource of group.resources) {
					changes.push({
						path: relativePathLabel(this.workspace, resource.sourceUri),
						group: group.label,
					});
				}
			}
			repositories.push({
				label: provider.label,
				branch,
				root: provider.rootUri?.fsPath ?? null,
				changes,
			});
		}
		return { repositories };
	}

	/** Payload for @Terminal compose (output only; selection preferred, else recent scrollback). */
	private attachTerminal() {
		const instance = this.terminalService.activeInstance;
		if (instance === undefined) {
			throw new Error('No active terminal.');
		}
		const selection = instance.selection;
		if (selection !== undefined && selection.trim().length > 0) {
			return {
				name: instance.title,
				cwd: instance.cwd ?? null,
				source: 'selection' as const,
				text: selection,
			};
		}
		const xterm = instance.xterm;
		if (xterm === undefined) {
			throw new Error('Active terminal has no selection or scrollback yet.');
		}
		const lines: string[] = [];
		const maxLines = 80;
		for (const line of xterm.getBufferReverseIterator()) {
			lines.push(line);
			if (lines.length >= maxLines) {
				break;
			}
		}
		const text = lines.reverse().join('\n').trimEnd();
		if (text.length === 0) {
			throw new Error('Active terminal has no selection or scrollback yet.');
		}
		return {
			name: instance.title,
			cwd: instance.cwd ?? null,
			source: 'scrollback' as const,
			text,
		};
	}
}

function asRecord(args: unknown): Record<string, unknown> {
	if (args !== null && typeof args === 'object' && !Array.isArray(args)) {
		return args as Record<string, unknown>;
	}
	return {};
}

function optionalString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function requiredString(value: unknown, name: string): string {
	if (typeof value !== 'string' || value.trim().length === 0) {
		throw new Error(`${name} is required`);
	}
	return value;
}

function optionalPositiveInt(value: unknown): number | undefined {
	if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
		return undefined;
	}
	return value;
}
