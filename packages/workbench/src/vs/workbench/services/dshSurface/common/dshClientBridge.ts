/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Shape of `window.__DSH_IDE__` installed by `packages/host/catalog/client.js`.
 * Lives in services (not contrib) so Surface + product hosts share one type.
 */
export type DshEditorAiKind = 'tab' | 'inlineEdit';

export interface IDshEditorModelRef {
	readonly provider: string;
	readonly model: string;
	readonly effort?: string;
	readonly sessionId?: string;
	/** `settings` = persisted DSH-IDE slot; `catalog-default` = first catalog model + min effort. */
	readonly source: 'settings' | 'catalog-default' | 'session' | 'catalog-fallback';
}

export interface IDshCompleteRequest {
	readonly system?: string;
	readonly user: string;
	readonly maxTokens?: number;
	readonly stop?: readonly string[];
	readonly temperature?: number;
	readonly signal?: AbortSignal;
	/** Accumulated text so far (not a raw delta chunk). */
	readonly onDelta?: (text: string) => void;
	/** When the stream is aborted after some text, return that partial instead of throwing. */
	readonly acceptPartialOnAbort?: boolean;
	/**
	 * Which DSH-IDE editor-AI model slot to use.
	 * `tab` = Tab completions; `inlineEdit` = the general single-shot generation
	 * slot (Fix etc.; the wire/storage key keeps its historical name).
	 */
	readonly kind?: DshEditorAiKind;
}

export interface IDshCompleteResult {
	readonly text: string;
	readonly model: IDshEditorModelRef;
}

/** Mirrors DSH `ReferenceInsert` for composer Reference Chips. */
export interface IDshReferenceInsert {
	readonly source?: string;
	readonly ref: string;
	readonly label: string;
	readonly appearance?: 'file' | 'folder' | 'session';
	readonly clipboardText?: string;
}

export interface IDshFileReferenceRequest {
	readonly path: string;
	readonly kind?: 'file' | 'folder' | 'directory';
	readonly label?: string;
	readonly lineStart?: number;
	readonly lineEnd?: number;
}

export interface IDshQuoteSummary {
	readonly label: string;
	readonly title: string;
	readonly detail?: string;
	readonly body: string;
}

export interface IDshClientBridge {
	compose(text: string): boolean;
	/**
	 * Write into the visible composer and click Send (full agent turn).
	 * Prefer {@link complete} for editor Tab / inline edit / terminal generate.
	 */
	composeAndSubmit?(text: string): boolean;
	/**
	 * Insert DSH Reference Chips via `conversation.input.addReferences`
	 * (same path as Desktop「添加到对话」 / `@` file picks).
	 */
	addReferences?(references: readonly IDshReferenceInsert[]): boolean;
	/** Build and insert one file/folder chip (optional line range in label + `#L` mention). */
	addFileReference?(request: IDshFileReferenceRequest): boolean;
	/**
	 * Atomic Chip (+ `#L`) + Quote for a selection.
	 * Refuses when phase ≠ plain (would leave an orphan chip); undoes chip if Quote fails.
	 */
	attachSelection?(request: IDshFileReferenceRequest & {
		readonly text?: string;
		readonly summary?: IDshQuoteSummary;
	}): boolean;
	/**
	 * Why Chip/Quote cannot land: `no-session` | `busy` | `claimed` | `blocked` |
	 * `chip-failed` | `quote-failed` | `bad-request`, or null when clear.
	 */
	getAttachBlocker?(): string | null;
	/**
	 * Queue a selection attach for the next editable window (busy / ongoing turn).
	 * The Host applies it as soon as the composer returns to `plain`; one slot.
	 * @returns whether the request was accepted for later.
	 */
	queueAttach?(request: IDshFileReferenceRequest & {
		readonly text?: string;
		readonly summary?: IDshQuoteSummary;
	}): boolean;
	/** Snapshot of the queued attach (undefined when nothing is waiting). */
	getQueuedAttach?(): { readonly path: string; readonly queuedAt: number } | undefined;
	/** Insert a QuoteNode carrying selection text (optional compact summary). */
	insertQuote?(text: string, summary?: IDshQuoteSummary): boolean;
	/** Whether the open session composer can accept chips/quotes right now. */
	canAttachReferences?(): boolean;
	/**
	 * Wait for (and if needed open/create) an editable Session so chips/quotes
	 * can land after Conversation cold-start.
	 */
	ensureAttachReady?(options?: { readonly timeoutMs?: number }): Promise<boolean>;
	/**
	 * One-shot completion via Cordis `ctx.llm.stream` (no tools).
	 * Model comes from DSH-IDE settings slots (`kind`) or first catalog model.
	 */
	complete?(request: IDshCompleteRequest): Promise<IDshCompleteResult>;
	/** Last resolved editor-AI route, or null. */
	getEditorModel?(): IDshEditorModelRef | null;
	/**
	 * Live short editor facts over the W3 bridge bus (`dsh.ide.getEditorContext`).
	 * Async since W3 (Q58): the value carries {status:'ok'|'no-document', ...}.
	 */
	getEditorContext?(): Promise<{
		readonly status?: 'ok' | 'no-document';
		readonly activeFile?: string;
		readonly cursor?: { readonly line: number; readonly column: number };
		readonly selection?: {
			readonly startLine: number;
			readonly startColumn: number;
			readonly endLine: number;
			readonly endColumn: number;
		};
		readonly openEditors: readonly string[];
		readonly folders: readonly { readonly name: string; readonly path: string }[];
	} | null>;
	focus(): boolean;
	/** folders[0] path, or '' / null to clear when the IDE has no folder open. */
	setWorkspace(path: string | null): boolean;
	getWorkspace?(): string | null;
	/** W3 bridge bus main entry: clientRequestSchema → serverResponse (Promise). */
	request?(method: string, payload?: unknown, options?: { readonly timeoutMs?: number; readonly signal?: AbortSignal }): Promise<{ readonly ok: boolean; readonly value?: unknown; readonly error?: { readonly code: string; readonly message: string; readonly details: Record<string, unknown> } }>;
	/** Human-UI: run a workbench command over the bridge bus (async reply). */
	runCommand?(id: string, ...args: unknown[]): Promise<unknown>;
	/** Whether the workbench has registered this command id (bus request dsh.ide.hasCommand). */
	hasCommand?(id: string): Promise<boolean>;
}

export function getDshClientBridge(): IDshClientBridge | undefined {
	const api = (globalThis as { __DSH_IDE__?: IDshClientBridge }).__DSH_IDE__;
	if (api === undefined || typeof api.focus !== 'function') {
		return undefined;
	}
	return api;
}

/** Require a live compose-capable bridge or throw a user-facing message. */
export function requireDshClientBridge(): IDshClientBridge {
	const api = getDshClientBridge();
	if (api === undefined || typeof api.compose !== 'function') {
		throw new Error('DSH 面板还没有加载完成，等一下再试。');
	}
	return api;
}
