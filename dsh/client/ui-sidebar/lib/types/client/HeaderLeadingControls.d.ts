import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { SidebarRootInjected } from './contract/slots.ts';
/** Full props of the shell.leading occupant. */
export type HeaderLeadingControlsProps = PropsRuntime<'shell.leading'> & InjectFace<SidebarRootInjected> & PropsLocale<'sidebar'>;
/**
 * New Session control in the frame's window-chrome seat.
 * The frame mounts this seat for hidden sidebars and owns its placement.
 * Web leaves this seat empty; Desktop retains New Session.
 * @param props - Injected sidebar actions, the global access Hook, and the sidebar locale seat.
 * @returns New Session on Desktop while access allows `session/create`.
*/
export declare function HeaderLeadingControls({ startSession, trackEntryClick, useRemoteAccess, useShortcuts, t, }: HeaderLeadingControlsProps): import("react").JSX.Element;
//# sourceMappingURL=HeaderLeadingControls.d.ts.map