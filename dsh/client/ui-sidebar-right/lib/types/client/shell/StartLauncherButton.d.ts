/** IDE conversation-header compass: opens the Start/rightbar guide editor tab. */
import { type ReactNode } from 'react';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { SidebarRightOpenTabOptions } from '../service.ts';
/** Injected navigation face for the header compass. */
export interface StartLauncherInjected {
    readonly openTab: (kind: string, options?: SidebarRightOpenTabOptions) => void;
}
/** Header utility props. */
export type StartLauncherButtonProps = PropsRuntime<'conversation.session.header.utilities'> & InjectFace<StartLauncherInjected> & PropsLocale<'sidebarRight'>;
/** Directly open/reveal the Start tab in the IDE shell; no launcher card. */
export declare function StartLauncherButton({ openTab, t }: StartLauncherButtonProps): ReactNode;
//# sourceMappingURL=StartLauncherButton.d.ts.map