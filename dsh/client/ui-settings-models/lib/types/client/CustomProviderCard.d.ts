/**
 * Creates a route only after validating its endpoint, protocol and models. The route ID determines the
 * settings path. Write the profile in one mutation and store its key separately through credentials.
 * Reasoning levels belong to individual models.
 * @see [Adding and deleting providers](../../README.md#adding-and-deleting-providers)
 */
import type { ReactNode } from 'react';
import type { ModelsOperations } from './operations.ts';
import type { en } from './locales.ts';
/** Props of {@link CustomProviderCard}. */
export interface CustomProviderCardProps {
    /** Route ids already declared, so the card refuses to shadow one. */
    taken: readonly string[];
    /** Wire protocols the adapter can serve, in the order it reports them. */
    protocols: readonly string[];
    /** Reasoning levels the adapter's schema accepts, in escalation order; empty shows no reasoning control. */
    reasoningLevels: readonly string[];
    /**
     * Revision of the `llm-pi-ai` user section this card opened at, sent with
     * the create so a route another tab declared meanwhile is a refusal rather
     * than a silent overwrite of its whole profile.
     */
    revision: number;
    /** The Host operations this card writes and interrogates through. */
    operations: ModelsOperations;
    /** Section copy. */
    t: (key: keyof typeof en) => string;
    /** Disable writes (read-only settings provider). */
    readOnly: boolean;
    /** Close the card; `changed` reports whether a provider was created. */
    onClose: (changed: boolean) => void;
    /**
     * Called once per change with whether the create or the list's endpoint
     * interrogation is in flight, so the owner can hold its surface still.
     */
    onBusyChange?: (busy: boolean) => void;
}
/**
 * Render the custom-provider creation card.
 * @param props - existing routes, protocol choices, wire faces, and copy.
 * @returns the creation card.
 */
export declare function CustomProviderCard(props: CustomProviderCardProps): ReactNode;
//# sourceMappingURL=CustomProviderCard.d.ts.map