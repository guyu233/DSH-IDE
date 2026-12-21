/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/* eslint-disable no-restricted-globals */

(function () {

	const { ipcRenderer, webFrame, contextBridge, webUtils } = require('electron');
	const DSH_BROWSER_ACQUIRE_CHANNEL = 'dsh-ide-browser:acquire';
	const DSH_BROWSER_RELEASE_CHANNEL = 'dsh-ide-browser:release';
	const DSH_BROWSER_OPEN_REQUESTED_CHANNEL = 'dsh-ide-browser:open-requested';

	type ISandboxConfiguration = import('../common/sandboxTypes.js').ISandboxConfiguration;

	//#region Utilities

	function validateIPC(channel: string): true | never {
		if (!channel?.startsWith('vscode:') && channel !== 'dsh-ide:boot' && channel !== 'dsh-ide:launch' && channel !== 'dsh-ide:endpoint') {
			if (channel === DSH_BROWSER_ACQUIRE_CHANNEL || channel === DSH_BROWSER_RELEASE_CHANNEL
				|| channel === DSH_BROWSER_OPEN_REQUESTED_CHANNEL) {
				return true;
			}
			throw new Error(`Unsupported event IPC channel '${channel}'`);
		}

		return true;
	}

	function parseArgv(key: string): string | undefined {
		for (const arg of process.argv) {
			if (arg.indexOf(`--${key}=`) === 0) {
				return arg.split('=')[1];
			}
		}

		return undefined;
	}

	//#endregion

	//#region Resolve Configuration

	let configuration: ISandboxConfiguration | undefined = undefined;

	const resolveConfiguration: Promise<ISandboxConfiguration> = (async () => {
		const windowConfigIpcChannel = parseArgv('vscode-window-config');
		if (!windowConfigIpcChannel) {
			throw new Error('Preload: did not find expected vscode-window-config in renderer process arguments list.');
		}

		try {
			validateIPC(windowConfigIpcChannel);

			// Resolve configuration from electron-main
			const resolvedConfiguration: ISandboxConfiguration = configuration = await ipcRenderer.invoke(windowConfigIpcChannel);

			// Apply `userEnv` directly
			Object.assign(process.env, resolvedConfiguration.userEnv);

			// Apply zoom level early before even building the
			// window DOM elements to avoid UI flicker. We always
			// have to set the zoom level from within the window
			// because Chrome has it's own way of remembering zoom
			// settings per origin (if vscode-file:// is used) and
			// we want to ensure that the user configuration wins.
			webFrame.setZoomLevel(resolvedConfiguration.zoomLevel ?? 0);

			return resolvedConfiguration;
		} catch (error) {
			throw new Error(`Preload: unable to fetch vscode-window-config: ${error}`);
		}
	})();

	//#endregion

	//#region Resolve Shell Environment

	/**
	 * If VSCode is not run from a terminal, we should resolve additional
	 * shell specific environment from the OS shell to ensure we are seeing
	 * all development related environment variables. We do this from the
	 * main process because it may involve spawning a shell.
	 */
	const resolveShellEnv: Promise<typeof process.env> = (async () => {

		// Resolve `userEnv` from configuration and
		// `shellEnv` from the main side
		const [userEnv, shellEnv] = await Promise.all([
			(async () => (await resolveConfiguration).userEnv)(),
			ipcRenderer.invoke('vscode:fetchShellEnv')
		]);

		return { ...process.env, ...shellEnv, ...userEnv };
	})();

	//#endregion

	//#region Globals Definition

	// #######################################################################
	// ###                                                                 ###
	// ###       !!! DO NOT USE GET/SET PROPERTIES ANYWHERE HERE !!!       ###
	// ###       !!!  UNLESS THE ACCESS IS WITHOUT SIDE EFFECTS  !!!       ###
	// ###       (https://github.com/electron/electron/issues/25516)       ###
	// ###                                                                 ###
	// #######################################################################

	const globals = {

		/**
		 * A minimal set of methods exposed from Electron's `ipcRenderer`
		 * to support communication to main process.
		 */

		ipcRenderer: {

			send(channel: string, ...args: unknown[]): void {
				if (validateIPC(channel)) {
					ipcRenderer.send(channel, ...args);
				}
			},

			invoke(channel: string, ...args: unknown[]): Promise<unknown> {
				validateIPC(channel);

				return ipcRenderer.invoke(channel, ...args);
			},

			on(channel: string, listener: (event: Electron.IpcRendererEvent, ...args: unknown[]) => void) {
				validateIPC(channel);

				ipcRenderer.on(channel, listener);

				return this;
			},

			once(channel: string, listener: (event: Electron.IpcRendererEvent, ...args: unknown[]) => void) {
				validateIPC(channel);

				ipcRenderer.once(channel, listener);

				return this;
			},

			removeListener(channel: string, listener: (event: Electron.IpcRendererEvent, ...args: unknown[]) => void) {
				validateIPC(channel);

				ipcRenderer.removeListener(channel, listener);

				return this;
			}
		},

		ipcMessagePort: {

			acquire(responseChannel: string, nonce: string) {
				if (validateIPC(responseChannel)) {
					const responseListener = (e: Electron.IpcRendererEvent, response: string | { nonce: string; error?: string; fatal?: boolean }) => {
						// validate that the nonce from the response is the same
						// as when requested. and if so, use `postMessage` to
						// send the `MessagePort` safely over, even when context
						// isolation is enabled
						const responseNonce = typeof response === 'string' ? response : response.nonce;
						if (nonce === responseNonce) {
							ipcRenderer.off(responseChannel, responseListener);
							window.postMessage(response, '*', e.ports);
						}
					};

					// handle reply from main
					ipcRenderer.on(responseChannel, responseListener);
				}
			}
		},

		/**
		 * Support for subset of methods of Electron's `webFrame` type.
		 */
		webFrame: {

			setZoomLevel(level: number): void {
				if (typeof level === 'number') {
					webFrame.setZoomLevel(level);
				}
			}
		},

		/**
		 * Support for subset of Electron's `webUtils` type.
		 */
		webUtils: {

			getPathForFile(file: File): string {
				return webUtils.getPathForFile(file);
			}
		},

		/**
		 * Support for a subset of access to node.js global `process`.
		 *
		 * Note: when `sandbox` is enabled, the only properties available
		 * are https://github.com/electron/electron/blob/master/docs/api/process.md#sandbox
		 */
		process: {
			get platform() { return process.platform; },
			get arch() { return process.arch; },
			get env() { return { ...process.env }; },
			get versions() { return process.versions; },
			get type() { return 'renderer'; },
			get execPath() { return process.execPath; },

			cwd(): string {
				return process.env['VSCODE_CWD'] || process.execPath.substr(0, process.execPath.lastIndexOf(process.platform === 'win32' ? '\\' : '/'));
			},

			shellEnv(): Promise<typeof process.env> {
				return resolveShellEnv;
			},

			getProcessMemoryInfo(): Promise<Electron.ProcessMemoryInfo> {
				return process.getProcessMemoryInfo();
			},

			on(type: string, callback: (...args: unknown[]) => void): void {
				process.on(type, callback);
			}
		},

		/**
		 * Some information about the context we are running in.
		 */
		context: {

			/**
			 * A configuration object made accessible from the main side
			 * to configure the sandbox browser window.
			 *
			 * Note: intentionally not using a getter here because the
			 * actual value will be set after `resolveConfiguration`
			 * has finished.
			 */
			configuration(): ISandboxConfiguration | undefined {
				return configuration;
			},

			/**
			 * Allows to await the resolution of the configuration object.
			 */
			async resolveConfiguration(): Promise<ISandboxConfiguration> {
				return resolveConfiguration;
			}
		}
	};

	try {
		// Use `contextBridge` APIs to expose globals to VSCode
		contextBridge.exposeInMainWorld('vscode', globals);
	} catch (error) {
		console.error(error);
	}

	// DSH browser editor: a lease-scoped bridge with no Electron objects or IPC surface.
	try {
		contextBridge.exposeInMainWorld('__DSH_IDE_BROWSER__', {
			acquire(workspace: unknown): Promise<{ lease: string; partition: string }> {
				return ipcRenderer.invoke(DSH_BROWSER_ACQUIRE_CHANNEL, workspace);
			},
			release(lease: string): Promise<void> {
				return ipcRenderer.invoke(DSH_BROWSER_RELEASE_CHANNEL, lease);
			},
			onOpenRequested(listener: (event: { lease: string; url: string }) => void): () => void {
				const handle = (_event: Electron.IpcRendererEvent, request: unknown): void => {
					if (typeof request === 'object' && request !== null
						&& typeof (request as { lease?: unknown }).lease === 'string'
						&& typeof (request as { url?: unknown }).url === 'string') {
						listener({ lease: (request as { lease: string }).lease, url: (request as { url: string }).url });
					}
				};
				ipcRenderer.on(DSH_BROWSER_OPEN_REQUESTED_CHANNEL, handle);
				return () => ipcRenderer.removeListener(DSH_BROWSER_OPEN_REQUESTED_CHANNEL, handle);
			},
		});
	} catch (error) {
		console.error(error);
	}

	// DSH-IDE: the DSH client's composer reports the harness-host path of a picked
	// file through `__DSH_HOST_PATHS__`, which the DeepSeek Harness Desktop preload
	// installs. Inside the IDE shell that global has no other installer, so every
	// non-image pick falls back to uploading the bytes instead of referencing the
	// path (IDE-DEF-25, amplified by IDE-DEF-31). Expose the same one-method shape
	// over the `webUtils` capability this preload already carries.
	try {
		contextBridge.exposeInMainWorld('__DSH_HOST_PATHS__', {
			pathFor(file: File): string {
				try {
					return webUtils.getPathForFile(file);
				} catch {
					// A file without an on-disk origin (synthesised, remote, or
					// already detached) has no host path; the client then uploads.
					return '';
				}
			}
		});
	} catch (error) {
		console.error(error);
	}
}());
