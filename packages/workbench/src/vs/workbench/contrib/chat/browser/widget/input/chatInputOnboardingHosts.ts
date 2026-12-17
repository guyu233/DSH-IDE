/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable, IDisposable } from '../../../../../../base/common/lifecycle.js';

/** PEEL: dictation onboarding host removed — no-op registration. */
export function registerChatInputOnboardingHosts(
	_noticeHost: unknown,
	_containers: unknown,
	_container: unknown,
	_focus: () => void,
	_dictationOnboardingService?: unknown,
): IDisposable {
	return Disposable.None;
}
