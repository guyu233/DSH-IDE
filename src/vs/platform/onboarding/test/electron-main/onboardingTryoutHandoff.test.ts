/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { upcastPartial } from '../../../../base/test/common/mock.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../base/test/common/utils.js';
import { IEnvironmentMainService } from '../../../environment/electron-main/environmentMainService.js';
import { IWindowsMainService } from '../../../windows/electron-main/windows.js';
import { IOnboardingTryoutWindowRequest } from '../../common/onboardingTryoutHandoff.js';
import { OnboardingTryoutHandoff } from '../../electron-main/onboardingTryoutHandoff.js';

suite('OnboardingTryoutHandoff', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();
	const request: IOnboardingTryoutWindowRequest = { requestId: '01234567-89ab-4cde-8fab-0123456789ab', tryoutId: 'test.agentsExample', source: 'releaseNotes' };

	function createHandoff() {
		return store.add(new OnboardingTryoutHandoff(
			upcastPartial<IWindowsMainService>({}),
			upcastPartial<IEnvironmentMainService>({ args: { _: [] } }),
		));
	}

	test('rejects Agents-window tryouts as disabled in DSH-IDE', async () => {
		const handoff = createHandoff();
		await assert.rejects(handoff.open(42, request), /disabled in DSH-IDE/);
	});

	test('rejects invalid requests before the disabled check', async () => {
		const handoff = createHandoff();
		await assert.rejects(handoff.open(42, { ...request, requestId: 'not-a-uuid' }), /invalid/);
	});
});
