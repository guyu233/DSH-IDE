import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Settings shell root: the sidebar-foot trigger row plus the centered modal
 * panel with the section nav rail. In browsers below 768px the panel fills
 * the viewport and the rail turns into a horizontal strip; Windows and macOS
 * desktop windows retain the rail
 * (SettingsRoot.module.css). The shell is a pure composition face —
 * slot-owned text (trigger label, panel title, close label, sections) arrives
 * from registrants through slots; accessible names resolve from localized
 * content (trigger: shell locale; dialog: aria-labelledby the title node;
 * close: visually-hidden slot text). Modal open state and the active section
 * id belong to the declared owner store; the onboarding coordinator mounts
 * exactly one ordered registrant while the sessions-derived empty-Hero fact
 * is active. Visible dialog chrome belongs to the step, so a
 * mounted-but-deciding step paints nothing here.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { ConnectionIndicator, Tooltip, useModalLayer, IconAgentPresetOutlineMedium, IconArchiveOutlineMedium, IconCloseOutlineRegular, IconDataOutlineMedium, IconPersonalizationOutlineMedium, IconRemoteConnectionOutlineMedium, IconSettingsOutlineMedium, IconUserOutlineMedium, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './SettingsRoot.module.css';
import { DesktopUpdateIndicator } from "./DesktopUpdateIndicator.js";
const RECOVERY_CONFIRMATION_MS = 2_000;
/** Minimum visible time for the connecting pill; shorter attempts read as flicker. */
const CONNECTING_MIN_VISIBLE_MS = 800;
/** DSH_IDE_SETTINGS_HOST: editor tab publishes the mount; do not body-portal under IDE. */
const DSH_SETTINGS_HOST_GLOBAL = '__DSH_IDE_SETTINGS_HOST__';
const DSH_OPEN_SETTINGS_EDITOR_EVENT = 'dsh-ide:open-settings-editor';
const DSH_SETTINGS_HOST_READY_EVENT = 'dsh-ide:settings-host-ready';
const DSH_SETTINGS_CLOSED_EVENT = 'dsh-ide:settings-closed';
/** IDE editor tab asks Host store to close — no DOM close-button sniff. */
const DSH_REQUEST_CLOSE_SETTINGS_EVENT = 'dsh-ide:request-close-settings';
function readSettingsEditorHost() {
    const host = globalThis[DSH_SETTINGS_HOST_GLOBAL];
    return host instanceof HTMLElement && host.isConnected ? host : undefined;
}
/** Portal SettingsPanel into the IDE editor host instead of document.body. */
function IdeSettingsPortal({ children }) {
    const [host, setHost] = useState(() => readSettingsEditorHost());
    useEffect(() => {
        const sync = () => { setHost(readSettingsEditorHost()); };
        sync();
        window.addEventListener(DSH_SETTINGS_HOST_READY_EVENT, sync);
        return () => { window.removeEventListener(DSH_SETTINGS_HOST_READY_EVENT, sync); };
    }, []);
    const [layer] = useState(() => {
        const wrapper = document.createElement('div');
        wrapper.setAttribute('data-document-portal', '');
        wrapper.setAttribute('data-dsh-settings-portal', '');
        wrapper.style.display = 'contents';
        return wrapper;
    });
    useLayoutEffect(() => {
        if (!host) {
            return;
        }
        if (layer.parentElement !== host) {
            host.append(layer);
        }
        return () => { layer.remove(); };
    }, [host, layer]);
    if (!host) {
        return null;
    }
    return createPortal(children, layer);
}
/** Nav glyph by section id; unknown ids fall back to the settings gear. */
function navIcon(id) {
    if (id === 'account')
        return _jsx(IconUserOutlineMedium, { size: 16 });
    if (id === 'models')
        return _jsx(IconDataOutlineMedium, { size: 16 });
    if (id === 'agent-presets')
        return _jsx(IconAgentPresetOutlineMedium, { size: 16 });
    if (id === 'plugins')
        return _jsx(IconPersonalizationOutlineMedium, { size: 16 });
    if (id === 'archived-sessions')
        return _jsx(IconArchiveOutlineMedium, { size: 16 });
    if (id === 'remote-connection')
        return _jsx(IconRemoteConnectionOutlineMedium, { size: 16 });
    return _jsx(IconSettingsOutlineMedium, { size: 16 });
}
/**
 * Settings panel: Desktop uses a body modal (mask + centered dialog); IDE embeds
 * the same seats as a fill panel inside `__DSH_IDE_SETTINGS_HOST__`.
 */
function SettingsPanel({ rows, renderSlot, renderFactorySlot, activeId, onSelect, onClose, embedded = false }) {
    // Entries can unmount underneath the requested id, so the render-time
    // projection falls back to the first row when the id is gone.
    const active = rows.find(r => r.id === activeId)?.id ?? rows[0]?.id;
    const titleId = useId();
    const panel = useRef(null);
    useModalLayer(panel, true, onClose);
    const dialog = (_jsxs("div", { ref: panel, tabIndex: -1, "data-shortcut-modal": "settings", "data-dsh-settings-embedded": embedded ? '' : undefined, className: clsx(css.panel, embedded && css.embedded), role: "dialog", "aria-modal": embedded ? undefined : true, "aria-labelledby": titleId, children: [_jsx("div", { className: css.navTitle, id: titleId, tabIndex: -1, "data-modal-autofocus": active === undefined ? '' : undefined, children: renderSlot('settings.header', {}) }), _jsx("nav", { className: css.nav, children: _jsx("div", { className: css.navList, children: rows.map(row => (_jsxs("button", { type: "button", className: clsx(css.navCell, row.id === active && css.active), "aria-current": row.id === active ? 'true' : undefined, "data-modal-autofocus": row.id === active ? '' : undefined, onFocus: (event) => { event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, onClick: () => { onSelect(row.id); }, children: [_jsx("span", { className: css.navIcon, "aria-hidden": "true", children: renderSlot('settings.section.icon', { size: 16, active: row.id === active }, {
                                    only: row.id, fallback: navIcon(row.id),
                                }) }), _jsx("span", { className: css.navLabel, children: row.label })] }, row.id))) }) }), _jsxs("div", { className: css.header, children: [_jsx("div", { className: css.actions, children: renderSlot('settings.action', {}) }), _jsxs("button", { type: "button", className: css.close, onClick: onClose, children: [_jsx(IconCloseOutlineRegular, { size: 14 }), _jsx("span", { className: css.hiddenLabel, children: renderSlot('settings.close', {}) })] })] }), _jsx("div", { className: css.options, children: active !== undefined && renderFactorySlot('settings.section.view', { id: active, close: onClose }) })] }));
    if (embedded) {
        return dialog;
    }
    // Portalled beside #root like the Modal primitive: a covering surface mounted
    // inside the root would precede the columns' chrome in document order, so a
    // chrome row that declares window drag after it would override its subtraction.
    return (_jsxs("div", { className: css.overlay, role: "presentation", children: [_jsx("div", { className: css.mask, "aria-hidden": "true", onClick: onClose }), dialog] }));
}
/**
 * Render the settings trigger and panel.
 * @param props - composed slot props (contract/slots.ts).
 * @returns the settings shell element tree.
 */
export function SettingsRoot(props) {
    const { wide, reconnect, useConnectionState, useSections, useOnboardingSteps, useSessions, renderSlot, renderFactorySlot, t, useDesktopUpdate, openDesktopUpdate, useStore, actions, useShortcuts, useDocumentPortal, } = props;
    const Portal = useDocumentPortal();
    const { open, activeId } = useStore(state => state);
    const shortcut = useShortcuts(rows => rows.find(row => row.id === 'settings.open'));
    const { close, openSection } = actions;
    const [requestedOnboarding, setRequestedOnboarding] = useState();
    const [completedOnboarding, setCompletedOnboarding] = useState(() => new Set());
    const [showRecovery, setShowRecovery] = useState(false);
    const [holdConnecting, setHoldConnecting] = useState(false);
    const connectingShownAt = useRef(undefined);
    // The ledger tick keeps the nav rows fresh: registrants re-register with
    // freshly localized text on locale change, and the trigger/header/close
    // seats re-render through their own outlets' subscriptions.
    const rows = useSections(s => s);
    const desktopUpdate = useDesktopUpdate(state => state);
    const connectionState = useConnectionState(state => state);
    const previousConnectionState = useRef(connectionState);
    const onboardingSteps = useOnboardingSteps(s => s);
    const onboardingActive = useSessions((state) => {
        const main = Object.values(state.byId)
            .find(session => (session.retainedBy.mainView ?? 0) > 0);
        return state.phase === 'ready' && (main === undefined || main.blank);
    });
    const onboardingStep = requestedOnboarding !== undefined
        ? onboardingSteps.find(step => step.id === requestedOnboarding)
        : onboardingActive
            ? onboardingSteps.find(step => !completedOnboarding.has(step.id))
            : undefined;
    useEffect(() => {
        if (onboardingActive)
            return;
        setCompletedOnboarding(new Set());
    }, [onboardingActive]);
    const onboardingStepSeen = useRef(onboardingStep);
    // An onboarding step owns the viewport and marks `#root` inert. The panel portals
    // beside `#root`, outside that mark, so a step that appears while the panel is open
    // takes the panel down rather than leaving it focusable behind the onboarding mask.
    useEffect(() => {
        const appeared = onboardingStepSeen.current === undefined && onboardingStep !== undefined;
        onboardingStepSeen.current = onboardingStep;
        if (appeared && open)
            close();
    }, [onboardingStep, open, close]);
    useLayoutEffect(() => {
        const previous = previousConnectionState.current;
        previousConnectionState.current = connectionState;
        if (connectionState !== 'connected') {
            setShowRecovery(false);
            return;
        }
        if (previous !== 'disconnected' && previous !== 'connecting')
            return;
        setShowRecovery(true);
    }, [connectionState]);
    // The confirmation window starts when the recovered pill becomes visible,
    // which the connecting minimum-visible hold can delay past the transition.
    useLayoutEffect(() => {
        if (!showRecovery || holdConnecting)
            return;
        const timeout = window.setTimeout(() => { setShowRecovery(false); }, RECOVERY_CONFIRMATION_MS);
        return () => { window.clearTimeout(timeout); };
    }, [showRecovery, holdConnecting]);
    useLayoutEffect(() => {
        if (connectionState === 'connecting') {
            connectingShownAt.current = Date.now();
            return;
        }
        const shownAt = connectingShownAt.current;
        if (shownAt === undefined)
            return;
        connectingShownAt.current = undefined;
        const remaining = CONNECTING_MIN_VISIBLE_MS - (Date.now() - shownAt);
        if (remaining <= 0)
            return;
        setHoldConnecting(true);
        const timeout = window.setTimeout(() => { setHoldConnecting(false); }, remaining);
        return () => {
            window.clearTimeout(timeout);
            setHoldConnecting(false);
        };
    }, [connectionState]);
    const completeOnboardingStep = useCallback((id) => {
        setRequestedOnboarding(undefined);
        setCompletedOnboarding((previous) => {
            if (previous.has(id))
                return previous;
            return new Set([...previous, id]);
        });
    }, []);
    let connectionIndicator;
    if (connectionState === 'connecting' || holdConnecting) {
        connectionIndicator = 'connecting';
    }
    else if (connectionState === 'disconnected') {
        connectionIndicator = 'disconnected';
    }
    else if (showRecovery) {
        connectionIndicator = 'recovered';
    }
    const openSettings = (sectionId) => {
        if (sectionId === undefined)
            actions.open();
        else
            actions.openSection(sectionId);
    };
    // DSH_IDE_SHELL_CHROME: IDE opens settings via editor tab; suppress Host foot launcher/notice.
    const ideShell = globalThis.__DSH_IDE_CANVAS__ != null;
    // DSH_IDE_SETTINGS_HOST: ask the workbench to open the editor tab before body-portaling.
    useEffect(() => {
        if (!ideShell || !open || readSettingsEditorHost()) {
            return;
        }
        window.dispatchEvent(new CustomEvent(DSH_OPEN_SETTINGS_EDITOR_EVENT));
    }, [ideShell, open]);
    const wasOpen = useRef(false);
    useEffect(() => {
        if (!ideShell) {
            return;
        }
        if (open) {
            wasOpen.current = true;
            return;
        }
        if (wasOpen.current) {
            wasOpen.current = false;
            window.dispatchEvent(new CustomEvent(DSH_SETTINGS_CLOSED_EVENT));
        }
    }, [ideShell, open]);
    useEffect(() => {
        if (!ideShell) {
            return;
        }
        const onRequestClose = () => { close(); };
        window.addEventListener(DSH_REQUEST_CLOSE_SETTINGS_EVENT, onRequestClose);
        return () => { window.removeEventListener(DSH_REQUEST_CLOSE_SETTINGS_EVENT, onRequestClose); };
    }, [ideShell, close]);
    const panel = (_jsx(SettingsPanel, { rows: rows, renderSlot: renderSlot, renderFactorySlot: renderFactorySlot, activeId: activeId, onSelect: actions.select, onClose: close, embedded: ideShell }));
    return (_jsxs(_Fragment, { children: [!ideShell && (_jsx("div", { className: css.noticeRow, hidden: !wide, children: _jsx("div", { className: css.notice, children: renderSlot('settings.notice', { openSettings }) }) })), _jsxs("div", { className: clsx(css.triggerRow, !wide && css.railRow), children: [!ideShell && renderSlot('settings.launcher', {
                        wide, settingsOpen: open, openSettings,
                        ...(shortcut?.keys.length ? { settingsShortcut: { keys: shortcut.keys, aria: shortcut.aria } } : {}),
                        openOnboarding: (id) => { close(); setRequestedOnboarding(id); },
                    }, { fallback: _jsx(Tooltip, { disabled: open, label: t('trigger'), shortcutKeys: shortcut?.keys, children: _jsx("button", { type: "button", className: clsx(css.trigger, !wide && css.rail), "aria-label": t('trigger'), "aria-keyshortcuts": shortcut?.aria, "aria-haspopup": "dialog", "aria-expanded": open, onClick: () => { actions.open(); }, children: renderSlot('settings.trigger', { wide }) }) }) }), _jsx(ConnectionIndicator, { state: wide && desktopUpdate.presentation?.phase !== 'installing' ? connectionIndicator : undefined, disconnectedLabel: t('connection.error'), connectingLabel: t('connection.connecting'), recoveredLabel: t('connection.connected'), reconnectActionLabel: t('connection.reconnect'), restartActionLabel: t('connection.restart'), onReconnect: reconnect }), _jsx(DesktopUpdateIndicator, { wide: wide, hidden: connectionIndicator !== undefined && desktopUpdate.presentation?.phase !== 'installing', t: t, view: desktopUpdate, onOpen: openDesktopUpdate })] }), open && !ideShell && _jsx(Portal, { children: panel }), open && ideShell && _jsx(IdeSettingsPortal, { children: panel }), onboardingStep !== undefined && renderSlot('settings.onboarding', {
                stepId: onboardingStep.id,
                explicit: requestedOnboarding !== undefined,
                complete: () => { completeOnboardingStep(onboardingStep.id); },
                openSection,
            }, { only: onboardingStep.id })] }));
}
//# sourceMappingURL=SettingsRoot.js.map