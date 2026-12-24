/**
 * Registers one composer for generic questions and plan decisions. Both presentations read the same
 * pending request and use the same answer channel.
 * @see [The plan-review card](../../README.md#the-plan-review-card)
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type QuestionKey } from './locales.ts';
export type { PendingQuestion, PlanReview, QuestionAnswer, QuestionComposerProps, QuestionWait, } from './contract/slots.ts';
export type { QuestionKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** The question composer's copy. */
        question: QuestionKey;
    }
}
/** Required services: Agent scopes, Remote Events, Session UI, Slot registry, conversation nodes, and copy. */
export declare const inject: string[];
/**
 * Client plugin body: register the `question` dictionaries, the question
 * composer into the composer chain, and the late-reply conversation node.
 * Zero business face — data and verbs live on the matched carrier; t rides
 * the standard locale seat.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map