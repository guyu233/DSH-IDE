/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import '../media/dshSettingsEditor.css';

import { $, append, clearNode } from '../../../../../base/browser/dom.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { DisposableStore, MutableDisposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { IEditorOptions } from '../../../../../platform/editor/common/editor.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { IEditorOpenContext } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { DshSurfaceStatus, IDshSurfaceService } from '../../../../services/dshSurface/common/dshSurface.js';
import { DSH_SETTINGS_EDITOR_ID } from './dshSettingsIds.js';
import {
	adoptSettingsPortal,
	clearSettingsAdoptionMark,
	DSH_SETTINGS_CLOSED_EVENT,
	findSettingsModal,
	installSettingsEditorHost,
	isSettingsAdoptedIntoEditor,
	requestCloseHostSettings,
	requestOpenHostSettings,
} from './dshSettingsHost.js';
import { mainWindow } from '../../../../../base/browser/window.js';

/**
 * PortalHost for DSH Settings — the only workbench surface that *displays* settings.
 *
 * Runtime (ModuleLoader / Cordis / React) is owned by `IDshSurfaceService`.
 * This editor publishes `__DSH_IDE_SETTINGS_HOST__` so Host SettingsRoot portals
 * the panel here directly (no body mount + adopt dance).
 */
export class DshSettingsEditor extends EditorPane {

	static readonly ID = DSH_SETTINGS_EDITOR_ID;

	private container: HTMLElement | undefined;
	private host: HTMLElement | undefined;
	private placeholder: HTMLElement | undefined;
	private readonly openLoop = this._register(new MutableDisposable());
	private readonly portalWatch = this._register(new MutableDisposable());
	private readonly hostInstall = this._register(new MutableDisposable());
	private closingFromEditor = false;

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IDshSurfaceService private readonly dshSurfaceService: IDshSurfaceService,
	) {
		super(DshSettingsEditor.ID, group, telemetryService, themeService, storageService);
	}

	protected createEditor(parent: HTMLElement): void {
		this.container = append(parent, $('.dsh-settings-editor'));
		this.host = append(this.container, $('.dsh-settings-editor-host'));
		this.placeholder = append(this.container, $('.dsh-settings-editor-placeholder'));
		this.placeholder.textContent = localize('dshSettings.waiting', "Opening DSH Settings...");
	}

	override async setInput(input: EditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		if (token.isCancellationRequested) {
			return;
		}
		this.closingFromEditor = false;
		this.showPlaceholder(localize('dshSettings.waiting', "Opening DSH Settings..."));
		await this.dshSurfaceService.ensureBooted();
		if (token.isCancellationRequested) {
			return;
		}
		this.startHosting();
	}

	override clearInput(): void {
		this.stopHosting(true);
		super.clearInput();
	}

	override setEditorVisible(visible: boolean): void {
		super.setEditorVisible(visible);
		if (!visible) {
			// IDE-DEF-29: hiding the editor must release the Host settings portal
			// host as well. Clearing only the open loop left
			// `__DSH_IDE_SETTINGS_HOST__` / `data-dsh-portal-adopted` installed on a
			// hidden tab, so a later Host `settings.open` adopted the modal into an
			// invisible container. Stop hosting completely; the Host modal closes
			// through the existing request-close path.
			this.stopHosting(true);
		} else if (this.input) {
			this.closingFromEditor = false;
			this.startHosting();
		}
	}

	layout(dimension: { width: number; height: number }): void {
		if (this.container) {
			this.container.style.width = `${dimension.width}px`;
			this.container.style.height = `${dimension.height}px`;
		}
		if (this.host) {
			this.host.style.width = `${dimension.width}px`;
			this.host.style.height = `${dimension.height}px`;
		}
	}

	override focus(): void {
		const modal = findSettingsModal();
		if (modal && this.host?.contains(modal)) {
			modal.focus();
			return;
		}
		this.host?.focus();
	}

	private startHosting(): void {
		const host = this.host;
		if (!host) {
			return;
		}

		this.openLoop.clear();
		this.portalWatch.clear();
		this.hostInstall.value = { dispose: installSettingsEditorHost(host, this.dshSurfaceService) };

		const store = new DisposableStore();
		this.openLoop.value = store;

		store.add(this.dshSurfaceService.onDidChangeState(() => this.tryOpenAndAdopt()));
		store.add(this.dshSurfaceService.onDidChangeBlocks(() => this.tryOpenAndAdopt()));

		this.tryOpenAndAdopt();
	}

	private stopHosting(closeHost: boolean): void {
		this.openLoop.clear();
		this.portalWatch.clear();
		this.hostInstall.clear();
		if (closeHost && findSettingsModal() && isSettingsAdoptedIntoEditor(this.dshSurfaceService)) {
			this.closingFromEditor = true;
			requestCloseHostSettings();
		}
		clearSettingsAdoptionMark(this.host, this.dshSurfaceService);
		this.showPlaceholder(localize('dshSettings.closed', "DSH Settings closed."));
	}

	private tryOpenAndAdopt(): void {
		if (!this.host || this.closingFromEditor) {
			return;
		}

		const status = this.dshSurfaceService.state.status;
		if (status === DshSurfaceStatus.Booting) {
			this.showPlaceholder(localize('dshSettings.booting', "Loading DSH..."));
			return;
		}
		if (status === DshSurfaceStatus.Error) {
			this.showPlaceholder(localize(
				'dshSettings.error',
				"DSH Settings unavailable: {0}",
				this.dshSurfaceService.state.message ?? localize('dsh.unknownError', 'Unknown error')
			));
			return;
		}

		if (this.tryAdoptExisting()) {
			return;
		}

		this.showPlaceholder(localize('dshSettings.opening', "Opening DSH Settings..."));
		void requestOpenHostSettings().then(opened => {
			if (this.closingFromEditor) {
				return;
			}
			if (this.tryAdoptExisting()) {
				return;
			}
			if (!opened) {
				this.showPlaceholder(localize(
					'dshSettings.noHostPortal',
					"DSH Settings is waiting for Host shortcuts (settings.open). Finish loading the DSH surface, then reopen this tab.",
				));
			}
		});
	}

	private tryAdoptExisting(): boolean {
		const host = this.host;
		if (!host || this.closingFromEditor) {
			return false;
		}

		const adopted = adoptSettingsPortal(this.dshSurfaceService, host);
		if (!adopted) {
			return false;
		}

		this.hidePlaceholder();
		this.watchAdoptedPortal(adopted);
		return true;
	}

	private watchAdoptedPortal(_root: HTMLElement): void {
		this.portalWatch.clear();
		const store = new DisposableStore();
		this.portalWatch.value = store;

		const closeEditor = () => {
			if (!this.closingFromEditor && this.group.activeEditor === this.input) {
				void this.group.closeEditor(this.input!);
			}
		};

		// Host SettingsRoot publishes close — no MutationObserver discovery.
		const onClosed = (): void => { closeEditor(); };
		mainWindow.addEventListener(DSH_SETTINGS_CLOSED_EVENT, onClosed);
		store.add({ dispose: () => mainWindow.removeEventListener(DSH_SETTINGS_CLOSED_EVENT, onClosed) });
		store.add(this.dshSurfaceService.onDidChangeBlocks(() => {
			if (!findSettingsModal()) {
				closeEditor();
			}
		}));
	}

	private showPlaceholder(message: string): void {
		if (!this.placeholder) {
			return;
		}
		this.placeholder.hidden = false;
		this.placeholder.textContent = message;
	}

	private hidePlaceholder(): void {
		if (this.placeholder) {
			this.placeholder.hidden = true;
			clearNode(this.placeholder);
		}
	}
}
