/** Shared account settings schema used by the Host plugin and Client tests. */
import type { Volatile } from '@deepseek-ai/cordis';
import { type ContactConfig } from './contact-config.ts';
import z from '@deepseek-ai/schemastery';
import { type OnboardingStep, type OnboardingPurpose, type OnboardingProcess } from './onboarding-settings.ts';
/** Public contact options and live device-local onboarding progress. */
export interface Config extends ContactConfig {
    /** Onboarding progress format version. */
    version: Volatile<1>;
    /** Last accepted onboarding page. */
    step: Volatile<OnboardingStep>;
    /** Selected work scenario. */
    purpose?: Volatile<OnboardingPurpose | null | undefined>;
    /** Selected transcript detail. */
    process?: Volatile<OnboardingProcess | null | undefined>;
    /** Completion reason, absent until completion. */
    completion?: Volatile<'completed' | 'skipped' | 'api-key' | null | undefined>;
    /** Selected usage detail. */
    usage: Volatile<'compact' | 'detailed'>;
    /** Selected developer-tool visibility. */
    developerTools: Volatile<boolean>;
}
/** Configuration projected through the account plugin's shared form. */
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    contactFormUrl: z<string, string, "defined">;
    contactSource: z<string, string, "defined">;
    version: z<1, 1, "volatile-defined">;
    step: z<"credit" | "done" | "process" | "purpose" | "welcome", "credit" | "done" | "process" | "purpose" | "welcome", "volatile-defined">;
    purpose: z<"both" | "development" | "office" | null, "both" | "development" | "office" | null, "volatile">;
    process: z<"compact" | "detailed" | "standard" | null, "compact" | "detailed" | "standard" | null, "volatile">;
    completion: z<"api-key" | "completed" | "skipped" | null, "api-key" | "completed" | "skipped" | null, "volatile">;
    usage: z<"compact" | "detailed", "compact" | "detailed", "volatile-defined">;
    developerTools: z<boolean, boolean, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    contactFormUrl: z<string, string, "defined">;
    contactSource: z<string, string, "defined">;
    version: z<1, 1, "volatile-defined">;
    step: z<"credit" | "done" | "process" | "purpose" | "welcome", "credit" | "done" | "process" | "purpose" | "welcome", "volatile-defined">;
    purpose: z<"both" | "development" | "office" | null, "both" | "development" | "office" | null, "volatile">;
    process: z<"compact" | "detailed" | "standard" | null, "compact" | "detailed" | "standard" | null, "volatile">;
    completion: z<"api-key" | "completed" | "skipped" | null, "api-key" | "completed" | "skipped" | null, "volatile">;
    usage: z<"compact" | "detailed", "compact" | "detailed", "volatile-defined">;
    developerTools: z<boolean, boolean, "volatile-defined">;
}>>, "plain">;
//# sourceMappingURL=config.d.ts.map