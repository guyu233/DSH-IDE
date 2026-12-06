/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';

/**
 * In-memory proposed diffs from `ide.showDiff`.
 * Accept writes to disk; Reject discards. Never auto-apply on reopen.
 */
export interface IDshDiffProposal {
	readonly id: string;
	readonly pathLabel: string;
	readonly fileUri: URI;
	readonly modifiedUri: URI;
	readonly originalUri: URI;
	readonly modified: string;
	readonly title: string;
	readonly createdAt: number;
}

const proposals = new Map<string, IDshDiffProposal>();
const byFile = new Map<string, string>();

export function rememberDiffProposal(proposal: IDshDiffProposal): void {
	const previous = byFile.get(proposal.fileUri.toString());
	if (previous !== undefined) {
		proposals.delete(previous);
	}
	proposals.set(proposal.id, proposal);
	byFile.set(proposal.fileUri.toString(), proposal.id);
}

export function getDiffProposal(id: string): IDshDiffProposal | undefined {
	return proposals.get(id);
}

export function getDiffProposalForFile(fileUri: URI): IDshDiffProposal | undefined {
	const id = byFile.get(fileUri.toString());
	return id !== undefined ? proposals.get(id) : undefined;
}

export function listDiffProposals(): readonly IDshDiffProposal[] {
	return [...proposals.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function forgetDiffProposal(id: string): IDshDiffProposal | undefined {
	const proposal = proposals.get(id);
	if (proposal === undefined) {
		return undefined;
	}
	proposals.delete(id);
	if (byFile.get(proposal.fileUri.toString()) === id) {
		byFile.delete(proposal.fileUri.toString());
	}
	return proposal;
}
