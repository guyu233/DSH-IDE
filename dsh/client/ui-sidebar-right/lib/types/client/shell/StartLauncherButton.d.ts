/**
 * IDE conversation-header Start doorway: left of the Session list toggle.
 * The Menu card is a pure launcher (GuideLauncher); picking an entry reveals
 * the Rightbar editor tab and opens that kind — never mounts a tool body here.
 */
import { type ReactNode } from 'react';
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client';
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { SidebarRightGuideBox } from '../tab-registry.ts';
import type { SidebarRightOpenTabOptions } from '../service.ts';
/** Event: open this Start card (optional external triggers). */
export declare const OPEN_START_LAUNCHER = "dsh-ide:open-start-launcher";
/** Injected guide catalog + navigation face for the header launcher. */
export interface StartLauncherInjected {
    readonly hooks: {
        readonly shortcuts: ObservableSnapshot<readonly ShortcutCatalogEntry[]>;
        readonly guideEntries: ObservableSnapshot<readonly SidebarRightGuideBox[]>;
        readonly entryPins: ObservableSnapshot<readonly string[]>;
        readonly entryActions: ObservableSnapshot<boolean>;
    };
    readonly setPinned: (id: string, pinned: boolean) => void;
    readonly openTab: (kind: string, options?: SidebarRightOpenTabOptions) => void;
}
/** Header utility props. */
export type StartLauncherButtonProps = PropsRuntime<'conversation.session.header.utilities'> & InjectFace<StartLauncherInjected> & PropsLocale<'sidebarRight'>;
/**
 * Compass control that opens the Start launcher card in the IDE shell only.
 * Card rows are preview-sized; More opens the full Start page in Rightbar.
 */
export declare function StartLauncherButton({ useGuideEntries, useEntryPins, useShortcuts, useEntryActions, setPinned, openTab, t, }: StartLauncherButtonProps): ReactNode;
//# sourceMappingURL=StartLauncherButton.d.ts.map