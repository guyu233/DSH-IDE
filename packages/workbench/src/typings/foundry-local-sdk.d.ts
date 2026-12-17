/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * `foundry-local-sdk` is an optional native runtime (~146 MB unpacked) that is
 * provisioned on demand by the local transcription service; it is intentionally
 * not a package dependency, so the package ships no TypeScript declarations.
 *
 * The service imports it dynamically and guards every call, so this file only
 * has to name the surface it uses. Everything is `any`: the shapes come from the
 * native runtime at call time, and inventing them here would be worse than the
 * explicit unknown.
 */
declare module 'foundry-local-sdk' {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	export type FoundryLocalManager = any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	export type IModel = any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	export type LiveAudioTranscriptionSession = any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	export type LiveAudioTranscriptionResponse = any;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	export const FoundryLocalManager: any;
}
