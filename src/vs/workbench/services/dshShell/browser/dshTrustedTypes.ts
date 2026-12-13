/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/** Handle of one shell mount: only reclaims what this layer added to the document. */
export interface IDshShellAttachment {
	dispose(): void;
	/** Present when the official native shell chrome was created for this boot. */
	readonly chrome?: import('./dshShellChrome.js').IDshShellChrome;
	/**
	 * True when bootstrap/shell scripts were torn down after a hard load failure.
	 * Soft style failures leave this false so compose can still portal.
	 */
	readonly bootFailed?: boolean;
}

/** The workbench CSP allows `require-trusted-types-for 'script'`; policy name is whitelisted. */
interface ITrustedPolicy {
	createScript(text: string): string;
	createHTML(text: string): string;
	createScriptURL(url: string): string;
}

const trustedPolicy: ITrustedPolicy | undefined = createBootPolicy();
createDefaultPolicy();

/** Shared Trusted Types policy for scripts loaded into the DSH surface document. */
export const dshTrustedPolicy = trustedPolicy;

/**
 * DSH's client bundle builds one small expression evaluator with `new Function`
 * at module load. `new Function` is an intrinsic sink and cannot be intercepted
 * by replacing `globalThis.Function`; the workbench CSP therefore needs a
 * default Trusted Types policy for the DSH document.
 */
function createDefaultPolicy(): void {
	const factory = (globalThis as unknown as {
		trustedTypes?: { createPolicy(name: string, rules: ITrustedPolicy): ITrustedPolicy };
	}).trustedTypes;
	try {
		factory?.createPolicy('default', {
			createScript: (text: string) => text,
			createHTML: (html: string) => html,
			createScriptURL: (url: string) => url,
		});
	} catch {
		// Already created in this document, or the CSP does not allow it.
	}
}

function createBootPolicy(): ITrustedPolicy | undefined {
	const factory = (globalThis as unknown as {
		trustedTypes?: { createPolicy(name: string, rules: ITrustedPolicy): ITrustedPolicy };
	}).trustedTypes;
	for (const name of ['dshBoot', 'dshBootFallback']) {
		try {
			return factory?.createPolicy(name, {
				createScript: (text: string) => text,
				createHTML: (html: string) => html,
				createScriptURL: (url: string) => url,
			});
		} catch {
			// A prior mount in the same document may already own this policy;
			// try the second name the CSP also allows.
		}
	}
	return undefined;
}
