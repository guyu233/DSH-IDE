/** Show each active task on its bundle or its own built-in Plugins page. */
import type { Context } from '@deepseek-ai/cordis';
import type { ModelDirectoryResolver } from '@deepseek-ai/dsh-client-ui-model-selection/client';
import type { SettingsDescribeFace } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import { type AuxiliaryActions } from './AuxiliaryModels.tsx';
import type { ModelsSectionInjected } from './ModelsSection.tsx';
type PluginModelsInjected = AuxiliaryActions & {
    t: ModelsSectionInjected['t'];
    hooks: {
        catalog: ModelDirectoryResolver['catalogState'];
        settings: SettingsDescribeFace;
    };
};
type TaskPage = InjectFace<PluginModelsInjected> & (Pick<PropsRuntime<'plugins.bundle.settings'>, 'subject'> | (Pick<PropsRuntime<'plugins.item'>, 'view'> & {
    taskId: string;
}));
/**
 * @param props - active bundle or built-in task page and shared catalog.
 * @returns The plugin's task controls or a retry notice if its model settings cannot load.
 */
export declare function PluginModels(props: TaskPage): string | import("react").JSX.Element | null;
/**
 * Follow the existing model catalog so opening Plugins requires no provider or credential reads.
 * @param ctx - client context with the shared model directory.
 * @param injected - shared selectors, saving and localized copy.
 */
export declare function registerPluginModels(ctx: Context, injected: PluginModelsInjected): void;
export {};
//# sourceMappingURL=PluginModels.d.ts.map