/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Conversation surface DnD owner (wave 3 / M5).
 *
 * The IDE MIME DnD adapter (migrated from `packages/host/catalog/src/50-face-dnd.ts`)
 * is installed HERE, by the Workbench conversation surface, so it is disposed
 * with the surface and lives beside the Workbench MIME producers.
 *
 * - Desktop DSH: the Host catalog keeps installing the same adapter (embedded
 *   build-time copy) because the Workbench conversation surface is absent there.
 * - DSH-IDE: the catalog skips its own install (`isEmbeddedInDshIde()`), so only
 *   this one capture-phase listener pair exists — no duplicate chips.
 * - The `dsh.ide.statPath` probe runs in-process through `ICommandService`
 *   (no extra bus round-trip); chip insertion still uses the unchanged C4
 *   bridge DTO (`addFileReference` / `getAttachBlocker` / `queueAttach`).
 */

import { Disposable } from '../../../../base/common/lifecycle.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../workbench/common/contributions.js';
import { ICommandService } from '../../../../platform/commands/common/commands.js';
import { getDshClientBridge } from '../../../../workbench/services/dshSurface/common/dshClientBridge.js';
import { installIdeMimeDropAdapter, type IDshDndBridge } from './ideMimeDnd.js';

const STAT_PATH_COMMAND_ID = 'dsh.ide.statPath';

interface IDshDndCommandResult {
	readonly ok: boolean;
	readonly value?: unknown;
	readonly error?: { readonly code: string; readonly message: string; readonly details: Record<string, unknown> };
}

/** Currently installed surface-owned adapter disposer (wave 3 lifecycle). */
let activeDispose: (() => void) | undefined;

/**
 * Dispose the conversation surface's DnD adapter, if installed. Idempotent;
 * called by the assembly service on `disposeSurface('conversation')` and
 * before a fresh install so remounts never stack capture-phase listeners.
 */
export function disposeConversationDnd(): void {
	const dispose = activeDispose;
	activeDispose = undefined;
	dispose?.();
}

export function installConversationDnd(commandService: ICommandService): () => void {
	disposeConversationDnd();
	const api: IDshDndBridge = {
		addFileReference: (request) => getDshClientBridge()?.addFileReference?.(request) ?? false,
		getAttachBlocker: () => getDshClientBridge()?.getAttachBlocker?.() ?? null,
		queueAttach: (request) => getDshClientBridge()?.queueAttach?.(request) ?? false,
		request: (method, payload) => requestDnd(commandService, method, payload),
	};
	const dispose = installIdeMimeDropAdapter(api);
	activeDispose = dispose;
	return () => {
		if (activeDispose === dispose) {
			activeDispose = undefined;
		}
		dispose();
	};
}

async function requestDnd(commandService: ICommandService, method: string, payload?: unknown): Promise<IDshDndCommandResult> {
	if (method === STAT_PATH_COMMAND_ID) {
		// Workbench-internal DnD probe: module-local ICommandService, not C2.
		const args = (payload as { args?: unknown[] } | undefined)?.args?.[0];
		try {
			const value = await commandService.executeCommand(STAT_PATH_COMMAND_ID, args);
			return { ok: true, value };
		} catch (error) {
			return {
				ok: false,
				error: {
					code: 'internal',
					message: error instanceof Error ? error.message : String(error),
					details: { phase: 'execute', retryable: false, commandId: STAT_PATH_COMMAND_ID },
				},
			};
		}
	}
	const bridge = getDshClientBridge();
	if (bridge?.request === undefined) {
		return { ok: false, error: { code: 'surface-unavailable', message: 'DSH bridge is not available', details: { phase: 'dispatch', retryable: false, commandId: null } } };
	}
	return bridge.request(method, payload) as Promise<IDshDndCommandResult>;
}

export class DshConversationDndContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshConversationDnd';

	constructor(
		@ICommandService commandService: ICommandService,
	) {
		super();
		const dispose = installConversationDnd(commandService);
		this._register({ dispose });
	}
}

registerWorkbenchContribution2(DshConversationDndContribution.ID, DshConversationDndContribution, WorkbenchPhase.AfterRestored);
