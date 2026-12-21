/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export const DSH_BROWSER_EDITOR_ID = 'workbench.editor.dshBrowser';
export const DSH_BROWSER_SCHEME = 'dsh-browser';
export const DSH_BROWSER_FOCUSED_CONTEXT_KEY = 'browserFocused';

export const DSH_BROWSER_OPEN_COMMAND_ID = 'workbench.action.browser.open';
export const DSH_BROWSER_RELOAD_COMMAND_ID = 'workbench.action.browser.reload';
export const DSH_BROWSER_FOCUS_URL_COMMAND_ID = 'workbench.action.browser.focusUrlInput';
export const DSH_BROWSER_BACK_COMMAND_ID = 'workbench.action.browser.back';
export const DSH_BROWSER_FORWARD_COMMAND_ID = 'workbench.action.browser.forward';
export const DSH_BROWSER_STOP_COMMAND_ID = 'workbench.action.browser.stop';
export const DSH_BROWSER_OPEN_EXTERNAL_COMMAND_ID = 'workbench.action.browser.openExternal';

export const DSH_BROWSER_OPEN_REQUESTED_CHANNEL = 'dsh-ide-browser:open-requested';

export interface IDshBrowserBridgeReservation {
	readonly lease: string;
	readonly partition: string;
}

export interface IDshBrowserOpenRequest {
	readonly lease: string;
	readonly url: string;
}

export interface IDshBrowserBridge {
	acquire(workspace: unknown): Promise<IDshBrowserBridgeReservation>;
	release(lease: string): Promise<void>;
	onOpenRequested(listener: (request: IDshBrowserOpenRequest) => void): () => void;
}

declare global {

	interface Window {
		__DSH_IDE_BROWSER__?: IDshBrowserBridge;
	}

}
