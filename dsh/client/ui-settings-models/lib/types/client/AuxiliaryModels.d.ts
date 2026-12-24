import type { ModelCatalog } from '@deepseek-ai/dsh-api-settings-controller/types';
import type { SettingsNamespaceView, SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client';
import type { SettingsSchemaOperations } from './schema-operations.ts';
import type { ModelsSectionInjected } from './ModelsSection.tsx';
import type { ModelsOperations, SettingsWriteOutcome } from './operations.ts';
import type { AuxiliarySettings, ModelsSettingsStore } from './store.ts';
type Task = NonNullable<ModelCatalog['auxiliarySlots']>[number];
/** Page-owned reads and writes behind the auxiliary selectors. */
export type AuxiliaryActions = {
    schema: SettingsSchemaOperations;
    slotLabel: ModelsSettingsStore['slotLabel'];
    pickerGroups: ModelsSettingsStore['pickerGroups'];
    reload: ModelsSettingsStore['reloadAuxiliary'];
    save: (namespace: SettingsNamespaceView, edits: SettingsPathOpView[]) => Promise<SettingsWriteOutcome>;
};
/**
 * Use the same revision checks for the shared default and plugin overrides.
 * @param controller - Models page and shared settings mirror.
 * @param operations - Host configuration writer.
 * @returns Settings schema operations, localized labels and the save action.
 */
export declare function auxiliaryActions(controller: ModelsSettingsStore, operations: ModelsOperations): Omit<AuxiliaryActions, 'reload'>;
type Props = AuxiliaryActions & {
    tasks?: readonly (Task & {
        namespace: SettingsNamespaceView;
    })[] | undefined;
    data: AuxiliarySettings | undefined;
    readOnly: boolean;
    loading: boolean;
    t: ModelsSectionInjected['t'];
};
/**
 * Edit the shared default or the tasks of a single plugin. A model change clears that row's effort.
 * @param props - Confirmed settings, available models and revision-checked writer.
 * @returns The default and the tasks registered by running plugins.
 */
export declare function AuxiliaryModels({ tasks, data, readOnly, loading, t, reload, slotLabel, pickerGroups, save, schema }: Props): import("react").JSX.Element | null;
export {};
//# sourceMappingURL=AuxiliaryModels.d.ts.map