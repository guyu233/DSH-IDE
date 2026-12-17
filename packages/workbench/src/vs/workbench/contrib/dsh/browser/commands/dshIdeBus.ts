/*--------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * W3 桥总线 · workbench 半执行器（Q43/Q44/Q57, 08 §2.3）。
 *
 * Host 的 /dsh-ide/ide/bus 路由把 clientRequestSchema 信封经既有 inbox
 * (capability 'ide.bus') 送来：args = { rpcId, method, payload }。
 * 这里按 method=workbench 命令 id 直传（全透传）：CommandsRegistry.getCommand(method)
 * -> ICommandService.executeCommand(method, ...payload.args) -> {ok:true,value}|{ok:false,error}。
 *
 * 信封结构按 dsh/client/connection/src/rpc.ts 的 ClientRequest/ServerResponse 类型
 * 结构构造——renderer 侧无 zod，不复制 schema 定义（08 §2.2）。
 */

import { CommandsRegistry, ICommandService } from '../../../../../platform/commands/common/commands.js';

/** Capability name the Host uses on the existing inbox channel for bus requests. */
export const DSH_IDE_BUS_CAPABILITY = 'ide.bus';

/** Structural twin of the DSH Connection failure (rpcErrorSchema shape). */
export interface IDshBusError {
	readonly code: string;
	readonly message: string;
	readonly details: Record<string, unknown>;
}

/** Structural twin of the DSH Connection result (rpcResultSchema shape). */
export type IDshBusResult<T = unknown> =
	| { readonly ok: true; readonly value: T }
	| { readonly ok: false; readonly error: IDshBusError };

/** One bus job as delivered through the inbox capability 'ide.bus'. */
export interface IDshBusJobArgs {
	readonly rpcId?: unknown;
	readonly method?: unknown;
	readonly payload?: unknown;
}

export function dshBusError(code: string, message: string, details: Record<string, unknown> = {}): IDshBusResult<never> {
	return {
		ok: false,
		error: {
			code,
			message,
			details: { phase: 'dispatch', retryable: false, commandId: null, ...details },
		},
	};
}

/**
 * Normalize the bus payload: by bus-level convention payload = { args: unknown[] }.
 * Per-command argument shapes stay the handler's own business.
 */
export function normalizeDshBusPayload(payload: unknown): { readonly args: unknown[] } | { readonly error: IDshBusResult<never> } {
	if (payload === undefined || payload === null) {
		return { args: [] };
	}
	if (typeof payload !== 'object' || Array.isArray(payload)) {
		return { error: dshBusError('invalid-payload', 'bus payload must be an object with an args array') };
	}
	const args = (payload as { args?: unknown }).args;
	if (args === undefined) {
		return { args: [] };
	}
	if (!Array.isArray(args)) {
		return { error: dshBusError('invalid-payload', 'bus payload.args must be an array') };
	}
	return { args };
}

/**
 * Execute one bus command by id — all-transparent, no whitelist.
 * Never throws: every failure becomes an ok:false result with a frozen code.
 */
export async function executeDshBusCommand(commandService: ICommandService, method: string, payload: unknown): Promise<IDshBusResult> {
	if (typeof method !== 'string' || method.trim().length === 0) {
		return dshBusError('invalid-payload', 'bus method (workbench command id) must be a non-empty string', { phase: 'validate' });
	}
	const normalized = normalizeDshBusPayload(payload);
	if ('error' in normalized) {
		return normalized.error;
	}
	if (CommandsRegistry.getCommand(method) === undefined) {
		return dshBusError('unknown-command', 'command not found: ' + method, { commandId: method });
	}
	try {
		const value = await commandService.executeCommand(method, ...normalized.args);
		// The envelope travels as JSON (HTTP response). A command may return a
		// live service object with cycles (e.g. workbench.action.openSettings):
		// answer a structured error instead of letting JSON.stringify blow up
		// the whole capability report upstream.
		try {
			if (value !== undefined && JSON.stringify(value) === undefined) {
				return dshBusError('handler-threw', 'command returned a non-JSON-serializable value', { phase: 'execute', commandId: method });
			}
		} catch {
			return dshBusError('handler-threw', 'command returned a non-JSON-serializable value', { phase: 'execute', commandId: method });
		}
		return { ok: true, value: value === undefined ? null : value };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return dshBusError('handler-threw', message, { phase: 'execute', commandId: method });
	}
}
