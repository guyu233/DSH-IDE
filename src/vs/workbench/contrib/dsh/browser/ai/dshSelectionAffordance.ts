/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { RunOnceScheduler } from '../../../../../base/common/async.js';
import { ICodeEditor, IContentWidget, IContentWidgetPosition, ContentWidgetPositionPreference } from '../../../../../editor/browser/editorBrowser.js';
import { EditorContributionInstantiation, registerEditorContribution } from '../../../../../editor/browser/editorExtensions.js';
import { localize } from '../../../../../nls.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import './media/dshSelectionAffordance.css';

/**
 * Floating selection affordance: Add to DSH / Inline Edit (Cursor-like).
 */
class DshSelectionAffordanceWidget implements IContentWidget {
	readonly allowEditorOverflow = true;
	readonly suppressMouseDown = true;
	private readonly dom = document.createElement('div');
	private position: IContentWidgetPosition | null = null;

	constructor(
		private readonly editor: ICodeEditor,
		commandService: ICommandService,
	) {
		this.dom.className = 'dsh-selection-affordance';
		const addBtn = document.createElement('button');
		addBtn.type = 'button';
		addBtn.textContent = localize('dsh.affordance.add', 'Add to DSH');
		addBtn.onmousedown = (e) => {
			// Keep editor selection while clicking the affordance.
			e.preventDefault();
			e.stopPropagation();
		};
		addBtn.onclick = (e) => {
			e.preventDefault();
			e.stopPropagation();
			void commandService.executeCommand('dsh.sendSelection');
		};
		const editBtn = document.createElement('button');
		editBtn.type = 'button';
		editBtn.textContent = localize('dsh.affordance.edit', 'Inline Edit');
		editBtn.onmousedown = (e) => {
			e.preventDefault();
			e.stopPropagation();
		};
		editBtn.onclick = (e) => {
			e.preventDefault();
			e.stopPropagation();
			void commandService.executeCommand('dsh.inlineEdit');
		};
		this.dom.appendChild(addBtn);
		this.dom.appendChild(editBtn);
	}

	getId(): string {
		return 'dsh.selectionAffordance';
	}

	getDomNode(): HTMLElement {
		return this.dom;
	}

	getPosition(): IContentWidgetPosition | null {
		return this.position;
	}

	setVisible(visible: boolean, lineNumber?: number, column?: number): void {
		if (!visible || lineNumber === undefined || column === undefined) {
			this.position = null;
		} else {
			this.position = {
				position: { lineNumber, column },
				preference: [ContentWidgetPositionPreference.ABOVE, ContentWidgetPositionPreference.BELOW],
			};
		}
		this.editor.layoutContentWidget(this);
	}
}

class DshSelectionAffordanceContribution extends Disposable {
	public static readonly ID = 'editor.contrib.dshSelectionAffordance';

	private readonly widget: DshSelectionAffordanceWidget;
	private readonly showScheduler: RunOnceScheduler;

	constructor(
		editor: ICodeEditor,
		@ICommandService commandService: ICommandService,
	) {
		super();
		this.widget = new DshSelectionAffordanceWidget(editor, commandService);
		editor.addContentWidget(this.widget);
		this._register({ dispose: () => editor.removeContentWidget(this.widget) });

		this.showScheduler = this._register(new RunOnceScheduler(() => {
			const selection = editor.getSelection();
			if (!selection || selection.isEmpty() || !editor.hasTextFocus()) {
				this.widget.setVisible(false);
				return;
			}
			this.widget.setVisible(true, selection.startLineNumber, selection.startColumn);
		}, 180));

		const schedule = () => {
			this.widget.setVisible(false);
			this.showScheduler.schedule();
		};

		this._register(editor.onDidChangeCursorSelection(() => schedule()));
		this._register(editor.onDidBlurEditorText(() => {
			this.showScheduler.cancel();
			this.widget.setVisible(false);
		}));
		this._register(editor.onDidFocusEditorText(() => schedule()));
		schedule();
	}
}

registerEditorContribution(
	DshSelectionAffordanceContribution.ID,
	DshSelectionAffordanceContribution,
	EditorContributionInstantiation.Eventually,
);
