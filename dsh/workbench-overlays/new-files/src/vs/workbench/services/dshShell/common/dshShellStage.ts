/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Boot / mount stages written to the native shell host as `data-dsh-shell-stage`.
 *
 * Order matches `mountDshNativeShell` + chrome reveal:
 * `surface → module-loader → bootstrap → shell → blocks` (or `failed`).
 */

export const DSH_SHELL_STAGE_ATTR = 'data-dsh-shell-stage';

/** Selector for the parked / native shell host that carries the stage attribute. */
export const DSH_SHELL_HOST_SELECTOR = '[data-dsh-shell="native"]';

export const DSH_SHELL_STAGES = [
	'surface',
	'module-loader',
	'bootstrap',
	'shell',
	'blocks',
	'failed',
] as const;

export type DshShellStage = (typeof DSH_SHELL_STAGES)[number];

const STAGE_SET = new Set<string>(DSH_SHELL_STAGES);

/** Parse a raw `data-dsh-shell-stage` value; unknown tokens yield `undefined`. */
export function parseDshShellStage(value: string | null | undefined): DshShellStage | undefined {
	if (value === undefined || value === null || value === '') {
		return undefined;
	}
	return STAGE_SET.has(value) ? value as DshShellStage : undefined;
}

/** Read the stage attribute from a shell host element. */
export function readDshShellStage(host: HTMLElement | null | undefined): DshShellStage | undefined {
	if (!host) {
		return undefined;
	}
	return parseDshShellStage(host.getAttribute(DSH_SHELL_STAGE_ATTR) ?? host.dataset.dshShellStage);
}

/** Find the native shell host under `root` and return its stage, if any. */
export function readDshShellStageFromRoot(root: ParentNode): DshShellStage | undefined {
	const host = root.querySelector<HTMLElement>(DSH_SHELL_HOST_SELECTOR);
	return readDshShellStage(host);
}

/**
 * Compact ops label: `stage · phase`, or just the part that exists.
 * Callers localize the surrounding product name / aria text.
 */
export function composeDshShellStatusDetail(
	stage: DshShellStage | undefined,
	phase: string | undefined,
): string {
	const parts: string[] = [];
	if (stage !== undefined) {
		parts.push(stage);
	}
	if (phase !== undefined && phase !== '') {
		parts.push(phase);
	}
	return parts.join(' · ');
}
