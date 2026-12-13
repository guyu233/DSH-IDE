import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The card that declares a provider pi-ai does not ship — a gateway, a
 * self-hosted server, or a provider newer than the installed catalog.
 *
 * This is a create, not an edit, which is why it is its own form rather than
 * the provider editor with extra fields: the route id is being *chosen* here,
 * and the settings address does not exist until it is. It renders as the
 * custom-API panel of the section's add card; the card's mode switch names it
 * when both modes are offered, and with the custom mode alone the card shows
 * this form directly. One `settings.mutate` sets the whole profile at
 * `providers.<route>`; the key travels separately through `credentials/set`
 * under the reference the profile records, exactly as an existing provider's
 * key does.
 *
 * The three fields a hand-declared route cannot default — endpoint, protocol,
 * and at least one model — are required here rather than at load. Create
 * checks the card: each unmet requirement is marked on its own field, the
 * keyboard moves to the first one, and nothing is written.
 *
 * There is deliberately no provider-scoped reasoning-effort control, here or
 * on the editor card: effort is a per-MODEL capability, and the models under
 * one provider disagree about it, so a provider-scoped control can only be set
 * to a value some of them reject. Each model row of a hand-declared route
 * declares its own `reasoningEfforts` instead, and the composer's model picker
 * offers each model those levels.
 */
import { useCallback, useEffect, useState } from 'react';
import { apiKeyFailure } from "./apiKey.js";
import { ApiKeyInput } from "./ApiKeyInput.js";
import { EditorFooter } from "./EditorFooter.js";
import { validateDeepSeekModels } from "./DeepSeekModelsEditor.js";
import { ModelListEditor } from "./ModelListEditor.js";
import { validateReasoningEfforts } from "./ModelReasoningEfforts.js";
import { deriveKeyRef } from "./store.js";
import { useInvalidFocus } from "./useInvalidFocus.js";
import { protocolLabel } from "./protocol-label.js";
import { protocolNeedsKey, protocolReasoningLevels } from "./protocol-rules.js";
import styles from './ModelsSection.module.css';
/** The settings namespace a hand-declared provider is written into. */
const NS = 'llm-pi-ai';
/**
 * A route id usable as a settings key AND as the stem of a credential name.
 * The leading letter is the second half of that: `deriveKeyRef` uppercases the
 * id and replaces every non-alphanumeric run with `_`, and a credential
 * reference is a POSIX shell identifier, which cannot start with a digit. A
 * digit-leading id passes every check this card makes and then fails at the
 * credential seam with a raw regular expression the user cannot act on.
 */
const ROUTE_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
/**
 * Endpoint examples for protocols whose SDK expects a different base than an
 * OpenAI-compatible `/v1`: Anthropic's SDK appends `/v1/messages`, and the
 * Gemini protocol expects the API version in the base URL.
 */
const BASE_URL_PLACEHOLDERS = {
    'anthropic-messages': 'customAnthropicBaseUrlPlaceholder',
    'google-generative-ai': 'customGeminiBaseUrlPlaceholder',
};
function isHttpUrl(value) {
    try {
        const protocol = new URL(value).protocol;
        return protocol === 'http:' || protocol === 'https:';
    }
    catch {
        return false;
    }
}
/**
 * Render the custom-provider creation card.
 * @param props - existing routes, protocol choices, wire faces, and copy.
 * @returns the creation card.
 */
export function CustomProviderCard(props) {
    const { taken, protocols, reasoningLevels, operations, t, onBusyChange, onClose } = props;
    // The write is checked against the revision on which this draft was opened.
    const [openedAt] = useState(() => props.revision);
    const [route, setRoute] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [baseURL, setBaseURL] = useState('');
    const [protocol, setProtocol] = useState(protocols[0] ?? '');
    const [keyDraft, setKeyDraft] = useState('');
    const [models, setModels] = useState([]);
    const [busy, setBusy] = useState(false);
    const [listBusy, setListBusy] = useState(false);
    useEffect(() => { onBusyChange?.(busy || listBusy); }, [busy, listBusy, onBusyChange]);
    const [failure, setFailure] = useState(undefined);
    /**
     * The profile write landed. Only the key write can still be outstanding, so
     * the fields that describe the provider are settled and the retry path is
     * the credential alone.
     */
    const [committed, setCommitted] = useState(false);
    /** Refused creates so far, and the requirements the last one found unmet. */
    const [refused, setRefused] = useState({ attempt: 0, unmet: new Set() });
    const card = useInvalidFocus(refused.attempt);
    const disabled = props.readOnly || busy;
    /** Everything but the key stops being editable once the provider exists. */
    const profileDisabled = disabled || committed;
    const routeInvalid = route.length > 0 && !ROUTE_PATTERN.test(route);
    const routeTaken = taken.includes(route);
    const normalizedBaseURL = baseURL.trim();
    const baseUrlInvalid = baseURL.length > 0 && !isHttpUrl(normalizedBaseURL);
    // Rows are checked by the same per-row validator the editor cards use, so a
    // bad row is named by its position here too. Capacities have route-level
    // fallbacks; what a route cannot default is at least one model. Every row of
    // this hand-declared route edits its reasoning levels, so they are checked too.
    const reasoning = protocolReasoningLevels(protocol, reasoningLevels);
    const modelFailure = validateDeepSeekModels(models)
        ?? validateReasoningEfforts(models, reasoning.levelsOnly ? reasoning.levels : undefined);
    // A blank key is a legal choice only where the protocol can authenticate without one.
    const keyMissing = protocolNeedsKey(protocol) && keyDraft.trim().length === 0;
    const keyFailure = keyMissing ? 'keyRequired' : apiKeyFailure(keyDraft);
    // The typed key with paste whitespace removed. A blank field yields an empty
    // string, which the create path reads as "no key supplied" — a route may
    // legitimately authenticate through the provider's own ambient discovery.
    const keyValue = keyDraft.trim();
    /** The requirements a blank or untouched field leaves unmet, which only a refused create reports. */
    const unmet = new Set([
        ...route.length === 0 ? ['route'] : [],
        ...normalizedBaseURL.length === 0 ? ['baseURL'] : [],
        ...models.length === 0 ? ['models'] : [],
        ...keyMissing ? ['key'] : [],
    ]);
    const ready = unmet.size === 0 && !routeInvalid && !routeTaken && !baseUrlInvalid
        && modelFailure === undefined && keyFailure === undefined;
    /** Whether the last refused create found this requirement unmet and it still is. */
    const reported = (requirement) => refused.unmet.has(requirement) && unmet.has(requirement);
    /** Perform the create, returning a failure message or undefined. */
    const createOnce = async () => {
        const keyRef = deriveKeyRef(route);
        const storesKey = keyValue.length > 0;
        if (!committed) {
            const profile = {
                ...displayName.length === 0 ? {} : { displayName },
                // The profile names the conventional reference only when this card is
                // about to store a key, matching the editor: a route declared with the
                // key left blank keeps its provider-native auth path (a credential
                // chain, ADC) instead of resolving a reference nothing ever sets.
                ...storesKey ? { apiKeyEnv: keyRef } : {},
                api: protocol,
                baseURL: normalizedBaseURL,
                models: models.map(model => ({ ...model })),
            };
            // `taken` is a snapshot too, so the id check alone cannot see a route
            // declared after this card opened; the revision makes that race a
            // `settings-conflict` instead of a write over the other profile.
            const written = await operations.writeSettings(NS, [{ op: 'set', path: ['providers', route], value: profile }], openedAt);
            if (written.kind !== 'written') {
                return written.kind === 'conflict' ? t('conflict') : written.message;
            }
            // The provider now exists. A retry after the key write below fails must
            // not re-run this mutate: the revision it holds is the one this write
            // just superseded, so the Host would answer `settings-conflict` and the
            // key could never be stored from this card at all.
            setCommitted(true);
        }
        if (storesKey) {
            const stored = await operations.storeCredential(keyRef, keyValue);
            // The profile landed; saying the key did not is the only honest report,
            // and the retry above now goes straight back to this write.
            if (stored !== undefined)
                return stored;
        }
        return undefined;
    };
    const create = async () => {
        setBusy(true);
        setFailure(undefined);
        try {
            const outcome = await createOnce();
            if (outcome !== undefined) {
                setFailure(outcome);
                return;
            }
            onClose(true);
        }
        finally {
            setBusy(false);
        }
    };
    const onKeyChange = useCallback((event) => {
        setKeyDraft(event.target.value);
    }, []);
    const cancel = useCallback(() => { onClose(committed); }, [committed, onClose]);
    const submit = useCallback(() => {
        if (ready)
            void create();
        else
            setRefused({ attempt: refused.attempt + 1, unmet });
    }, [create, ready, refused.attempt, unmet]);
    return (_jsxs("div", { ref: card, className: styles['editor'], "data-footer-note": failure !== undefined || undefined, children: [_jsxs("div", { className: styles['fieldPair'], children: [_jsxs("div", { className: styles['field'], children: [_jsx("span", { className: styles['fieldLabel'], children: t('customRoute') }), _jsx("input", { className: styles['input'], type: "text", value: route, placeholder: "acme-gateway", "aria-label": t('customRoute'), "aria-invalid": routeInvalid || routeTaken || reported('route'), disabled: profileDisabled, onChange: (event) => { setRoute(event.target.value); } }), routeInvalid || routeTaken || reported('route')
                                ? _jsx("p", { className: styles['error'], children: t(routeTaken ? 'customRouteTaken' : 'customRouteInvalid') })
                                : _jsx("p", { className: styles['advancedHint'], children: t('customRouteHint') })] }), _jsxs("div", { className: styles['field'], children: [_jsx("span", { className: styles['fieldLabel'], children: t('customDisplayName') }), _jsx("input", { className: styles['input'], type: "text", value: displayName, placeholder: route.length === 0 ? t('customDisplayName') : route, "aria-label": t('customDisplayName'), disabled: profileDisabled, onChange: (event) => { setDisplayName(event.target.value); } })] })] }), _jsxs("div", { className: styles['fieldPair'], children: [_jsxs("div", { className: styles['field'], children: [_jsx("span", { className: styles['fieldLabel'], children: t('customApi') }), _jsx("select", { className: `${styles['input']} ${styles['selectInput']}`, value: protocol, "aria-label": t('customApi'), disabled: profileDisabled, onChange: (event) => { setProtocol(event.target.value); }, children: protocols.map(choice => _jsx("option", { value: choice, children: protocolLabel(t, choice) }, choice)) })] }), _jsxs("div", { className: styles['field'], children: [_jsx("span", { className: styles['fieldLabel'], children: t('baseUrl') }), _jsx("input", { className: styles['input'], type: "text", value: baseURL, placeholder: t(BASE_URL_PLACEHOLDERS[protocol] ?? 'customBaseUrlPlaceholder'), "aria-label": t('baseUrl'), "aria-invalid": baseUrlInvalid || reported('baseURL'), disabled: profileDisabled, onChange: (event) => { setBaseURL(event.target.value); } }), baseUrlInvalid ? _jsx("p", { className: styles['error'], children: t('customBaseUrlInvalid') }) : null, reported('baseURL') && !baseUrlInvalid ? _jsx("p", { className: styles['error'], children: t('customNeedsBaseUrl') }) : null] })] }), _jsxs("div", { className: styles['field'], children: [_jsx("span", { className: styles['fieldLabel'], children: t('keyInput') }), _jsx(ApiKeyInput, { t: t, value: keyDraft, placeholder: t('keyPlaceholder'), "aria-label": t('keyInput'), invalid: keyFailure !== undefined && (!keyMissing || reported('key')), required: protocolNeedsKey(protocol), disabled: disabled, onChange: onKeyChange }), keyFailure === undefined
                        ? null
                        : _jsx("p", { className: styles[keyMissing && !reported('key') ? 'advancedHint' : 'error'], children: t(keyFailure === 'keyBlank' ? 'keyBlankNew' : keyFailure) })] }), _jsx(ModelListEditor, { models: models, onChange: setModels, collapsible: false, attempt: refused.attempt, listFailure: reported('models') ? t('customNeedsModels') : undefined, reasoningLevels: reasoning.levels, reasoningLevelsOnly: reasoning.levelsOnly, probe: {
                    settingsNs: NS,
                    baseURL: normalizedBaseURL,
                    api: protocol,
                    ...keyValue.length === 0 ? {} : { apiKey: keyValue },
                }, probeBlocked: baseUrlInvalid
                    ? 'customBaseUrlInvalid'
                    : keyFailure === 'keyBlank' ? 'keyBlankNew' : keyFailure, operations: operations, t: t, disabled: profileDisabled, onBusyChange: setListBusy }), _jsx(EditorFooter, { t: t, busy: busy, sticky: true, submitDisabled: disabled, submitLabelKey: "create", submitBusyLabelKey: "creating", onCancel: cancel, onSubmit: submit, children: failure !== undefined ? _jsx("p", { className: styles['error'], children: failure }) : null })] }));
}
//# sourceMappingURL=CustomProviderCard.js.map