/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Runtime surface assembly root (WB-Q22 / 21 §3.3).
 *
 * Reads `<userDataPath>/dsh-ide/surfaces.json` once at startup. The manifest is
 * evaluated fail-closed: an invalid manifest assembles NO DSH surface and shows
 * a blocking error dialog naming the file, entry and reason. A missing manifest
 * uses built-in defaults. There is no hot reload in v1 \u2014 save + restart.
 *
 * Surface entries are loaded with dynamic `import()` only for surfaces that are
 * both installed and enabled, so `installed:false` and `enabled:false` surfaces
 * contribute no views, editors or commands.
 */

import { Emitter, Event } from '../../base/common/event.js';
import { Disposable } from '../../base/common/lifecycle.js';
import { URI } from '../../base/common/uri.js';
import { VSBuffer } from '../../base/common/buffer.js';
import { createDecorator } from '../../platform/instantiation/common/instantiation.js';
import { IFileService } from '../../platform/files/common/files.js';
import { IDialogService } from '../../platform/dialogs/common/dialogs.js';
import { INativeWorkbenchEnvironmentService } from '../../workbench/services/environment/electron-browser/environmentService.js';
import { BUILTIN_CATALOG, BUILTIN_DEFAULTS } from './surfaceCatalog.js';
import {
	IDshSurfaceError,
	IDshSurfaceOverride,
	createMinimalSurfaceManifestText,
	parseSurfaceManifest,
} from './surfaceManifest.js';
import { formatSurfaceErrors, resolveSurfaceAssembly, type IDshSurfaceResolution } from './surfaceAssembly.js';

export type DshSurfaceAssemblyState = 'pending' | 'ok' | 'invalid';
export type DshSurfaceAvailability = 'pending' | 'not-installed' | 'disabled' | 'active' | 'invalid';

export const IDshSurfaceAssemblyService = createDecorator<IDshSurfaceAssemblyService>('dshSurfaceAssemblyService');

export interface IDshSurfaceAssemblyService {
	readonly _serviceBrand: undefined;
	readonly state: DshSurfaceAssemblyState;
	/** Absolute path of `<userDataPath>/dsh-ide/surfaces.json`. */
	readonly manifestFile: string;
	readonly errors: readonly IDshSurfaceError[];
	readonly effective: readonly IDshSurfaceResolution[];
	/** Ids of installed + enabled surfaces, in dependency order. */
	readonly active: readonly string[];
	readonly onDidChangeState: Event<void>;
	readonly whenReady: Promise<void>;
	initialize(): Promise<void>;
	isActive(id: string): boolean;
	isInstalled(id: string): boolean;
	isEnabled(id: string): boolean;
	availabilityOf(id: string): DshSurfaceAvailability;
	/** Dispose one surface's owned resources (wave 3 lifecycle); idempotent. */
	disposeSurface(id: string): void;
}

export type DshSurfaceEntry = { activate?: () => void | Promise<void | (() => void)> };

const SURFACE_ENTRY_LOADERS: Readonly<Record<string, () => Promise<DshSurfaceEntry>>> = {
	conversation: () => import('../surfaces/conversation/index.js'),
	settings: () => import('../surfaces/settings/index.js'),
	rightbar: () => import('../surfaces/rightbar/index.js'),
	'plugin-manager': () => import('../surfaces/plugin-manager/index.js'),
};

export class DshSurfaceAssemblyService extends Disposable implements IDshSurfaceAssemblyService {
	declare readonly _serviceBrand: undefined;

	private readonly _onDidChangeState = this._register(new Emitter<void>());
	readonly onDidChangeState = this._onDidChangeState.event;

	private _state: DshSurfaceAssemblyState = 'pending';
	get state(): DshSurfaceAssemblyState { return this._state; }

	private _errors: readonly IDshSurfaceError[] = [];
	get errors(): readonly IDshSurfaceError[] { return this._errors; }

	private _effective: readonly IDshSurfaceResolution[] = [];
	get effective(): readonly IDshSurfaceResolution[] { return this._effective; }

	private _active: readonly string[] = [];
	get active(): readonly string[] { return this._active; }

	/** Per-surface disposers returned by `entry.activate()` (wave 3 lifecycle). */
	private readonly surfaceDisposers = new Map<string, () => void>();

	readonly manifestFile: string;
	private initPromise: Promise<void> | undefined;
	whenReady: Promise<void> = Promise.resolve();

	constructor(
		@IFileService private readonly fileService: IFileService,
		@INativeWorkbenchEnvironmentService environmentService: INativeWorkbenchEnvironmentService,
		@IDialogService private readonly dialogService: IDialogService,
	) {
		super();
		this.manifestFile = `${environmentService.userDataPath}/dsh-ide/surfaces.json`.replace(/\\/g, '/');
	}

	initialize(): Promise<void> {
		if (!this.initPromise) {
			this.initPromise = this.whenReady = this.doInitialize();
		}
		return this.initPromise;
	}

	private setState(state: DshSurfaceAssemblyState, errors: readonly IDshSurfaceError[], effective: readonly IDshSurfaceResolution[], active: readonly string[]): void {
		this._state = state;
		this._errors = errors;
		this._effective = effective;
		this._active = active;
		this._onDidChangeState.fire();
	}

	private async doInitialize(): Promise<void> {
		const resource = URI.file(this.manifestFile);
		let overrides: Readonly<Record<string, IDshSurfaceOverride>> = {};
		let exists = false;
		try {
			exists = await this.fileService.exists(resource);
			if (exists) {
				const content = await this.fileService.readFile(resource);
				const parsed = parseSurfaceManifest(content.value.toString(), this.manifestFile);
				if (!parsed.ok) {
					await this.failInvalid(parsed.errors);
					return;
				}
				overrides = parsed.manifest!.surfaces;
			}
		} catch (error) {
			await this.failInvalid([{
				file: this.manifestFile,
				entry: 'manifest',
				reason: `failed to read manifest: ${error instanceof Error ? error.message : String(error)}`,
			}]);
			return;
		}

		const result = resolveSurfaceAssembly(BUILTIN_CATALOG, overrides, BUILTIN_DEFAULTS, this.manifestFile);
		if (!result.ok) {
			await this.failInvalid(result.errors);
			return;
		}

		this.setState('ok', [], result.effective, result.active);

		// Load surface entries only for installed + enabled surfaces, in dependency order.
		for (const id of result.active) {
			const loader = SURFACE_ENTRY_LOADERS[id];
			if (!loader) {
				continue;
			}
			try {
				const entry = await loader();
				const dispose = await entry.activate?.();
				if (typeof dispose === 'function') {
					this.surfaceDisposers.set(id, dispose);
				}
			} catch (error) {
				// Entry load failure is fail-closed for that surface; record and surface it.
				this._errors = [...this._errors, { file: this.manifestFile, entry: `surfaces.${id}.entry`, reason: `entry failed to load: ${error instanceof Error ? error.message : String(error)}` }];
				this._onDidChangeState.fire();
			}
		}

		if (result.active.length > 0) {
			// Connection chrome is part of the DSH product runtime; it must not start with zero enabled surfaces.
			await import('../../workbench/contrib/dsh/browser/chrome/dshStatusBar.contribution.js');
		}
	}

	private async failInvalid(errors: readonly IDshSurfaceError[]): Promise<void> {
		this.setState('invalid', errors, [], []);
		const message = `DSH surface \u6e05\u5355\u65e0\u6548\uff0c\u6240\u6709 DSH surface \u5747\u672a\u88c5\u914d\u3002\n${this.manifestFile}`;
		await this.dialogService.error(message, formatSurfaceErrors(errors));
	}

	private stateOf(id: string): IDshSurfaceResolution | undefined {
		return this._effective.find(s => s.id === id);
	}

	isActive(id: string): boolean {
		return this._state === 'ok' && this._active.includes(id);
	}

	isInstalled(id: string): boolean {
		const state = this.stateOf(id);
		if (state) {
			return state.installed;
		}
		return (BUILTIN_DEFAULTS[id]?.installed ?? false) === true && this._state === 'pending';
	}

	isEnabled(id: string): boolean {
		const state = this.stateOf(id);
		if (state) {
			return state.enabled;
		}
		return (BUILTIN_DEFAULTS[id]?.enabled ?? false) === true && this._state === 'pending';
	}

	availabilityOf(id: string): DshSurfaceAvailability {
		if (this._state === 'pending') {
			return 'pending';
		}
		if (this._state === 'invalid') {
			return 'invalid';
		}
		const state = this.stateOf(id);
		if (!state || !state.installed) {
			return 'not-installed';
		}
		return state.enabled ? 'active' : 'disabled';
	}

	/**
	 * Wave 3 (21 §3.3): dispose one surface's subscriptions / DnD adapter / DOM
	 * without touching the other surfaces. Idempotent; unknown ids are a no-op.
	 */
	disposeSurface(id: string): void {
		const dispose = this.surfaceDisposers.get(id);
		if (dispose === undefined) {
			return;
		}
		this.surfaceDisposers.delete(id);
		try {
			dispose();
		} catch {
			// Disposal of one surface must never prevent the remaining surfaces
			// (or Workbench shutdown) from being cleaned up.
		}
	}

	override dispose(): void {
		for (const id of [...this.surfaceDisposers.keys()]) {
			this.disposeSurface(id);
		}
		super.dispose();
	}
}

/** Create the minimal override file when missing; never snapshot built-ins. */
export async function ensureSurfaceManifestFile(fileService: IFileService, manifestFile: string): Promise<URI> {
	const resource = URI.file(manifestFile);
	if (!(await fileService.exists(resource))) {
		const folder = URI.file(manifestFile.slice(0, manifestFile.lastIndexOf('/')));
		await fileService.createFolder(folder);
		await fileService.writeFile(resource, VSBuffer.fromString(createMinimalSurfaceManifestText()));
	}
	return resource;
}
