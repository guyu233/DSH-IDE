/*--------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as vscode from 'vscode';

const openApiCommand = 'simpleBrowser.api.open';
const showCommand = 'simpleBrowser.show';
const integratedBrowserCommand = 'workbench.action.browser.open';
const openerId = 'simpleBrowser.open';

/** Keep the old extension API as a thin shim over the Workbench native browser. */
export function activate(context: vscode.ExtensionContext): void {

	context.subscriptions.push(vscode.commands.registerCommand(showCommand, async (url?: string) => {
		if (!url) {
			url = await vscode.window.showInputBox({
				placeHolder: vscode.l10n.t("https://example.com"),
				prompt: vscode.l10n.t("Enter url to visit")
			});
		}
		if (url) {
			await vscode.commands.executeCommand(integratedBrowserCommand, url);
		}
	}));

	context.subscriptions.push(vscode.commands.registerCommand(openApiCommand, async (url: vscode.Uri, showOptions?: {
		preserveFocus?: boolean;
		viewColumn: vscode.ViewColumn;
	}) => {
		await vscode.commands.executeCommand(integratedBrowserCommand, {
			url: url.toString(true),
			viewColumn: showOptions?.viewColumn
		});
	}));

	context.subscriptions.push(vscode.window.registerExternalUriOpener(openerId, {
		async canOpenExternalUri() {
			return vscode.ExternalUriOpenerPriority.Option;
		},
		async openExternalUri(resolveUri: vscode.Uri) {
			await vscode.commands.executeCommand(integratedBrowserCommand, resolveUri.toString(true));
		}
	}, {
		schemes: ['http', 'https'],
		label: vscode.l10n.t("Open in Simple Browser"),
	}));
}
