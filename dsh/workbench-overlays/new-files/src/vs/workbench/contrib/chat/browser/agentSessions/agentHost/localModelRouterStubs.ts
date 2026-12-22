/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Local structural stubs for the model-router contract used by the agent-host
 * registrar. The stock Copilot/Chat-AI surfaces are removed in this product;
 * these types keep the registration plumbing type-safe without restoring them.
 */

import { Disposable } from '../../../../../../base/common/lifecycle.js';
import { Emitter, Event } from '../../../../../../base/common/event.js';
import { basename, joinPath } from '../../../../../../base/common/resources.js';
import type { URI } from '../../../../../../base/common/uri.js';
import type { IFileService } from '../../../../../../platform/files/common/files.js';
import type { ILogService } from '../../../../../../platform/log/common/log.js';

export const MODEL_ROUTER_FOLDER = 'model-routers';
export const MODEL_ROUTER_MAX_FILE_BYTES = 32 * 1024;
export const MODEL_ROUTER_MODEL_SOURCE_FORMAT = 'code.visualstudio.com/model-router@1';
export const ModelRouterEnabledSettingId = 'chat.copilot.modelRouter.enabled';

export function userModelRouterFolder(userHome: URI): URI {
	return joinPath(userHome, '.agents', MODEL_ROUTER_FOLDER);
}

export interface IModelRouterDefinition {
	readonly fileName: string;
	readonly content: string;
}
export type ModelRouterDefinitionRecord = IModelRouterDefinition & Record<string, unknown>;

export interface IModelRouter {
	readonly name: string;
	readonly displayName?: string;
}

export function modelRouterLabel(router: IModelRouter): string {
	return router.displayName ?? router.name;
}

export interface IModelRouterParseResult {
	readonly router: IModelRouter | undefined;
	readonly diagnostics: readonly unknown[];
	readonly name?: string;
}

export function parseModelRouter(content: string, fileName: string): IModelRouterParseResult {
	const name = fileName.replace(/.model-router.ya?ml$/i, '');
	return { router: content.trim() ? { name } : undefined, diagnostics: [], name };
}

export interface IModelRouterFile {
	readonly uri: URI | undefined;
	readonly scope: 'user';
	readonly name: string;
	readonly router: IModelRouter | undefined;
	readonly diagnostics: readonly unknown[];
	readonly content?: string;
}

export class UserModelRouterSource extends Disposable {
	private readonly _onDidChange = this._register(new Emitter<void>());
	readonly onDidChange = this._onDidChange.event;

	constructor(
		private readonly _folders: readonly URI[],
		_watchRoot: URI,
		private readonly _fileService: IFileService,
		private readonly _logService: ILogService,
	) {
		super();
	}

	async read(): Promise<readonly IModelRouterFile[]> {
		const files: IModelRouterFile[] = [];
		for (const folder of this._folders) {
			let children;
			try {
				children = (await this._fileService.resolve(folder)).children ?? [];
			} catch {
				continue;
			}
			for (const child of children.filter(entry => entry.isFile && /.model-router.ya?ml$/i.test(entry.name))) {
				try {
					const content = (await this._fileService.readFile(child.resource, { limits: { size: MODEL_ROUTER_MAX_FILE_BYTES } })).value.toString();
					const { router, diagnostics } = parseModelRouter(content, basename(child.resource));
					files.push({ uri: child.resource, scope: 'user', name: router?.name ?? basename(child.resource), router, diagnostics, content });
				} catch (error) {
					this._logService.warn('[ModelRouter] Could not read ' + child.resource.toString(), error);
				}
			}
		}
		return files;
	}
}

export interface ModelSource {
	id: string;
	provider: string;
	definition: Record<string, unknown>;
	registration?: { provider?: string; format?: string; definition?: Record<string, unknown> };
}

/** The consumer-facing connection shape used here: availability is not exposed by chatContracts. */
export interface IModelRouterConnection {
	readonly rootState: import('../../../../../../platform/chatContracts/common/state/agentSubscription.js').IAgentSubscription<unknown>;
	readonly connectionAvailable?: import('../../../../../../base/common/observable.js').IObservable<boolean>;
	readonly clientConnectionKind?: import('../../../../../../platform/chatContracts/common/agentHostTelemetry.js').AgentHostClientConnectionKind;
}

export { Event };
