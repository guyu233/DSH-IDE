import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Desktop channel selection; persistence and updater transitions remain in Electron. */
import { useCallback, useState } from 'react';
import { Menu, Toast, IconWarningOutlineRegular, IconLoadingOutlineRegular, IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './DesktopChannelRow.module.css';
/**
 * Render the Desktop-only channel control without depending on a Host settings service.
 * @param props - Shell observation, selection action and localized copy.
 * @returns The General settings row.
 */
export function DesktopChannelRow({ useChannel, select, t }) {
    const { state, failed, pending } = useChannel(value => value);
    const [open, setOpen] = useState(false);
    const closeMenu = useCallback(() => { setOpen(false); }, []);
    const selectChannel = useCallback((id) => {
        setOpen(false);
        void select(id);
    }, [select]);
    const busy = pending !== undefined || state?.changing === true;
    const channel = pending ?? state?.channel;
    return _jsxs("div", { className: css.row, role: "group", "aria-label": t('desktop.channel.title'), children: [_jsxs("div", { className: css.rowText, children: [_jsx("div", { className: css.title, children: t('desktop.channel.title') }), _jsx("div", { className: css.description, children: t('desktop.channel.description') }), (failed || state?.error !== undefined) && _jsx("div", { role: "alert", children: t(failed ? 'desktop.channel.readError' : 'desktop.channel.error') })] }), _jsx(Menu, { open: open, onClose: closeMenu, portal: true, align: "end", selectedId: channel ?? '', items: [{ id: 'stable', label: t('desktop.channel.stable') }, { id: 'develop', label: t('desktop.channel.develop') },
                    ...(state?.unlocked === true ? [{ id: 'nightly', label: t('desktop.channel.nightly') }] : [])], onSelect: selectChannel, anchor: _jsxs("button", { type: "button", className: css.selector, disabled: busy || state === undefined, "aria-busy": busy, "aria-label": t('desktop.channel.title'), "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(!open); }, children: [channel === undefined || channel === null
                            ? t('desktop.channel.unavailable') : t(`desktop.channel.${channel}`), busy ? _jsx(IconLoadingOutlineRegular, { className: css.spinner }) : _jsx(IconChevronDownOutlineRegular, { className: css.chevron })] }) })] });
}
/** The latest channel save result, dismissed by the notice's own sequence. */
function ChannelResultToast({ notice, dismiss, openConfiguration, t }) {
    const done = useCallback(() => { dismiss(notice.sequence); }, [dismiss, notice.sequence]);
    return _jsx(Toast, { text: t(`desktop.channel.result.${notice.outcome}`), ...notice.outcome === 'configuration' ? { holdMs: 10_000,
            actions: [{ label: t('desktop.channel.details'), onClick: openConfiguration }] } : {}, onDone: done, ...notice.outcome === 'applied' ? { tone: 'success' } : { icon: _jsx(IconWarningOutlineRegular, {}) } }, notice.sequence);
}
/**
 * Render the latest channel save result outside Settings.
 * @param props - Shared operation state, dismissal and localized copy.
 * @returns A transient toast, or nothing.
 */
export function DesktopChannelToast({ useChannel, dismiss, openConfiguration, t }) {
    const notice = useChannel(value => value.notice);
    if (notice === undefined)
        return null;
    return _jsx(ChannelResultToast, { notice: notice, dismiss: dismiss, openConfiguration: openConfiguration, t: t });
}
//# sourceMappingURL=DesktopChannelRow.js.map