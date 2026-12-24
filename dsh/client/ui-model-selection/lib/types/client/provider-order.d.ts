/** Display names and selectable model metadata shared by chat and settings. */
import type { ModelProviderGroup } from '@deepseek-ai/dsh-api-settings-controller/types';
/**
 * Group models for a picker without dropping provider-advertised effort choices.
 * @param groups - Host catalog with each model's advertised reasoning levels.
 * @param accountName - Localized account label in the current UI language.
 * @returns Account and API-key models first, retaining other providers' order and each model's effort order.
 */
export declare function pickerGroups(groups: readonly ModelProviderGroup[], accountName: string): ModelProviderGroup[];
//# sourceMappingURL=provider-order.d.ts.map