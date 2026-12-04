/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { Disposable, ExtensionContext } from 'vscode';
import Logger from './logger.js';

/**
 * DSH-IDE: VS Code Microsoft account login is disabled at the product root.
 * Extension package retained so workspace/build graphs stay intact; providers are not registered.
 */
export async function activate(_context: ExtensionContext): Promise<void> {
	// no-op
}

/** Retained for existing tests; sovereign-cloud login is also disabled. */
export async function initMicrosoftSovereignCloudAuthProvider(
	_context: ExtensionContext,
	_uriHandler: unknown
): Promise<Disposable | undefined> {
	return undefined;
}

export function deactivate(): void {
	Logger.info('Microsoft Authentication is deactivating...');
}
