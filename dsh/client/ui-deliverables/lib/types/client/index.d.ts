/**
 * Owns the turn's file cards, changes review tab and inline file mentions. Removing the plugin leaves
 * the chat list empty and the prose inert.
 * @see [Understand the implementation](../../README.md#understand-the-implementation)
 */
import './file-actions.ts';
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type DeliverablesKey } from './locales.ts';
export type { PresentedOpenOutcome, PresentedOpenFailure } from './present-open.ts';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** Changed-files card, review tab, delivery card, and file-mention copy. */
        'deliverables': DeliverablesKey;
    }
}
/** Required services for the tail-slot and tab-type registrations and their dictionaries. */
export declare const inject: string[];
/**
 * Client plugin body: register the dictionaries, the turn-tail entry, and the comparison tab type.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map