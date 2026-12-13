/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { ConfigurationTarget, IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { planDshHostThemeApply } from '../../../../services/dshShell/common/dshHostThemeApply.js';
import { getDshThemeBridge, type DshHostThemePreference } from '../../../../services/dshShell/common/dshThemeBridge.js';
import { IWorkbenchThemeService, ThemeSettings } from '../../../../services/themes/common/workbenchThemeService.js';

/**
 * DSH Appearance → workbench Color Theme.
 *
 * Product theme ownership is Host `ui-theme.preference` (light/dark/system).
 * This contribution installs the bridge applier so ui-layout AppFrame `theme/change`
 * keeps workbench chrome on Light/Dark 2026 (or OS auto-detect for system).
 */
export class DshThemeSyncContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshThemeSync';

	private applying = false;

	constructor(
		@IWorkbenchThemeService private readonly themeService: IWorkbenchThemeService,
		@IConfigurationService private readonly configurationService: IConfigurationService,
		@ILogService private readonly logService: ILogService,
	) {
		super();
		const bridge = getDshThemeBridge();
		if (!bridge) {
			this.logService.warn('[dsh-theme] bridge missing at sync contrib start');
			return;
		}
		bridge.setHostPreferenceApplier((preference) => {
			void this.applyPreference(preference);
		});
		this._register({
			dispose: () => bridge.setHostPreferenceApplier(undefined),
		});
	}

	private alreadyMatches(preference: DshHostThemePreference): boolean {
		const plan = planDshHostThemeApply(preference);
		const detect = !!this.configurationService.getValue(ThemeSettings.DETECT_COLOR_SCHEME);
		if (detect !== plan.detectColorScheme) {
			return false;
		}
		if (this.configurationService.getValue(ThemeSettings.PREFERRED_DARK_THEME) !== plan.preferredDark) {
			return false;
		}
		if (this.configurationService.getValue(ThemeSettings.PREFERRED_LIGHT_THEME) !== plan.preferredLight) {
			return false;
		}
		if (plan.colorTheme && this.themeService.getColorTheme().settingsId !== plan.colorTheme) {
			return false;
		}
		return true;
	}

	private async applyPreference(preference: DshHostThemePreference): Promise<void> {
		if (this.applying || this.alreadyMatches(preference)) {
			return;
		}
		this.applying = true;
		try {
			const plan = planDshHostThemeApply(preference);
			const target = ConfigurationTarget.USER;
			await this.configurationService.updateValue(ThemeSettings.PREFERRED_DARK_THEME, plan.preferredDark, target);
			await this.configurationService.updateValue(ThemeSettings.PREFERRED_LIGHT_THEME, plan.preferredLight, target);
			await this.configurationService.updateValue(ThemeSettings.DETECT_COLOR_SCHEME, plan.detectColorScheme, target);
			if (plan.colorTheme) {
				await this.themeService.setColorTheme(plan.colorTheme, ConfigurationTarget.USER);
			}
		} catch (err) {
			this.logService.error('[dsh-theme] failed to apply Host preference', preference, err);
		} finally {
			this.applying = false;
		}
	}
}

registerWorkbenchContribution2(DshThemeSyncContribution.ID, DshThemeSyncContribution, WorkbenchPhase.AfterRestored);
