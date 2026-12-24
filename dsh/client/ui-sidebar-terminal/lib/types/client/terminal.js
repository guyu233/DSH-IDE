import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Sidebar terminal screen and connection recovery. */
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Button, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import '@xterm/xterm/css/xterm.css';
import css from './terminal.module.css';
import { TerminalTheme } from "./terminal-theme.js";
import { TerminalHandBack } from "./TerminalHandBack.js";
import { observeTerminalCursor } from "./terminal-cursor.js";
import { observeImeCommits } from "./terminal-ime.js";
/**
 * Render the retained terminal with the application theme.
 * @param props - sidebar occurrence, model lookup and translated copy.
 * @returns the terminal screen and any pending or exceptional state.
 */
export function TerminalBody({ useTabInfo, useTerminal, useTheme, view, t }) {
    const { tab } = useTabInfo();
    const theme = useTheme(value => value);
    const model = view(tab.id);
    const state = useTerminal(tab.id);
    useEffect(() => model.mount(), [model]);
    const openTerminalTab = useCallback(() => {
        tab.actions.openTab('terminal', { replaceTab: true });
    }, [tab.actions]);
    const connectTerminal = useCallback(() => { model.connect(); }, [model]);
    const refreshTerminal = useCallback(() => { void model.refresh(); }, [model]);
    if (state === undefined)
        return null;
    const newTerminal = _jsx(Button, { variant: "primary", size: state.issue === 'missingTerminal' ? 'md' : 'sm', icon: _jsx("span", { className: css.actionIcon, "aria-hidden": "true", children: _jsx(IconPlusOutlineRegular, {}) }), onClick: openTerminalTab, children: t('new') });
    if (state.issue === 'missingTerminal')
        return _jsx("section", { className: css.root, "data-sidebar-terminal": true, children: _jsxs("div", { className: css.empty, children: [_jsxs("svg", { width: "36", height: "36", viewBox: "0 0 28 28", fill: "none", "aria-hidden": "true", children: [_jsx("rect", { x: "3", y: "5", width: "22", height: "19", rx: "3", fill: "#17191d" }), _jsx("path", { d: "m8 10 4 4-4 4M15 18h5", stroke: "#fff", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round" })] }), _jsx("p", { className: css.emptyMessage, role: "alert", children: t('missingTerminal') }), newTerminal] }) });
    const error = state.phase === 'disconnected' ? undefined : state.issue === undefined ? state.error ?? state.info?.error : t(state.issue);
    let status;
    if (state.phase === 'idle' || state.phase === 'loading')
        status = t('loading');
    else if (state.phase === 'creating' || state.phase === 'connecting' || state.phase === 'disconnected')
        status = t(state.phase);
    else if (state.info?.state === 'exited')
        status = t('exited', { code: String(state.info.exitCode ?? '—') });
    else if (state.info?.state === 'failed')
        status = t('unavailable');
    else if (state.phase === 'closed')
        status = t('closed');
    const ended = state.info?.state === 'exited' || state.phase === 'closed';
    const retry = !ended && (state.phase === 'failed' || state.phase === 'disconnected');
    const readOnly = state.phase === 'connected' && state.info?.state === 'running' && !state.writable;
    // An Agent terminal the person took over can go back to its Agent until that Agent gives the terminal up.
    const returnable = state.phase === 'connected' && state.info?.state === 'running' && state.info.origin === 'agent'
        && state.info.control === 'user' && state.info.agentReleased !== true;
    let retryKey = 'retry';
    if (state.phase === 'disconnected')
        retryKey = 'reconnect';
    return (_jsxs("section", { className: css.root, "data-sidebar-terminal": true, children: [(status !== undefined || retry || readOnly) && _jsxs("div", { className: css.status, role: "status", children: [status, readOnly && _jsxs(_Fragment, { children: [t('readonly'), " ", _jsx(Button, { variant: "outline", size: "sm", onClick: connectTerminal, children: t('control') })] }), retry && (state.info === undefined
                        ? _jsx(Button, { variant: "outline", size: "sm", onClick: refreshTerminal, children: t(retryKey) })
                        : _jsx(Button, { variant: "outline", size: "sm", onClick: connectTerminal, children: t('reconnect') })), ended && newTerminal] }), returnable && _jsx(TerminalHandBack, { model: model, t: t }), state.info !== undefined && _jsx(TerminalScreen, { state: state, model: model, visible: tab.visible, label: t('title'), theme: theme }), error !== undefined && _jsx("p", { className: css.error, role: "alert", children: t('failed', { message: error }) })] }));
}
/**
 * xterm.js reports the person's input and terminal-protocol replies through the same data event, so input that
 * follows a person's gesture within this window counts as typed; IME commits arrive in a later task. Scrolling is
 * not a gesture: xterm turns the wheel into arrow keys on the alternate screen, and reading must not take over.
 */
const TYPED_INPUT_WINDOW_MS = 250;
const INPUT_GESTURES = ['keydown', 'beforeinput', 'paste', 'compositionend', 'drop', 'mousedown', 'touchstart'];
/** Focus-in and focus-out reports (DECSET 1004) that xterm.js sends when a click focuses the screen. */
const FOCUS_REPORTS = new Set(['\x1b[I', '\x1b[O']);
/* oxlint-disable typescript/no-non-null-assertion -- React sets the DOM ref, then these effects initialize and use the emulator. */
function TerminalScreen({ state, model, visible, label, theme }) {
    const element = useRef(null);
    const terminal = useRef(undefined);
    const fit = useRef(undefined);
    const colors = useRef(undefined);
    const lastRevision = useRef(0);
    const fontFamily = terminalFontFamily(theme.fontFamilies.terminal);
    const fontSize = theme.fontSizes.terminal;
    const current = useRef({ state, visible, fontFamily, fontSize });
    current.current = { state, visible, fontFamily, fontSize };
    useLayoutEffect(() => {
        const node = element.current;
        const xterm = new Terminal({
            minimumContrastRatio: 4.5, cursorBlink: true, fontSize: current.current.fontSize, fontFamily: current.current.fontFamily,
            scrollback: current.current.state.environment?.scrollback ?? 0,
        });
        const addon = new FitAddon();
        xterm.loadAddon(addon);
        xterm.open(node);
        const palette = new TerminalTheme(xterm);
        colors.current = palette;
        const cursor = observeTerminalCursor(xterm, node, () => palette.cursor);
        xterm.textarea?.setAttribute('aria-label', label);
        const selectAll = () => { xterm.selectAll(); };
        const inputElement = xterm.textarea;
        inputElement?.setAttribute('data-terminal-input', '');
        inputElement?.addEventListener('dsh-terminal-select-all', selectAll);
        terminal.current = xterm;
        fit.current = addon;
        lastRevision.current = 0;
        let gestureAt = Number.NEGATIVE_INFINITY;
        const gesture = () => { gestureAt = performance.now(); };
        for (const type of INPUT_GESTURES)
            node.addEventListener(type, gesture, { capture: true, passive: true });
        const input = xterm.onData((data) => {
            model.write(data, performance.now() - gestureAt < TYPED_INPUT_WINDOW_MS && !FOCUS_REPORTS.has(data));
        });
        const ime = observeImeCommits(xterm, node);
        const measure = () => {
            if (!current.current.visible || !current.current.state.writable || node.clientWidth === 0 || node.clientHeight === 0)
                return;
            fitScreen(xterm, addon, current.current.state, model);
        };
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => {
            inputElement?.removeEventListener('dsh-terminal-select-all', selectAll);
            ime.dispose();
            observer.disconnect();
            for (const type of INPUT_GESTURES)
                node.removeEventListener(type, gesture, { capture: true });
            input.dispose();
            cursor.dispose();
            palette.dispose();
            xterm.dispose();
            terminal.current = undefined;
            fit.current = undefined;
        };
    }, [model]);
    useLayoutEffect(() => {
        const style = getComputedStyle(element.current);
        colors.current.update(style.backgroundColor, style.color);
    }, [theme, model]);
    useLayoutEffect(() => {
        const xterm = terminal.current;
        if (xterm.options.fontFamily === fontFamily && xterm.options.fontSize === fontSize)
            return;
        // xterm remeasures cells on option change; refit so the Host grid follows the new cell size.
        xterm.options.fontFamily = fontFamily;
        xterm.options.fontSize = fontSize;
        const { state: live, visible: shown } = current.current;
        if (shown && live.writable && element.current.clientWidth && element.current.clientHeight) {
            fitScreen(xterm, fit.current, live, model);
        }
    }, [fontFamily, fontSize, model]);
    useLayoutEffect(() => {
        const xterm = terminal.current;
        const render = state.render;
        if (render === undefined || render.revision <= lastRevision.current)
            return;
        lastRevision.current = render.revision;
        if (render.frame.type === 'snapshot') {
            xterm.reset();
            xterm.resize(render.frame.info.cols, render.frame.info.rows);
        }
        xterm.write(render.frame.type === 'snapshot' ? render.frame.screen : render.frame.data, () => { model.acknowledge(render.revision); });
    }, [state.render, model]);
    useLayoutEffect(() => {
        const xterm = terminal.current;
        xterm.options.disableStdin = !state.writable;
        if (visible && state.writable && element.current?.clientWidth && element.current.clientHeight) {
            fitScreen(xterm, fit.current, state, model);
        }
        else if (state.info !== undefined && !state.writable)
            xterm.resize(state.info.cols, state.info.rows);
    }, [visible, state.writable, state.info?.cols, state.info?.rows, model]);
    useEffect(() => {
        terminal.current.textarea?.setAttribute('aria-label', label);
    }, [label]);
    useEffect(() => { if (visible && state.writable)
        terminal.current.focus(); }, [visible, state.writable]);
    return _jsx("div", { className: css.screen, ref: element });
}
/* oxlint-enable typescript/no-non-null-assertion */
/** Built-in terminal stack placed after the user's normalized list. */
const TERMINAL_FONT_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
function terminalFontFamily(list) {
    return list === '' ? TERMINAL_FONT_STACK : `${list}, ${TERMINAL_FONT_STACK}`;
}
function fitScreen(xterm, fit, state, model) {
    const dimensions = fit.proposeDimensions();
    const environment = state.environment;
    if (dimensions === undefined || environment === undefined)
        return;
    const cols = Math.min(dimensions.cols, environment.maxCols);
    const rows = Math.min(dimensions.rows, environment.maxRows);
    if (cols < 2 || rows < 1)
        return;
    xterm.resize(cols, rows);
    model.resize(cols, rows);
}
//# sourceMappingURL=terminal.js.map