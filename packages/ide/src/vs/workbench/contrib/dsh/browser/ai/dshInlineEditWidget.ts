/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationTokenSource } from '../../../../../base/common/cancellation.js';
import { DisposableStore } from '../../../../../base/common/lifecycle.js';
import { URI } from '../../../../../base/common/uri.js';
import { ICodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { EmbeddedDiffEditorWidget } from '../../../../../editor/browser/widget/diffEditor/embeddedDiffEditorWidget.js';
import { EditorOption, IDiffEditorOptions } from '../../../../../editor/common/config/editorOptions.js';
import { Range } from '../../../../../editor/common/core/range.js';
import { Selection } from '../../../../../editor/common/core/selection.js';
import { EndOfLinePreference, ITextModel } from '../../../../../editor/common/model.js';
import { ILanguageService } from '../../../../../editor/common/languages/language.js';
import { IModelService } from '../../../../../editor/common/services/model.js';
import { IPeekViewService, PeekViewWidget } from '../../../../../editor/contrib/peekView/browser/peekView.js';
import { localize } from '../../../../../nls.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { IDshEditorAiService } from '../../../../services/dshEditorAi/common/dshEditorAi.js';
import { relativePathLabel } from '../capabilities/dshIdeContext.js';
import './media/dshInlineEdit.css';

const PREVIEW_SCHEME = 'dsh-inline-edit';
let previewSeq = 0;

export interface IDshEditPreviewOptions {
	/** Optional seed instruction (Fix with DSH). */
	readonly initialInstruction?: string;
	/** Override the replace range (defaults to selection). */
	readonly range?: Range;
	/** Auto-run Generate once shown (Fix flow). */
	readonly autoGenerate?: boolean;
	/** Title shown in peek head. */
	readonly title?: string;
}

/**
 * ROOT Inline Edit / Fix preview: PeekView + EmbeddedDiffEditorWidget
 * (same embed path as SCM Quick Diff). Accept applies only when parent
 * model versionId is unchanged.
 */
export class DshInlineEditWidget extends PeekViewWidget {
	private readonly store = new DisposableStore();
	private input!: HTMLInputElement;
	private status!: HTMLElement;
	private acceptBtn!: HTMLButtonElement;
	private generateBtn!: HTMLButtonElement;
	private diffEditor: EmbeddedDiffEditorWidget | undefined;
	private originalModel: ITextModel | undefined;
	private modifiedModel: ITextModel | undefined;
	private pendingText: string | undefined;
	private readonly targetRange: Range;
	private readonly originalText: string;
	private readonly baseVersionId: number;
	private cts: CancellationTokenSource | undefined;
	private bodyHeight = 0;
	private readonly opts: IDshEditPreviewOptions;

	constructor(
		editor: ICodeEditor,
		opts: IDshEditPreviewOptions | undefined,
		@IDshEditorAiService private readonly editorAi: IDshEditorAiService,
		@IWorkspaceContextService private readonly workspace: IWorkspaceContextService,
		@INotificationService private readonly notification: INotificationService,
		@IModelService private readonly modelService: IModelService,
		@ILanguageService private readonly languageService: ILanguageService,
		@IPeekViewService peekViewService: IPeekViewService,
		@IInstantiationService instantiationService: IInstantiationService,
	) {
		super(editor, {
			showFrame: true,
			showArrow: true,
			isResizeable: true,
			className: 'dsh-inline-edit-widget',
			keepEditorSelection: true,
			supportOnTitleClick: false,
		}, instantiationService);
		this.opts = opts ?? {};
		const selection = editor.getSelection() ?? new Selection(1, 1, 1, 1);
		const model = editor.getModel();
		this.targetRange = this.opts.range ?? Range.lift(selection);
		this.originalText = model?.getValueInRange(this.targetRange, EndOfLinePreference.LF) ?? '';
		this.baseVersionId = model?.getVersionId() ?? -1;
		this.create();
		peekViewService.addExclusiveWidget(editor, this);
		const lineHeight = editor.getOption(EditorOption.lineHeight);
		const editorHeight = editor.getLayoutInfo().height;
		const heightInLines = Math.min(18, Math.max(10, Math.floor(editorHeight / lineHeight / 3)));
		this.setTitle(
			this.opts.title ?? localize('dsh.inlineEdit.title', 'DSH Inline Edit'),
			model ? relativePathLabel(this.workspace, model.uri) : '',
		);
		this.show(this.targetRange.getEndPosition(), heightInLines);
		this.input.focus();
		if (this.opts.initialInstruction) {
			this.input.value = this.opts.initialInstruction;
		}
		if (this.opts.autoGenerate && this.input.value.trim().length > 0) {
			void this.runGenerate();
		}
	}

	protected override _fillBody(container: HTMLElement): void {
		container.classList.add('dsh-inline-edit');

		const row = document.createElement('div');
		row.className = 'dsh-inline-edit__row';

		this.input = document.createElement('input');
		this.input.type = 'text';
		this.input.className = 'dsh-inline-edit__input';
		this.input.placeholder = this.originalText.trim().length === 0
			? localize('dsh.inlineEdit.genPlaceholder', 'Describe what to generate…')
			: localize('dsh.inlineEdit.editPlaceholder', 'Describe the edit…');

		this.generateBtn = document.createElement('button');
		this.generateBtn.type = 'button';
		this.generateBtn.className = 'dsh-inline-edit__btn';
		this.generateBtn.textContent = localize('dsh.inlineEdit.generate', 'Generate');

		this.acceptBtn = document.createElement('button');
		this.acceptBtn.type = 'button';
		this.acceptBtn.className = 'dsh-inline-edit__btn dsh-inline-edit__btn--primary';
		this.acceptBtn.textContent = localize('dsh.inlineEdit.accept', 'Accept');
		this.acceptBtn.disabled = true;

		const rejectBtn = document.createElement('button');
		rejectBtn.type = 'button';
		rejectBtn.className = 'dsh-inline-edit__btn';
		rejectBtn.textContent = localize('dsh.inlineEdit.reject', 'Reject');

		row.appendChild(this.input);
		row.appendChild(this.generateBtn);
		row.appendChild(this.acceptBtn);
		row.appendChild(rejectBtn);
		container.appendChild(row);

		this.status = document.createElement('div');
		this.status.className = 'dsh-inline-edit__status';
		container.appendChild(this.status);

		const diffHost = document.createElement('div');
		diffHost.className = 'dsh-inline-edit__diff';
		container.appendChild(diffHost);

		const options: IDiffEditorOptions = {
			diffAlgorithm: 'advanced',
			fixedOverflowWidgets: true,
			ignoreTrimWhitespace: false,
			isInEmbeddedEditor: true,
			minimap: { enabled: false },
			readOnly: true,
			renderGutterMenu: false,
			renderIndicators: true,
			renderOverviewRuler: false,
			renderSideBySide: false,
			renderMarginRevertIcon: false,
			scrollbar: {
				verticalScrollbarSize: 14,
				horizontal: 'auto',
				useShadows: true,
				verticalHasArrows: false,
				horizontalHasArrows: false,
			},
			scrollBeyondLastLine: false,
			stickyScroll: { enabled: false },
			compactMode: true,
			hideUnchangedRegions: { enabled: true, contextLineCount: 1 },
		};
		this.diffEditor = this.instantiationService.createInstance(
			EmbeddedDiffEditorWidget,
			diffHost,
			options,
			{},
			this.editor,
		);
		this.store.add(this.diffEditor);

		this.store.add(this._dom(this.generateBtn, 'click', () => void this.runGenerate()));
		this.store.add(this._dom(this.acceptBtn, 'click', () => this.accept()));
		this.store.add(this._dom(rejectBtn, 'click', () => this.dispose()));
		this.store.add(this._dom(this.input, 'keydown', (e: KeyboardEvent) => {
			if (e.key === 'Enter' && !e.shiftKey) {
				e.preventDefault();
				if (this.pendingText && !this.acceptBtn.disabled) {
					this.accept();
				} else {
					void this.runGenerate();
				}
			} else if (e.key === 'Escape') {
				e.preventDefault();
				this.dispose();
			}
		}));
	}

	protected override _onWidth(width: number): void {
		if (this.bodyHeight <= 0 || !this.diffEditor) {
			return;
		}
		this.diffEditor.layout({ height: Math.max(80, this.bodyHeight - 72), width });
	}

	protected override _doLayoutBody(height: number, width: number): void {
		super._doLayoutBody(height, width);
		this.bodyHeight = height;
		this.diffEditor?.layout({ height: Math.max(80, height - 72), width });
	}

	private _dom<K extends keyof HTMLElementEventMap>(
		el: HTMLElement,
		type: K,
		listener: (ev: HTMLElementEventMap[K]) => void,
	): { dispose(): void } {
		el.addEventListener(type, listener);
		return { dispose: () => el.removeEventListener(type, listener) };
	}

	private ensureDiffModels(languageId: string): void {
		if (this.originalModel && this.modifiedModel) {
			this.diffEditor?.setModel({ original: this.originalModel, modified: this.modifiedModel });
			return;
		}
		const id = ++previewSeq;
		const language = this.languageService.createById(languageId);
		const originalUri = URI.from({ scheme: PREVIEW_SCHEME, path: `/original/${id}` });
		const modifiedUri = URI.from({ scheme: PREVIEW_SCHEME, path: `/modified/${id}` });
		this.originalModel = this.modelService.createModel(this.originalText, language, originalUri, true);
		this.modifiedModel = this.modelService.createModel(this.originalText, language, modifiedUri, true);
		this.diffEditor?.setModel({
			original: this.originalModel,
			modified: this.modifiedModel,
		});
	}

	private async runGenerate(): Promise<void> {
		const instruction = this.input.value.trim();
		if (instruction.length === 0) {
			this.status.textContent = localize('dsh.inlineEdit.needInstruction', '先输入编辑指令。');
			return;
		}
		if (!this.editorAi.isAvailable()) {
			this.notification.warn(localize('dsh.inlineEdit.noBridge', 'DSH 编辑器 AI 桥未就绪：请确认 Host 插件已激活且已配置模型。'));
			return;
		}

		const parent = this.editor.getModel();
		if (!parent) {
			return;
		}
		if (parent.getVersionId() !== this.baseVersionId) {
			this.status.textContent = localize('dsh.inlineEdit.stale', '原文已变化，请关闭后重开 Inline Edit。');
			return;
		}

		this.cts?.cancel();
		this.cts = new CancellationTokenSource();
		this.generateBtn.disabled = true;
		this.acceptBtn.disabled = true;
		this.status.textContent = localize('dsh.inlineEdit.working', '正在用 Inline Edit 模型生成…');

		const path = relativePathLabel(this.workspace, parent.uri);
		const languageId = parent.getLanguageId();
		this.ensureDiffModels(languageId);
		this.modifiedModel?.setValue(this.originalText);

		const rangeLabel = this.targetRange.startLineNumber === this.targetRange.endLineNumber
			? `L${this.targetRange.startLineNumber}`
			: `L${this.targetRange.startLineNumber}-${this.targetRange.endLineNumber}`;

		const system = [
			'You are an inline code editor inside DSH-IDE.',
			'Return ONLY the full replacement text for the selected region (or the text to insert at the cursor if empty).',
			'No markdown fences unless the language inherently needs them. No explanations.',
			'Preserve surrounding indentation style.',
		].join(' ');

		const user = this.originalText.trim().length === 0
			? [
				`File: ${path} (${languageId}) at ${rangeLabel}`,
				`Instruction: ${instruction}`,
				'Generate code to insert at the cursor.',
			].join('\n')
			: [
				`File: ${path} (${languageId}) selection ${rangeLabel}`,
				`Instruction: ${instruction}`,
				'Original:',
				'```' + languageId,
				this.originalText,
				'```',
				'Return the full replacement for that selection only.',
			].join('\n');

		try {
			const result = await this.editorAi.complete({
				kind: 'inlineEdit',
				system,
				user,
				maxTokens: 2048,
				temperature: 0.2,
				token: this.cts.token,
				onDelta: (text) => {
					const body = this.editorAi.extractCodeFence(text, languageId);
					this.modifiedModel?.setValue(body.length > 0 ? body : text);
				},
			});
			this.pendingText = this.editorAi.extractCodeFence(result.text, languageId);
			this.modifiedModel?.setValue(this.pendingText);
			this.acceptBtn.disabled = this.pendingText.trim().length === 0;
			if (this.acceptBtn.disabled) {
				this.status.textContent = localize('dsh.inlineEdit.empty', '模型没有返回可应用的文本。');
			} else {
				const lines = this.pendingText.split(/\r?\n/).length;
				this.status.textContent = localize(
					'dsh.inlineEdit.readyPreview',
					'已生成 · {0} · {1} 行 · Accept 应用到原文',
					`${result.model.provider}/${result.model.model}`,
					lines,
				);
			}
		} catch (error) {
			this.status.textContent = error instanceof Error ? error.message : String(error);
		} finally {
			this.generateBtn.disabled = false;
		}
	}

	private accept(): void {
		if (this.pendingText === undefined) {
			return;
		}
		const model = this.editor.getModel();
		if (!model) {
			return;
		}
		if (model.getVersionId() !== this.baseVersionId) {
			this.notification.warn(localize('dsh.inlineEdit.staleApply', '原文已变化，已取消应用。请重新 Generate。'));
			return;
		}
		this.editor.pushUndoStop();
		this.editor.executeEdits('dsh.inlineEdit', [{
			range: this.targetRange,
			text: this.pendingText,
			forceMoveMarkers: true,
		}]);
		this.editor.pushUndoStop();
		this.dispose();
	}

	override dispose(): void {
		this.cts?.cancel();
		this.cts?.dispose();
		this.diffEditor?.setModel(null);
		this.originalModel?.dispose();
		this.modifiedModel?.dispose();
		this.originalModel = undefined;
		this.modifiedModel = undefined;
		this.store.dispose();
		super.dispose();
	}
}
