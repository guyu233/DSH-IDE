/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * DSH-IDE peel: full onboarding scenario engine unused, but leftover stock
 * contributions still inject IOnboardingScenarioService. Keep a Null singleton.
 */

import { CancellationToken } from '../../../../base/common/cancellation.js';
import { Event } from '../../../../base/common/event.js';
import { observableValue } from '../../../../base/common/observable.js';
import { InstantiationType, registerSingleton } from '../../../../platform/instantiation/common/extensions.js';
import { IOnboardingScenario, OnboardingOutcome } from '../common/onboardingScenario.js';
import { IOnboardingScenarioService } from '../common/onboardingScenarioService.js';

class NullOnboardingScenarioService implements IOnboardingScenarioService {
	declare readonly _serviceBrand: undefined;

	readonly isPresenting = observableValue('nullOnboarding.isPresenting', false);
	readonly onDidReachWouldShow = Event.None;

	start(): void { /* no-op */ }

	async runScenario(_id: string, _token?: CancellationToken): Promise<OnboardingOutcome> {
		return OnboardingOutcome.Skipped;
	}

	getScenarios(): readonly IOnboardingScenario[] {
		return [];
	}

	hasBeenShown(_id: string): boolean {
		return true;
	}

	shouldShowNudge(_id: string): boolean {
		return false;
	}

	reset(_id: string): void { /* no-op */ }
	resetAll(): void { /* no-op */ }
}

registerSingleton(IOnboardingScenarioService, NullOnboardingScenarioService, InstantiationType.Delayed);
