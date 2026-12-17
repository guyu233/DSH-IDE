/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IViewsService } from '../../../../services/views/common/viewsService.js';
import { IDshConnectionService } from '../../../../services/dshConnection/common/dshConnection.js';
import {
	getDshClientBridge,
	IDshClientBridge,
	IDshFileReferenceRequest,
	IDshQuoteSummary,
	IDshReferenceInsert,
} from '../../../../services/dshSurface/common/dshClientBridge.js';
import { IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { IExplorerService } from '../../../files/browser/files.js';
import { IDshSelectionFacts } from '../capabilities/dshIdeContext.js';
import { revealDshProductChat } from '../hosts/dshChatHost.js';

export function pathBasename(path: string): string {
	const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
	return parts.at(-1) ?? path;
}

export function lineRangeLabel(startLine: number, endLine: number): string {
	return startLine === endLine ? `${startLine}` : `${startLine}-${endLine}`;
}

function firstLinePreview(text: string, max = 120): string {
	const line = text.trim().split(/\r?\n/, 1)[0] ?? '';
	if (line.length <= max) {
		return line.length > 0 ? line : text.slice(0, max);
	}
	return `${line.slice(0, max - 1)}…`;
}

function attachUnavailableMessage(
	api: IDshClientBridge | undefined,
	connection?: IDshConnectionService,
): string {
	// G9: offline / reconnect before “no session” — otherwise cold start looks identical.
	if (connection !== undefined && connection.state.phase !== 'live') {
		const detail = connection.state.message?.trim();
		return detail && detail.length > 0
			? `DSH 连接未就绪（${detail}）。稍后再试 Add to DSH。`
			: 'DSH 连接未就绪（离线或重连中）。稍后再试 Add to DSH。';
	}
	if (api === undefined) {
		return 'DSH 面板还没有加载完成，先打开 Conversation（Ctrl/Cmd+L）再试。';
	}
	// Eager workspace face only (IDE-DEF-05): Cordis apply never installed the Chip bridge.
	if (typeof api.attachSelection !== 'function' && typeof api.addFileReference !== 'function' && typeof api.addReferences !== 'function') {
		return 'dsh-ide 客户端桥未激活（仅有 workspace face）。请在插件页对 dsh-ide 点「重试本页面同步」，或重启 Desktop 后再开 IDE。';
	}
	const blocker = typeof api.getAttachBlocker === 'function' ? api.getAttachBlocker() : undefined;
	switch (blocker) {
		case 'no-session':
			return '当前没有可编辑的会话：请先在 Conversation 新建或打开一个会话，再添加引用。';
		case 'busy':
			return '会话正在发送或提交中，请等本轮结束后再点 Add to DSH。';
		case 'claimed':
			return '输入框处于 / 命令模式：先删掉命令 chip（或清空命令），再添加选区。';
		case 'blocked':
			return '输入框当前不可编辑（例如未选模型或会话已锁定），请先恢复可编辑状态。';
		case 'chip-failed':
			return '文件引用插入失败：请确认 Conversation 已打开且 Composer 可编辑。';
		case 'quote-failed':
			return '选区 Quote 插入失败：请确认输入框处于普通输入态（非 / 命令）。';
		default:
			break;
	}
	if (typeof api.canAttachReferences === 'function' && !api.canAttachReferences()) {
		return '当前没有可编辑的会话：请先在 Conversation 新建或打开一个会话，再添加引用。';
	}
	return '无法插入到输入框：请确认已打开会话，且 Composer 可编辑。';
}

/**
 * Services an attach path needs, resolved **before** the first `await`.
 *
 * `ServicesAccessor` is only valid synchronously; passing it into an async
 * attach after a reveal/await is a latent dispose bug (the lint rule
 * `code-no-accessor-after-await` flags exactly that). Callers resolve this bag
 * at the top of their `run(accessor)` and hand it around instead.
 */
export interface IDshAttachServices {
	readonly notificationService: INotificationService;
	readonly viewsService: IViewsService;
	readonly dshSurface: IDshSurfaceService;
	readonly connection: IDshConnectionService;
}

export function resolveAttachServices(accessor: ServicesAccessor): IDshAttachServices {
	return {
		notificationService: accessor.get(INotificationService),
		viewsService: accessor.get(IViewsService),
		dshSurface: accessor.get(IDshSurfaceService),
		connection: accessor.get(IDshConnectionService),
	};
}

async function waitForAttachReady(api: IDshClientBridge, timeoutMs = 5000): Promise<boolean> {
	if (typeof api.ensureAttachReady === 'function') {
		return api.ensureAttachReady({ timeoutMs });
	}
	if (typeof api.canAttachReferences === 'function') {
		const deadline = Date.now() + timeoutMs;
		while (Date.now() < deadline) {
			if (api.canAttachReferences()) {
				return true;
			}
			await new Promise(resolve => setTimeout(resolve, 50));
		}
		return api.canAttachReferences();
	}
	return typeof api.addFileReference === 'function' || typeof api.addReferences === 'function';
}

async function revealComposer(services: IDshAttachServices): Promise<IDshClientBridge | undefined> {
	await revealDshProductChat(services.viewsService, services.dshSurface, true);
	const api = getDshClientBridge();
	if (api === undefined) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return undefined;
	}
	const ready = await waitForAttachReady(api, 5000);
	if (!ready) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return undefined;
	}
	return api;
}

/**
 * Insert DSH Reference Chips (Lexical decorator pills) into the open session
 * composer — same path as Desktop「添加到对话」.
 */
export async function attachReferencesIntoDsh(
	services: IDshAttachServices,
	references: readonly IDshReferenceInsert[],
): Promise<boolean> {
	const api = await revealComposer(services);
	if (api === undefined || typeof api.addReferences !== 'function') {
		return false;
	}
	if (!api.addReferences(references)) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	return true;
}

/** Build + insert one file/folder Reference Chip (optional line range in the label). */
export async function attachFileReferenceIntoDsh(
	services: IDshAttachServices,
	request: IDshFileReferenceRequest,
): Promise<boolean> {
	const api = await revealComposer(services);
	if (api === undefined || typeof api.addFileReference !== 'function') {
		return false;
	}
	if (!api.addFileReference(request)) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	return true;
}

/** Insert a QuoteNode carrying selection text (optional compact summary). */
export async function attachQuoteIntoDsh(
	services: IDshAttachServices,
	text: string,
	summary?: IDshQuoteSummary,
): Promise<boolean> {
	const api = await revealComposer(services);
	if (api === undefined || typeof api.insertQuote !== 'function') {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	if (!api.insertQuote(text, summary)) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	return true;
}

type IDshAtomicAttachRequest = IDshFileReferenceRequest & {
	readonly text?: string;
	readonly summary?: IDshQuoteSummary;
};

/**
 * Shared atomic Chip+Quote path (G2 / selection): phase gate, busy retry, queueAttach, undo on Host.
 * Callers must already hold a ready bridge from {@link revealComposer}.
 */
async function tryAtomicAttachSelection(
	services: IDshAttachServices,
	api: IDshClientBridge,
	request: IDshAtomicAttachRequest,
): Promise<boolean> {
	if (typeof api.attachSelection === 'function') {
		// Busy (sending) often clears within a beat after a finished turn / goal tick.
		let ok = api.attachSelection(request);
		if (!ok && typeof api.getAttachBlocker === 'function' && api.getAttachBlocker() === 'busy') {
			for (let i = 0; i < 20 && !ok; i++) {
				await new Promise(resolve => setTimeout(resolve, 50));
				ok = api.attachSelection(request);
			}
		}
		if (!ok) {
			const blocker = typeof api.getAttachBlocker === 'function' ? api.getAttachBlocker() : undefined;
			// G1: claimed queues until the user clears the / chip; busy queues until the turn ends.
			if ((blocker === 'busy' || blocker === 'claimed') && typeof api.queueAttach === 'function' && api.queueAttach(request)) {
				services.notificationService.info(
					blocker === 'claimed'
						? 'Add to DSH：输入框在 / 命令态，已排队；删掉命令 chip 后自动插入。'
						: 'Add to DSH：本轮进行中，已排队，结束后自动插入。',
				);
				return false;
			}
			services.notificationService.warn(attachUnavailableMessage(api, services.connection));
			return false;
		}
		return true;
	}
	// Legacy bridge: sequential chip then quote (pre-atomic Host).
	if (typeof api.addFileReference !== 'function' || !api.addFileReference({
		path: request.path,
		kind: request.kind ?? 'file',
		lineStart: request.lineStart,
		lineEnd: request.lineEnd,
		label: request.label,
	})) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	const text = typeof request.text === 'string' ? request.text : '';
	if (text.trim().length === 0) {
		return true;
	}
	if (typeof api.insertQuote !== 'function' || !api.insertQuote(text, request.summary)) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	return true;
}

/**
 * DSH-native selection attach: Reference Chip (file + `#L` + label) + Quote (exact text).
 * Prefers Host `attachSelection` (atomic phase gate + undo on Quote failure).
 * Ready wait happens once up front so chip+quote do not race cold start twice.
 */
export async function attachSelectionIntoDsh(
	services: IDshAttachServices,
	facts: Pick<IDshSelectionFacts, 'path' | 'startLine' | 'endLine' | 'text'>,
): Promise<boolean> {
	const api = await revealComposer(services);
	if (api === undefined) {
		return false;
	}
	const range = lineRangeLabel(facts.startLine, facts.endLine);
	const base = pathBasename(facts.path);
	const summary: IDshQuoteSummary = {
		label: `${base} (${range})`,
		title: facts.path,
		detail: `L${range}`,
		body: firstLinePreview(facts.text),
	};
	return tryAtomicAttachSelection(services, api, {
		path: facts.path,
		kind: 'file',
		lineStart: facts.startLine,
		lineEnd: facts.endLine,
		text: facts.text,
		summary,
	});
}

/**
 * Attach Diagnostics / Diff / Terminal as Quote (+ optional file Chip).
 * G2: with a file path, uses the same atomic `attachSelection` path as selection
 * (phase gate + undo) so a failed Quote cannot leave an orphan Chip.
 * Quote-only payloads (Diff / Terminal) stay phase-gated via `insertQuote`.
 */
export async function attachNamedQuoteIntoDsh(
	services: IDshAttachServices,
	text: string,
	summary: IDshQuoteSummary,
	file?: IDshFileReferenceRequest,
): Promise<boolean> {
	const api = await revealComposer(services);
	if (api === undefined) {
		return false;
	}
	if (file !== undefined && typeof file.path === 'string' && file.path.trim().length > 0) {
		return tryAtomicAttachSelection(services, api, {
			path: file.path,
			kind: file.kind ?? 'file',
			lineStart: file.lineStart,
			lineEnd: file.lineEnd,
			label: file.label,
			text,
			summary,
		});
	}
	// Quote-only: no chip to orphan; Host insertQuote refuses non-plain phase.
	if (typeof api.insertQuote !== 'function' || !api.insertQuote(text, summary)) {
		services.notificationService.warn(attachUnavailableMessage(api, services.connection));
		return false;
	}
	return true;
}

/** Resolve a resource URI from explorer/editor menu args or explorer selection. */
export function resourceUriFromArgs(accessor: ServicesAccessor, ...args: unknown[]): URI | undefined {
	for (const arg of args) {
		if (URI.isUri(arg)) {
			return arg;
		}
		if (arg && typeof arg === 'object') {
			const resource = (arg as { resource?: unknown }).resource;
			if (URI.isUri(resource)) {
				return resource;
			}
		}
	}
	const selected = accessor.get(IExplorerService).getContext(true);
	return selected[0]?.resource;
}
