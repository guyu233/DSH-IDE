/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Ported from Host `@deepseek-ai/dsh-client-connection` `recovery-config.ts`
 * and the backoff helpers in `client/connection.ts`.
 *
 * Keep numbers and formulas identical to the desktop Host. Do not invent a
 * second recovery policy in the IDE. The live reconnect *loop* still runs
 * inside the official shell's ConnectionController once Cordis is up; this
 * module is the shared timing truth for IDE pre-chrome retries and docs.
 */

import { DSH_DOOR } from './dshProtocol.js';

/** Timing for generation readiness and automatic reconnection. */
export interface IDshConnectionRecoveryConfig {
	/** First-retry delay cap in ms; actual delay is 50–100% of the cap. Default: 500. */
	readonly backoffBaseMs?: number;
	/** Finite growth factor of at least 1 per failed attempt; 1 keeps a fixed cap. Default: 2. */
	readonly backoffFactor?: number;
	/** Maximum retry delay cap in ms; retries continue at this cap. Default: 10000. */
	readonly backoffMaxMs?: number;
	/**
	 * Delay before reporting a slow handshake, without cancelling it. Default: 3000.
	 * Omitted when readiness, failure, cancellation, or the hard deadline occurs first.
	 */
	readonly generationReadyWarnMs?: number;
	/** Deadline in ms for readiness, including physical connection setup. Default: 15000. */
	readonly generationReadyTimeoutMs?: number;
	/**
	 * Whether browser `offline` reports suspend automatic attempts. Host default: true.
	 * IDE Origin/Door is loopback — default **false** so OS offline does not pause Mux recovery.
	 */
	readonly followBrowserNetwork?: boolean;
}

export type IDshResolvedConnectionRecoveryConfig = Required<IDshConnectionRecoveryConfig>;

/**
 * IDE pre-chrome defaults. Timing matches Host `ConnectionRecoveryConfigSchema`;
 * `followBrowserNetwork` is false for the Origin carrier (Host schema still defaults true).
 */
export const DSH_CONNECTION_RECOVERY_DEFAULTS: IDshResolvedConnectionRecoveryConfig = {
	backoffBaseMs: 500,
	backoffFactor: 2,
	backoffMaxMs: 10_000,
	generationReadyWarnMs: 3_000,
	generationReadyTimeoutMs: 15_000,
	followBrowserNetwork: false,
};

/**
 * Validate recovery input and supply every timing default before starting work.
 * Mirrors Host `resolveConnectionConfig` without pulling schemastery into IDE.
 */
export function resolveDshConnectionConfig(
	config: IDshConnectionRecoveryConfig | unknown = {},
): IDshResolvedConnectionRecoveryConfig {
	const input = (config && typeof config === 'object' ? config : {}) as IDshConnectionRecoveryConfig;
	const resolved: IDshResolvedConnectionRecoveryConfig = {
		backoffBaseMs: finitePositive(input.backoffBaseMs, DSH_CONNECTION_RECOVERY_DEFAULTS.backoffBaseMs),
		backoffFactor: finiteMin(input.backoffFactor, 1, DSH_CONNECTION_RECOVERY_DEFAULTS.backoffFactor),
		backoffMaxMs: finitePositive(input.backoffMaxMs, DSH_CONNECTION_RECOVERY_DEFAULTS.backoffMaxMs),
		generationReadyWarnMs: finitePositive(input.generationReadyWarnMs, DSH_CONNECTION_RECOVERY_DEFAULTS.generationReadyWarnMs),
		generationReadyTimeoutMs: finitePositive(input.generationReadyTimeoutMs, DSH_CONNECTION_RECOVERY_DEFAULTS.generationReadyTimeoutMs),
		followBrowserNetwork: typeof input.followBrowserNetwork === 'boolean'
			? input.followBrowserNetwork
			: DSH_CONNECTION_RECOVERY_DEFAULTS.followBrowserNetwork,
	};
	if (!Number.isFinite(resolved.backoffFactor)) {
		throw new RangeError('connection recovery backoffFactor must be finite');
	}
	return resolved;
}

/** Host `ConnectionController.backoffCap`. */
export function dshConnectionBackoffCap(
	attempt: number,
	config: IDshResolvedConnectionRecoveryConfig = DSH_CONNECTION_RECOVERY_DEFAULTS,
): number {
	const { backoffBaseMs, backoffFactor, backoffMaxMs } = config;
	return Math.min(backoffMaxMs, backoffBaseMs * (backoffFactor ** Math.max(0, attempt - 1)));
}

/** Host `ConnectionController.backoffDelay` — 50–100% of the cap. */
export function dshConnectionBackoffDelay(
	attempt: number,
	config: IDshResolvedConnectionRecoveryConfig = DSH_CONNECTION_RECOVERY_DEFAULTS,
	random: () => number = Math.random,
): number {
	const cap = dshConnectionBackoffCap(attempt, config);
	return cap / 2 + random() * (cap / 2);
}

/** Official Host mux path (dsh-api-gateway REMOTE_STREAM_MUX_PATH). */
export const DSH_REMOTE_STREAM_MUX_PATH = '/api/remote.mux';

/** True when a WebSocket URL targets the official Host mux (or IDE door alias). */
export function isDshRemoteMuxUrl(url: string): boolean {
	try {
		const parsed = new URL(url, 'http://127.0.0.1');
		return parsed.pathname === DSH_REMOTE_STREAM_MUX_PATH
			|| parsed.pathname === DSH_DOOR.ws
			|| parsed.pathname.endsWith(DSH_REMOTE_STREAM_MUX_PATH);
	} catch {
		return url.includes('remote.mux') || url.includes(DSH_DOOR.ws);
	}
}

/**
 * Labels from Host `@deepseek-ai/dsh-client-ui-settings-general` locales (zh).
 * Keep identical so IDE pre-chrome chrome matches Host ConnectionIndicator copy.
 */
export const DSH_CONNECTION_LABELS_ZH = {
	error: '连接异常，刷新重试',
	connecting: '重新连接中',
	connected: '连接成功',
	reconnect: '连接异常，点击立即重连',
	restart: '连接中断，正在重试，点击立即重连',
} as const;

function finitePositive(value: number | undefined, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? value : fallback;
}

function finiteMin(value: number | undefined, min: number, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= min ? value : fallback;
}
