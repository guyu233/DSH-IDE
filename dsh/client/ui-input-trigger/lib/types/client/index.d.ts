import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type MenuKey } from './locales.ts';
export type { MenuViewInjected } from './slots.ts';
export type { MenuViewProps } from './MenuView.tsx';
export type { MenuKey } from './locales.ts';
export type { InputTriggerController, InputTriggerControllerDeps, InputTriggerService, InputTriggerServiceContract, SourceRoster, DetectTrigger, ExactMatch, MenuEvent, MenuReduce, MenuState, TriggerHit, ArbitrateKey, ArbitrateOutcome, BeginCommandRequest, CandidateRequest, ClientSessionContext, CommandClaim, ConsumeTokenRequest, HeaderRequest, InsertReferenceRequest, PickOutcome, PickVia, ReferenceCodec, ReferenceInsert, InputTriggerCandidate, InputTriggerCrumb, InputTriggerPick, InputTriggerSource, SubmitAttachment, SubmitEnvelope, SubmitOutcome, TokenSpan, TriggerChar, TriggerGuard, TriggerPosition, } from '@deepseek-ai/dsh-client-input-trigger/client';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** The candidate menu's copy: group titles keyed by source name, the pending row, and the listbox aria. */
        'slash.menu': MenuKey;
    }
}
/** Required services: controller resolution reads the session scope tree; the menu copy is localized. */
export declare const inject: string[];
/**
 * Register MenuView into the input overlay once its declarer is up.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map