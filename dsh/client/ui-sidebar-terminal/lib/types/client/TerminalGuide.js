import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Shell launch menu owned by the terminal provider's guide entry. */
import { useCallback, useEffect, useState } from 'react';
import { PluginArtworkTerminal, ShortcutKeys, Button, IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './TerminalGuide.module.css';
/**
 * Open the remembered shell from the card or choose another shell from its menu.
 * The card displays its effective shortcut; the shell menu sits beside the title.
 * @param props - guide copy, enclosing tab actions and cancellable discovery.
 * @returns separate launch and menu buttons within one guide card.
 */
export function TerminalGuide({ title, description, kind, useTabInfo, loadShells, selectShell, t, useShortcuts, }) {
    const shortcut = useShortcuts(entries => entries.find(entry => entry.id === 'terminal.new'));
    const { tab } = useTabInfo();
    const [open, setOpen] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState({ phase: 'loading' });
    useEffect(() => {
        if (!open)
            return;
        const lifetime = new AbortController();
        void loadShells(lifetime.signal).then((choices) => {
            if (!lifetime.signal.aborted)
                setState({ phase: 'ready', choices });
        }, (error) => {
            if (!lifetime.signal.aborted)
                setState({ phase: 'failed', message: error instanceof Error ? error.message : String(error) });
        });
        return () => { lifetime.abort(); };
    }, [open, attempt, loadShells]);
    const launchShell = useCallback(() => {
        tab.actions.openTab('terminal', { replaceTab: true });
    }, [tab.actions]);
    const closeShellMenu = useCallback(() => { setOpen(false); }, []);
    const selectShellPath = useCallback((path) => {
        if (state.phase === 'failed') {
            setState({ phase: 'loading' });
            setAttempt(value => value + 1);
            return;
        }
        selectShell(path);
        setOpen(false);
        tab.actions.openTab('terminal', { replaceTab: true, params: { shellPath: path } });
    }, [selectShell, state.phase, tab.actions]);
    const toggleShellMenu = useCallback(() => {
        setState({ phase: 'loading' });
        setOpen(value => !value);
    }, []);
    const items = state.phase === 'ready'
        ? state.choices.shells.map(shell => ({ id: shell.path, label: shell.name }))
        : state.phase === 'loading'
            ? [{ id: 'loading', label: t('shellLoading'), disabled: true }]
            : [{ id: 'error', label: t('failed', { message: state.message }), disabled: true }, { id: 'retry', label: t('retry') }];
    return _jsxs("div", { className: css.entry, "data-sidebar-right-guide-entry": kind, children: [_jsx(Button, { variant: "ghost", className: css.main, "aria-label": description === undefined ? title : `${title} ${description}`, "aria-keyshortcuts": shortcut?.aria, onClick: launchShell }), _jsx("span", { className: css.icon, "aria-hidden": "true", children: _jsx(PluginArtworkTerminal, { size: description === undefined ? 22 : 26 }) }), _jsxs("span", { className: css.text, children: [_jsxs("span", { className: css.titleRow, children: [_jsx("span", { className: css.title, "aria-hidden": "true", children: title }), _jsx(Menu, { open: open, portal: true, autoFocus: true, align: "end", className: css.menu, items: items.length === 0 ? [{ id: 'empty', label: t('shellEmpty'), disabled: true }] : items, selectedId: state.phase === 'ready' ? state.choices.selectedShell : undefined, onClose: closeShellMenu, onSelect: selectShellPath, anchor: _jsx(Button, { variant: "ghost", className: css.trigger, "aria-label": t('shell'), "aria-haspopup": "menu", "aria-expanded": open, onClick: toggleShellMenu, children: _jsx(IconChevronDownOutlineRegular, {}) }) })] }), description !== undefined && _jsx("span", { className: css.description, "aria-hidden": "true", children: description })] }), shortcut !== undefined && shortcut.keys.length > 0 && _jsx(ShortcutKeys, { keys: shortcut.keys, className: css.shortcut })] });
}
//# sourceMappingURL=TerminalGuide.js.map