import { ContactConfigFields } from './contact-config.js';
import z from '@deepseek-ai/schemastery';
import { OnboardingSettingsFields } from './onboarding-settings.js';
/** Configuration projected through the account plugin's shared form. */
export const Config = z.object({
    contactFormUrl: ContactConfigFields.contactFormUrl,
    contactSource: ContactConfigFields.contactSource,
    version: OnboardingSettingsFields.version.volatile(),
    step: OnboardingSettingsFields.step.volatile(),
    purpose: OnboardingSettingsFields.purpose.volatile(),
    process: OnboardingSettingsFields.process.volatile(),
    completion: OnboardingSettingsFields.completion.volatile(),
    usage: OnboardingSettingsFields.usage.volatile(),
    developerTools: OnboardingSettingsFields.developerTools.volatile(),
});
//# sourceMappingURL=config.js.map