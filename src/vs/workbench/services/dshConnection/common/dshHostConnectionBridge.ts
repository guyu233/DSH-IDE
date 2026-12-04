/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Bridge to the Host Cordis `ctx.connection` service
 * (`@deepseek-ai/dsh-client-connection` ConnectionHandle).
 *
 * Once the official shell is up, wait / validate / reconnect must go through
 * that handle — not IDE surface cold re-boot. We discover it the same way
 * settings-general does: Cordis `connection` service with `.reconnect()` and
 * `.state.subscribe()`.
 */

/** Host ConnectionState from dsh-client-connection. */
export type DshHostConnectionState = 'connected' | 'disconnected' | 'connecting';

export interface IDshHostConnectionHandle {
	readonly state: {
		getSnapshot(): DshHostConnectionState | undefined;
		subscribe(listener: () => void): () => void;
	};
	reconnect(): void;
}

interface ICordisLike {
	get?(name: string): unknown;
	connection?: IDshHostConnectionHandle;
}

/**
 * Locate Host `ConnectionHandle` if Cordis already installed it.
 * Returns undefined while the shell is still booting.
 */
export function tryGetHostConnection(): IDshHostConnectionHandle | undefined {
	const g = globalThis as {
		__DSH_CORDIS__?: ICordisLike;
		__ModuleLoader__?: { context?: ICordisLike; ctx?: ICordisLike };
		__DSH_CONNECTION__?: IDshHostConnectionHandle;
	};

	const direct = g.__DSH_CONNECTION__;
	if (isHandle(direct)) {
		return direct;
	}

	for (const root of [g.__DSH_CORDIS__, g.__ModuleLoader__?.context, g.__ModuleLoader__?.ctx]) {
		const handle = readConnection(root);
		if (handle) {
			return handle;
		}
	}

	return undefined;
}

/** Call Host `connection.reconnect()` when available. */
export function tryHostConnectionReconnect(): boolean {
	const handle = tryGetHostConnection();
	if (!handle) {
		return false;
	}
	try {
		handle.reconnect();
		return true;
	} catch {
		return false;
	}
}

/**
 * Subscribe to Host connection.state. No-op until Cordis provides the handle;
 * caller may retry after shell stage advances.
 */
export function subscribeHostConnectionState(
	listener: (state: DshHostConnectionState | undefined) => void,
): () => void {
	const handle = tryGetHostConnection();
	if (!handle) {
		return () => { /* none */ };
	}
	listener(handle.state.getSnapshot());
	return handle.state.subscribe(() => {
		listener(handle.state.getSnapshot());
	});
}

function readConnection(root: ICordisLike | undefined): IDshHostConnectionHandle | undefined {
	if (!root) {
		return undefined;
	}
	if (isHandle(root.connection)) {
		return root.connection;
	}
	if (typeof root.get === 'function') {
		const viaGet = root.get('connection');
		if (isHandle(viaGet)) {
			return viaGet;
		}
	}
	return undefined;
}

function isHandle(value: unknown): value is IDshHostConnectionHandle {
	if (!value || typeof value !== 'object') {
		return false;
	}
	const h = value as IDshHostConnectionHandle;
	return typeof h.reconnect === 'function'
		&& !!h.state
		&& typeof h.state.getSnapshot === 'function'
		&& typeof h.state.subscribe === 'function';
}
