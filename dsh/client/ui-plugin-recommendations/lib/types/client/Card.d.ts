import type { SnapshotStore } from '@deepseek-ai/dsh-client-store';
import type { LocalizedText } from '@deepseek-ai/dsh-package-manifest';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
import type { ActionCardId } from '@deepseek-ai/dsh-action-cards/types';
import type { ActionCardBodyProps } from '@deepseek-ai/dsh-client-ui-action-cards/client';
import type { RecommendationDetails } from '@deepseek-ai/dsh-plugin-recommendations/types';
/** Catalog text the Host returned for an installed or installable plugin. */
export type CatalogDetails = Exclude<RecommendationDetails, {
    readonly status: 'refused';
}>;
/** Plugin-lifetime services the body uses besides the frame's props. */
export interface PluginCardServices {
    /** Catalog text by plugin name, kept for this plugin's lifetime so later cards of the same plugin render it at once. */
    readonly catalog: SnapshotStore<Readonly<Record<string, CatalogDetails>>>;
    /**
     * Read the current catalog text of a card's plugin.
     * @param sessionId - the displayed Session.
     * @param cardId - the card's id.
     * @returns the Host's answer, or undefined when the reply was lost.
     */
    readonly describe: (sessionId: SessionId, cardId: ActionCardId) => Promise<RecommendationDetails | undefined>;
    /** Refresh the visible card when the Host connection is re-established. */
    readonly subscribeReset: (listener: () => void) => () => void;
    /** Preview an official connector only while the Connectors section supplies its detail view. */
    readonly useConnectorPreview: () => ((packageName: string) => void) | undefined;
    /** Open the plugin's details page without enabling it; an official connector's page also connects its account. */
    readonly openDetails: (packageName: string) => void;
    /** Whether a request can reach the host on the current connection. */
    readonly connected: () => boolean;
    /** Announce a failed attempt only to the user who initiated it. */
    readonly reportFailure: (key: 'enableFailedToast' | 'installFailedToast' | 'dismissFailedToast' | 'transport' | RefusalKey | 'unconfirmed') => void;
    /** Pick the interface language's text. */
    readonly resolveText: (text: LocalizedText) => string;
}
/** Body props: the frame's card props plus the plugin-lifetime services. */
export type PluginCardProps = ActionCardBodyProps<'pluginRecommendations'> & PluginCardServices;
/** Refusal reasons with their own copy; any other reason reads as unavailable. */
declare const REASON_KEYS: readonly ["unknown", "unavailable", "access-denied", "not-live-root", "closing"];
type RefusalKey = typeof REASON_KEYS[number];
/**
 * Display one plugin card: its current catalog title and description, the user's choice and its outcome.
 * Until the plugin's first catalog lookup returns, a placeholder line and the disabled actions hold the final layout;
 * after each action the card looks the plugin up again and keeps its current text until the answer arrives.
 * A successful reconnect lookup clears the previous local action error without changing the recorded decision.
 * A lost lookup preserves cached details and actions. Without cached details, the card shows its identity alone.
 * An unnamed card shows the frame's fallback. Installed connectors open their bundle details even when Connectors is off. Only the
 * pre-installation preview requires Connectors. A failed installation that reported blocked install scripts offers to allow them. An
 * enabled official connector offers its account connection beside the plugin details, unless the card was dismissed or
 * its last decision failed.
 * @param props - card, state, actions and plugin-lifetime services.
 * @returns the card body.
 */
export declare function PluginCardBody({ proposal, decision, sessionId, fallback, act, catalog, describe, subscribeReset, openDetails, useConnectorPreview, connected, reportFailure, resolveText, t, }: PluginCardProps): string | number | bigint | boolean | import("react").JSX.Element | Iterable<import("react").ReactNode> | Promise<string | number | bigint | boolean | Iterable<import("react").ReactNode> | import("react").ReactElement<unknown, string | import("react").JSXElementConstructor<any>> | import("react").ReactPortal | null | undefined> | null | undefined;
export {};
//# sourceMappingURL=Card.d.ts.map