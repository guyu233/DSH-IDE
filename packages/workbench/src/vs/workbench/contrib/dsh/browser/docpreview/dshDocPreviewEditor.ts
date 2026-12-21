/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { $, append, clearNode } from '../../../../../base/browser/dom.js';
import { mainWindow } from '../../../../../base/browser/window.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { FileAccess } from '../../../../../base/common/network.js';
import { DisposableStore } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { IEditorOptions } from '../../../../../platform/editor/common/editor.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { IEditorOpenContext } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { DshDocPreviewEditorInput } from './docPreviewEditorInput.js';
import { DSH_DOC_PREVIEW_EDITOR_ID, DSH_DOC_PREVIEW_RUNTIME } from './docPreviewIds.js';

interface IDocRuntimeHandle {
	dispose(): void;
}

interface IDocRuntimeHost {
	readonly container: HTMLElement;
	readonly data: Uint8Array;
	readonly fileName: string;
	readonly signal: AbortSignal;
	readonly readRelative?: (reference: string, signal: AbortSignal) => Promise<Uint8Array>;
	readonly convertOffice?: (signal: AbortSignal) => Promise<Uint8Array>;
	readonly interactive?: boolean;
}

interface IDocRuntimeModule {
	mount(host: IDocRuntimeHost): IDocRuntimeHandle;
}

// Mirrors `docPreviewOutDir` in build/next/docPreview.ts (outside `vs/workbench/` on purpose).
const RUNTIME_ROOT = 'docpreview/runtime';
const MAX_PREVIEW_BYTES = 64 * 1024 * 1024;

function base64ToBytes(base64: string): Uint8Array {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

/**
 * Native document preview editor: an EditorPane whose DOM hosts the lazily imported React runtime
 * directly (no iframe for PDF/Office/spreadsheets). Data comes from IFileService; Office conversion
 * goes through the DSH Host officeKit bridge.
 */
export class DshDocPreviewEditor extends EditorPane {

	static readonly ID = DSH_DOC_PREVIEW_EDITOR_ID;

	private container: HTMLElement | undefined;
	private status: HTMLElement | undefined;
	private readonly runtimeDisposables = this._register(new DisposableStore());
	private runtime: IDocRuntimeHandle | undefined;
	private controller: AbortController | undefined;
	private generation = 0;

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IFileService private readonly fileService: IFileService,
	) {
		super(DSH_DOC_PREVIEW_EDITOR_ID, group, telemetryService, themeService, storageService);
	}

	protected createEditor(parent: HTMLElement): void {
		this.container = append(parent, $('.dsh-docpreview-editor'));
		this.status = append(this.container, $('.dsh-docpreview-status'));
		this.status.setAttribute('role', 'status');
		this.status.textContent = localize('dshDocPreview.ready', "Loading document…");
	}

	private ensureRuntimeStyle(): void {
		if (mainWindow.document.head.querySelector('link[data-dsh-docpreview-style]') !== null) {
			return;
		}
		const link = mainWindow.document.createElement('link');
		link.rel = 'stylesheet';
		link.dataset.dshDocpreviewStyle = '';
		link.href = FileAccess.asBrowserUri(`${RUNTIME_ROOT}/runtime.css`).toString(true);
		mainWindow.document.head.append(link);
	}

	private showStatus(text: string, isError = false): void {
		if (this.status === undefined) {
			return;
		}
		clearNode(this.status);
		this.status.style.display = 'flex';
		this.status.setAttribute('role', isError ? 'alert' : 'status');
		this.status.textContent = text;
	}

	private hideStatus(): void {
		if (this.status !== undefined) {
			this.status.style.display = 'none';
			this.status.textContent = '';
		}
	}

	private disposeRuntime(): void {
		this.controller?.abort();
		this.controller = undefined;
		try {
			this.runtime?.dispose();
		} catch (error) {
			console.error('[dsh-docpreview] runtime dispose failed', error);
		}
		this.runtime = undefined;
		this.runtimeDisposables.clear();
		if (this.container !== undefined) {
			clearNode(this.container);
			this.status = append(this.container, $('.dsh-docpreview-status'));
			this.status.setAttribute('role', 'status');
			this.status.style.display = 'none';
		}
	}

	override async setInput(input: EditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		if (!(input instanceof DshDocPreviewEditorInput) || token.isCancellationRequested) {
			return;
		}
		this.disposeRuntime();
		const generation = ++this.generation;
		const controller = new AbortController();
		this.controller = controller;
		// Do not tie the runtime lifetime to the setInput token: the editor service cancels it
		// once the open gesture settles, while the preview must keep rendering. Cancellation
		// is observed only while this async setup runs; lifetime follows clearInput/dispose.
		this.showStatus(localize('dshDocPreview.loading', "Loading {0}…", input.getName()));
		try {
			const content = await this.fileService.readFile(input.resource, { limits: { size: MAX_PREVIEW_BYTES } }, token);
			if (generation !== this.generation || token.isCancellationRequested) {
				controller.abort();
				return;
			}
			const data = content.value.buffer;
			const module = await import(FileAccess.asBrowserUri(`${RUNTIME_ROOT}/${DSH_DOC_PREVIEW_RUNTIME[input.kind]}`).toString(true)) as IDocRuntimeModule;
			if (generation !== this.generation || token.isCancellationRequested || this.container === undefined) {
				return;
			}
			this.ensureRuntimeStyle();
			this.hideStatus();
			const hostContainer = append(this.container, $('.dsh-docpreview-runtime'));
			const host: IDocRuntimeHost = {
				container: hostContainer,
				data: new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength),
				fileName: input.getName(),
				signal: controller.signal,
				...this.buildRuntimeExtras(input, controller.signal),
			};
			this.runtime = module.mount(host);
		} catch (error) {
			if (generation === this.generation && !token.isCancellationRequested) {
				this.showStatus(error instanceof Error ? error.message : String(error), true);
			}
		}
	}

	private buildRuntimeExtras(input: DshDocPreviewEditorInput, signal: AbortSignal): Pick<IDocRuntimeHost, 'readRelative' | 'convertOffice' | 'interactive'> {
		if (input.kind === 'html') {
			const base = input.resource;
			return {
				readRelative: async (reference: string, inner: AbortSignal) => {
					const decoded = decodeURIComponent(reference);
					if (decoded.length === 0 || /^(?:[a-z][a-z\d+.-]*:|[/\\])/iu.test(decoded) || decoded.includes('\0') || decoded.includes('\\')) {
						throw new Error('HTML dependency must use a relative file path');
					}
					const parent = base.path.slice(0, base.path.lastIndexOf('/'));
					const target = base.with({ path: `${parent}/${decoded}` });
					const content = await this.fileService.readFile(target, { limits: { size: 4 * 1024 * 1024 } });
					if (inner.aborted) {
						throw new Error('aborted');
					}
					const bytes = content.value.buffer;
					return new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
				},
				interactive: true,
			};
		}
		if (input.kind === 'office') {
			const path = input.resource.scheme === 'file' ? input.resource.fsPath : input.resource.path;
			return {
				convertOffice: async (inner: AbortSignal) => {
					const response = await fetch('/dsh-ide/ide/office', {
						method: 'POST',
						credentials: 'same-origin',
						headers: { 'content-type': 'application/json', accept: 'application/json' },
						body: JSON.stringify({ action: 'render', path, priority: 'foreground' }),
						signal: inner,
					});
					const payload = await response.json().catch(() => undefined) as { ok?: boolean; pdf?: string; code?: string; message?: string } | undefined;
					if (!response.ok || payload?.ok !== true || typeof payload.pdf !== 'string') {
						throw new Error(payload?.message ?? `Office conversion failed (${response.status}).`);
					}
					return base64ToBytes(payload.pdf);
				},
			};
		}
		return {};
	}

	override clearInput(): void {
		this.disposeRuntime();
		super.clearInput();
	}

	override dispose(): void {
		this.disposeRuntime();
		super.dispose();
	}

	override layout(dimension: { width: number; height: number }): void {
		if (this.container !== undefined) {
			this.container.style.width = `${dimension.width}px`;
			this.container.style.height = `${dimension.height}px`;
		}
	}

	override focus(): void {
		super.focus();
		this.container?.querySelector<HTMLElement>('button, canvas, iframe, [tabindex]')?.focus();
	}
}
