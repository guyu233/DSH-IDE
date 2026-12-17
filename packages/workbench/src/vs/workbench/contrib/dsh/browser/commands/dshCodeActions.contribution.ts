/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { Range } from '../../../../../editor/common/core/range.js';
import { Selection } from '../../../../../editor/common/core/selection.js';
import { CodeActionContext, CodeActionList, CodeActionProvider, Command } from '../../../../../editor/common/languages.js';
import { ITextModel } from '../../../../../editor/common/model.js';
import { ILanguageFeaturesService } from '../../../../../editor/common/services/languageFeatures.js';
import { localize } from '../../../../../nls.js';
import { IMarkerService, MarkerSeverity } from '../../../../../platform/markers/common/markers.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';

const FIX_COMMAND_ID = 'dsh.fixWithSession';

/**
 * Lightbulb / Quick Fix entry that routes to the open DSH session (temp model path).
 */
class DshFixCodeActionProvider implements CodeActionProvider {
	readonly providedCodeActionKinds = ['quickfix.dsh'];

	constructor(
		private readonly markerService: IMarkerService,
	) { }

	provideCodeActions(
		model: ITextModel,
		range: Range | Selection,
		_context: CodeActionContext,
		_token: CancellationToken,
	): CodeActionList | undefined {
		const markers = this.markerService.read({ resource: model.uri }).filter(m =>
			(m.severity === MarkerSeverity.Error || m.severity === MarkerSeverity.Warning)
			&& Range.areIntersectingOrTouching(range, {
				startLineNumber: m.startLineNumber,
				startColumn: m.startColumn,
				endLineNumber: m.endLineNumber,
				endColumn: m.endColumn,
			})
		);
		if (markers.length === 0) {
			return undefined;
		}

		const command: Command = {
			id: FIX_COMMAND_ID,
			title: localize('dsh.fixCodeAction', 'Fix with DSH'),
		};
		return {
			actions: [{
				title: command.title,
				kind: 'quickfix.dsh',
				command,
				isPreferred: false,
				isAI: true,
			}],
			dispose() { /* no-op */ },
		};
	}
}

class DshCodeActionsContribution extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.dsh.codeActions';

	constructor(
		@ILanguageFeaturesService languageFeaturesService: ILanguageFeaturesService,
		@IMarkerService markerService: IMarkerService,
	) {
		super();
		this._register(languageFeaturesService.codeActionProvider.register('*', new DshFixCodeActionProvider(markerService)));
	}
}

registerWorkbenchContribution2(DshCodeActionsContribution.ID, DshCodeActionsContribution, WorkbenchPhase.AfterRestored);
