/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { IQuickInputService } from '../../../../../platform/quickinput/common/quickInput.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IEditorService } from '../../../../services/editor/common/editorService.js';
import { ITextFileService } from '../../../../services/textfile/common/textfiles.js';
import { EditorResourceAccessor, SideBySideEditor } from '../../../../common/editor.js';
import {
	forgetDiffProposal,
	getDiffProposal,
	getDiffProposalForFile,
	IDshDiffProposal,
	listDiffProposals,
} from '../capabilities/dshDiffProposals.js';

async function pickProposal(accessor: ServicesAccessor): Promise<IDshDiffProposal | undefined> {
	const listed = listDiffProposals();
	if (listed.length === 0) {
		accessor.get(INotificationService).info('没有待审的 IDE 提案 Diff。先让模型调用 ide.showDiff。');
		return undefined;
	}

	const editorService = accessor.get(IEditorService);
	const active = EditorResourceAccessor.getCanonicalUri(editorService.activeEditor, {
		supportSideBySide: SideBySideEditor.SECONDARY,
	}) ?? EditorResourceAccessor.getCanonicalUri(editorService.activeEditor, {
		supportSideBySide: SideBySideEditor.PRIMARY,
	});
	if (active !== undefined) {
		const matched = getDiffProposalForFile(active)
			?? listed.find(p =>
				p.modifiedUri.toString() === active.toString()
				|| p.fileUri.toString() === active.toString());
		if (matched !== undefined) {
			return matched;
		}
	}

	if (listed.length === 1) {
		return listed[0];
	}

	const picked = await accessor.get(IQuickInputService).pick(
		listed.map(p => ({
			label: p.pathLabel,
			description: p.title,
			proposalId: p.id,
		})),
		{ placeHolder: '选择要处理的提案 Diff' },
	);
	if (picked === undefined) {
		return undefined;
	}
	return getDiffProposal((picked as { proposalId: string }).proposalId);
}

async function closeProposalEditors(editorService: IEditorService, proposal: IDshDiffProposal): Promise<void> {
	// Only close virtual dsh-ide-diff sides — never the live workspace file used as original.
	const targets = new Set<string>([proposal.modifiedUri.toString()]);
	if (proposal.originalUri.scheme === proposal.modifiedUri.scheme) {
		targets.add(proposal.originalUri.toString());
	}
	for (const pane of editorService.visibleEditorPanes) {
		const primary = EditorResourceAccessor.getCanonicalUri(pane.input, { supportSideBySide: SideBySideEditor.PRIMARY });
		const secondary = EditorResourceAccessor.getCanonicalUri(pane.input, { supportSideBySide: SideBySideEditor.SECONDARY });
		const hitsVirtual =
			(primary !== undefined && targets.has(primary.toString()))
			|| (secondary !== undefined && targets.has(secondary.toString()));
		if (hitsVirtual) {
			await editorService.closeEditor({ editor: pane.input, groupId: pane.group.id });
		}
	}
}

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.acceptProposedDiff',
			title: { value: 'Accept Proposed Diff', original: '接受提案 Diff（写入磁盘）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const textFileService = accessor.get(ITextFileService);
		const editorService = accessor.get(IEditorService);
		const proposal = await pickProposal(accessor);
		if (proposal === undefined) {
			return;
		}
		await textFileService.write(proposal.fileUri, proposal.modified, { encoding: 'utf8' });
		forgetDiffProposal(proposal.id);
		await closeProposalEditors(editorService, proposal);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.rejectProposedDiff',
			title: { value: 'Reject Proposed Diff', original: '拒绝提案 Diff（不写盘）' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const editorService = accessor.get(IEditorService);
		const proposal = await pickProposal(accessor);
		if (proposal === undefined) {
			return;
		}
		forgetDiffProposal(proposal.id);
		await closeProposalEditors(editorService, proposal);
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: 'dsh.listProposedDiffs',
			title: { value: 'List Proposed Diffs', original: '列出待审提案 Diff' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const listed = listDiffProposals();
		if (listed.length === 0) {
			accessor.get(INotificationService).info('当前没有待审提案 Diff。');
			return;
		}
		await accessor.get(IQuickInputService).pick(
			listed.map(p => ({
				label: p.pathLabel,
				description: new Date(p.createdAt).toLocaleString(),
				detail: p.title,
			})),
			{ placeHolder: `${listed.length} pending proposal(s) — use Accept/Reject to apply` },
		);
	}
});
