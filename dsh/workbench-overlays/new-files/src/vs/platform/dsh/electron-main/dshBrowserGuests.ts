/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from 'node:crypto';
import { app, session, type BrowserWindow, type Session, type WebContents } from 'electron';

import {
	allowedNavigation as policyAllowedNavigation,
	allowedWebRequest,
	applicationHosts,
	isWorkspaceIdentity,
	leaseFromUrl,
	partitionForWorkspace,
	validateAttach,
	validateWebPreferences,
 	type IDshBrowserAttachInput,
 	type IDshBrowserLease,
} from '../common/dshBrowserPolicy.js';

export const DSH_BROWSER_ACQUIRE_CHANNEL = 'dsh-ide-browser:acquire';
export const DSH_BROWSER_RELEASE_CHANNEL = 'dsh-ide-browser:release';
export const DSH_BROWSER_OPEN_REQUESTED_CHANNEL = 'dsh-ide-browser:open-requested';

export interface IDshBrowserReservation {
	readonly lease: string;
	readonly partition: string;
}

export interface IDshBrowserOpenRequest {
	readonly lease: string;
	readonly url: string;
}

/** Stored lease record. Extends the policy shape so a missing `lease` id is a compile error (TF-30). */
interface GuestLease extends IDshBrowserLease {
	readonly lease: string;
	readonly owner: WebContents;
	readonly partition: string;
	readonly appHosts: readonly string[];
	attached: boolean;
	guest?: WebContents;
}

/**
 * Main-process ownership and isolation policy for Workbench browser guests.
 * Workspace partitions persist for the process lifetime; each lease owns one
 * guest WebContents and can only be released by the window that acquired it.
 */
export class DshBrowserGuests {

	private readonly partitions = new Map<string, string>();
	private readonly leases = new Map<string, GuestLease>();

	/**
	 * @param hostUrls DSH Host endpoint and Workbench app origin values; guests
	 * cannot navigate to or request these hosts.
	 */
	constructor(private readonly hostUrls: () => readonly (string | undefined)[]) { }

	acquire(owner: WebContents, workspace: unknown): IDshBrowserReservation {
		if (!isWorkspaceIdentity(workspace)) {
			throw new Error('dsh browser: a workspace storage identity is required');
		}
		let partition = this.partitions.get(workspace);
		if (partition === undefined) {
			partition = partitionForWorkspace(workspace, randomUUID());
			this.configureSession(session.fromPartition(partition));
			this.partitions.set(workspace, partition);
		}
		const lease = randomUUID();
		this.leases.set(lease, {
			lease,
			owner,
			partition,
			appHosts: applicationHosts(...this.hostUrls()),
			attached: false,
		});
		return { lease, partition };
	}

	async release(owner: WebContents, id: unknown): Promise<void> {
		if (typeof id !== 'string') {
			throw new Error('dsh browser: invalid guest lease');
		}
		const lease = this.leases.get(id);
		if (lease === undefined) {
			return;
		}
		if (lease.owner !== owner) {
			throw new Error('dsh browser: guest belongs to another window');
		}
		this.leases.delete(id);
		const guest = lease.guest;
		if (guest !== undefined && !guest.isDestroyed()) {
			const destroyed = new Promise<void>(resolve => guest.once('destroyed', () => resolve()));
			guest.close({ waitForBeforeUnload: false });
			await destroyed;
		}
	}

	bind(window: BrowserWindow): void {
		const owner = window.webContents;
		owner.on('will-attach-webview', (event, preferences, params) => {
			const lease = this.leaseForSrc(params.src);
			if (!lease) {
				event.preventDefault();
				return;
			}
			const attachParams: IDshBrowserAttachInput = { src: params.src, partition: params.partition };
			if (!validateAttach({ params: attachParams, lease, owner })) {
				event.preventDefault();
				return;
			}
			lease.attached = true;
			validateWebPreferences(preferences as unknown as Record<string, unknown>, !app.isPackaged, lease.partition);
			params.httpreferrer = '';
		});
		owner.on('did-attach-webview', (_event, guest) => {
			let attachedLease: string | undefined;
			guest.once('dom-ready', () => {
				const id = leaseFromUrl(guest.getURL());
				const lease = id === undefined ? undefined : this.leases.get(id);
				if (id === undefined || lease === undefined || lease.owner !== owner || lease.guest !== undefined) {
					guest.close({ waitForBeforeUnload: false });
					return;
				}
				lease.guest = guest;
				attachedLease = id;
				guest.once('destroyed', () => { this.leases.delete(id); });
			});
			guest.setWindowOpenHandler(({ url, postBody }) => {
				const lease = attachedLease === undefined ? undefined : this.leases.get(attachedLease);
				if (attachedLease !== undefined && lease?.guest === guest && lease.owner === owner && !owner.isDestroyed()
					&& postBody === undefined && this.allowedNavigation(url, lease.appHosts)) {
					const request: IDshBrowserOpenRequest = { lease: attachedLease, url: new URL(url).href };
					owner.send(DSH_BROWSER_OPEN_REQUESTED_CHANNEL, request);
				}
				return { action: 'deny' };
			});
			guest.on('will-frame-navigate', event => {
				if (event.isMainFrame && !this.allowedNavigation(event.url, this.appHostsForGuest(guest))) {
					event.preventDefault();
				}
			});
			guest.on('will-redirect', (event, url, _inPlace, mainFrame) => {
				if (mainFrame && !this.allowedNavigation(url, this.appHostsForGuest(guest))) {
					event.preventDefault();
				}
			});
			guest.on('will-attach-webview', event => { event.preventDefault(); });
			guest.on('login', (event, _details, _authInfo, callback) => { event.preventDefault(); callback(); });
		});
		const releaseAll = (): void => {
			for (const [id, lease] of this.leases) {
				if (lease.owner === owner) {
					void this.release(owner, id).catch(error => console.error(error));
				}
			}
		};
		owner.on('did-start-navigation', (_event, _url, inPlace, mainFrame) => {
			if (mainFrame && !inPlace) {
				releaseAll();
			}
		});
		owner.on('render-process-gone', releaseAll);
		owner.once('destroyed', releaseAll);
	}

	private leaseForSrc(src: unknown): GuestLease | undefined {
		const id = leaseFromUrl(src);
		return id === undefined ? undefined : this.leases.get(id);
	}

	private appHostsForGuest(guest: WebContents): readonly string[] {
		for (const lease of this.leases.values()) {
			if (lease.guest === guest) {
				return lease.appHosts;
			}
		}
		return applicationHosts(...this.hostUrls());
	}

	private allowedNavigation(value: unknown, hosts: readonly string[]): boolean {
		return policyAllowedNavigation(value, hosts);
	}

	private configureSession(browserSession: Session): void {
		browserSession.setPermissionRequestHandler((_contents, _permission, callback) => { callback(false); });
		browserSession.setPermissionCheckHandler(() => false);
		browserSession.setDevicePermissionHandler(() => false);
		browserSession.setDisplayMediaRequestHandler((_request, callback) => { callback({}); });
		browserSession.on('will-download', event => { event.preventDefault(); });
		browserSession.webRequest.onBeforeRequest((details, callback) => {
			const hosts = applicationHosts(...this.hostUrls());
			callback({ cancel: !allowedWebRequest(details.url, hosts) });
		});
	}
}
