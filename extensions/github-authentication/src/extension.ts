/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

/**
 * DSH-IDE: VS Code GitHub account login is disabled at the product root.
 * Extension package retained so workspace/build graphs stay intact; providers are not registered.
 */
export async function activate(_context: vscode.ExtensionContext): Promise<void> {
	// no-op
}
