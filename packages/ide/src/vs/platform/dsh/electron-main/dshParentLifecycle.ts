/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from 'electron';

/**
 * Bind the IDE main process lifetime to the DeepSeek Harness host.
 *
 * The plugin launches us with `DSH_PARENT_PID` / `--dsh-parent-pid=<pid>`.
 * When that Host PID disappears (Harness exit, crash, or Task Manager kill),
 * we quit so `code.lock`, user-data DB handles, and hardlinked runtime files
 * are released. The plugin also kills our process tree on dispose; this watch
 * covers the case where Cordis never runs plugin teardown.
 */

const POLL_MS = 1000;
const FORCE_EXIT_MS = 4000;

let installed = false;

function resolveParentPid(argv: readonly string[] = process.argv): number | undefined {
	const fromEnv = Number(process.env['DSH_PARENT_PID']);
	if (Number.isInteger(fromEnv) && fromEnv > 0) {
		return fromEnv;
	}

	for (const arg of argv) {
		if (arg.startsWith('--dsh-parent-pid=')) {
			const value = Number(arg.slice('--dsh-parent-pid='.length));
			if (Number.isInteger(value) && value > 0) {
				return value;
			}
		}
	}

	const eqIndex = argv.indexOf('--dsh-parent-pid');
	if (eqIndex >= 0 && eqIndex + 1 < argv.length) {
		const value = Number(argv[eqIndex + 1]);
		if (Number.isInteger(value) && value > 0) {
			return value;
		}
	}

	return undefined;
}

function isAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code !== 'ESRCH';
	}
}

function quitBecauseParentGone(parentPid: number): void {
	console.info(`[DSH] parent host pid=${parentPid} is gone; quitting IDE to release locks`);
	try {
		app.quit();
	} catch {
		// ignore
	}
	setTimeout(() => {
		try {
			app.exit(0);
		} catch {
			process.exit(0);
		}
	}, FORCE_EXIT_MS);
}

/**
 * Install once, as early as possible in the Electron main process.
 * No-op when not launched by the DSH plugin.
 */
export function installDshParentLifecycle(argv: readonly string[] = process.argv): number | undefined {
	if (installed) {
		return resolveParentPid(argv);
	}

	const parentPid = resolveParentPid(argv);
	if (parentPid === undefined) {
		return undefined;
	}

	installed = true;

	// Parent already gone before we started (stale launch / race).
	if (!isAlive(parentPid)) {
		quitBecauseParentGone(parentPid);
		return parentPid;
	}

	const timer = setInterval(() => {
		if (!isAlive(parentPid)) {
			clearInterval(timer);
			quitBecauseParentGone(parentPid);
		}
	}, POLL_MS);

	console.info(`[DSH] bound IDE lifetime to host pid=${parentPid} (poll=${POLL_MS}ms)`);
	return parentPid;
}
