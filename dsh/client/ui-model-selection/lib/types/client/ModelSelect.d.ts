import type { PropsLocale, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { ModelSelectInjected } from './slots.ts';
/**
 * Render the composer model seat.
 * @param props - Composer lock, Session hooks, model directory, menu slots and locale.
 * @returns the trigger and, while open, the two-level menu.
 */
export declare function ModelSelect({ locked, available, directory, load, select, resolveText, t, renderSlot, useProjection, useMobile, useDocumentPortal }: ModelSelectInjected & PropsLocale<'model'> & Pick<PropsRuntime<'conversation.input.model'>, 'locked' | 'useProjection' | 'useMobile' | 'useDocumentPortal'> & Omit<PropsRenderSlots<'conversation.input.model.label' | 'conversation.input.model.teamIcon' | 'conversation.input.model.options' | 'conversation.input.model.pane'>, 'SessionProvider'>): import("react").JSX.Element | null;
//# sourceMappingURL=ModelSelect.d.ts.map