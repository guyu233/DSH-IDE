import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Global plugin management: grouped cards for official configuration and
 * optional bundles, the Installed group's cards for the profile's bundles,
 * their row switches, the install dialog with its guide and folded pnpm
 * output, the uninstall confirmation, and the toasts an action's outcome
 * becomes. A bundle's page lists the rows it contributes as the Host runs
 * them; a plugin's configuration renders on its own page through the slots
 * the page declares.
 */
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, } from 'react';
import { Button, IconCheckCircleFillRegular, IconChevronDownOutlineRegular, IconChevronLeftOutlineMedium, IconChevronRightOutlineRegular, IconCloseOutlineMedium, IconDownloadOutlineRegular, IconInfoOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, IconTrashOutlineRegular, IconWarningOutlineRegular, Input, Menu, MenuItemButton, Modal, pointerModality, PluginArtworkDefault, PluginArtworkLoop, PluginArtworkSearch, PluginArtworkSubagent, PluginArtworkTerminal, SegmentedTabs, StateDot, Switch, Tag, TerminalBlock, Toast, Tooltip, useDismissOnOutsidePointer, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { DESKTOP_ONLY_BUNDLES, EXTENSION_BUNDLES, HIDDEN_BUNDLES, MORE_BUNDLES } from '@deepseek-ai/dsh-official-bundles';
import { localizedValues, TextSearchIndex } from '@deepseek-ai/dsh-util-text-search';
import { rowConfigKey } from "./config-ledger.js";
import { INSTALL_GIT_EXAMPLE, INSTALL_PATH_EXAMPLE } from "./locales.js";
import { bundleBusy, asksMirror, githubRecoveryRegistry, isInstallPending, offeredRegistries, rowKey, updateCandidate, } from "./manager-store.js";
import { managementText, noticeText, packageText, registryText, restartText, rowText } from "./presentation.js";
import { UpdateDialog, VersionSection } from "./versions.js";
import { BuildApproval } from "./BuildApproval.js";
import { BundleDetailSection } from "./BundleDetailSection.js";
import { ClientSyncNotice } from "./ClientSyncNotice.js";
import { FailureNotice } from "./FailureNotice.js";
import css from './PluginManagerPage.module.css';
/** The primary action installs; the adjacent menu offers every add-plugin path. */
function AddPluginMenu({ t, disabled, openInstall, renderSlot }) {
    const [open, setOpen] = useState(false);
    const onDismiss = useCallback(() => { setOpen(false); }, []);
    const addPlugin = useCallback(() => { onDismiss(); openInstall(); }, [onDismiss, openInstall]);
    const toggleMenu = useCallback(() => { setOpen(value => !value); }, []);
    const openMenuOnArrowDown = useCallback((event) => {
        if (!open && event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
        }
    }, [open]);
    return (_jsxs("span", { className: css.addGroup, role: "group", "aria-label": t('addPlugin'), children: [_jsx(Tooltip, { label: t('addPlugin'), side: "bottom", delayMs: 500, focusDelayMs: 500, portal: true, disabled: disabled, children: _jsx(Button, { variant: "primary", size: "sm", className: css.addPrimary, icon: _jsx(IconPlusOutlineRegular, { size: 13 }), "aria-label": t('addPlugin'), disabled: disabled, onClick: addPlugin, children: _jsx("span", { className: css.toolbarLabel, children: t('addPlugin') }) }) }), _jsxs(Menu, { open: open, onClose: onDismiss, align: "end", portal: true, autoFocus: true, listClassName: css.addMenu, anchor: (_jsx(Button, { variant: "primary", size: "sm", className: css.addMore, disabled: disabled, "aria-label": t('chooseAddMethod'), "aria-haspopup": "menu", "aria-expanded": open, onClick: toggleMenu, onKeyDown: openMenuOnArrowDown, children: _jsx(IconChevronDownOutlineRegular, { size: 12, "aria-hidden": "true" }) })), children: [_jsx(MenuItemButton, { icon: _jsx(IconDownloadOutlineRegular, { size: 14 }), onSelect: addPlugin, children: _jsxs("span", { className: css.addMenuItem, children: [_jsx("span", { children: t('installExisting') }), _jsx("span", { className: css.addMenuDescription, children: t('installExistingDescription') })] }) }), renderSlot('plugins.add.actions', { onDismiss })] })] }));
}
/** How long the list marks a package an install just enabled. */
const HIGHLIGHT_MS = 2_400;
/**
 * Whether any plugin row this bundle's patch declares is running.
 *
 * A default-hidden bundle's rows may run without the profile selecting it, for example through
 * `cordis.patch.yml`; that run state is the effective enablement the lists offer.
 * @param pkg - the bundle as the Host reports it.
 * @returns whether at least one declared row runs.
 */
function rowsRunning(pkg) {
    return pkg.rows.some(row => row.enabled);
}
/**
 * Whether the main list shows an official optional bundle: any bundle outside `MORE_BUNDLES`, and any held-back one the profile enabled.
 * @param pkg - the official bundle as the Host reports it.
 * @returns whether the main list shows it.
 */
function pinnedToMainList(pkg) {
    return !MORE_BUNDLES.includes(pkg.name) || pkg.enabled;
}
/**
 * Where an optional bundle sits on both lists: the `EXTENSION_BUNDLES` in their order, then the bundles neither list
 * ranks, then the held-back ones in theirs, so Codex and Claude Code stay last on the More list.
 * @param name - the bundle's package name.
 * @returns the rank; bundles of equal rank keep the order the Host reported.
 */
function optionalBundleRank(name) {
    const ranked = EXTENSION_BUNDLES.indexOf(name);
    if (ranked >= 0)
        return ranked;
    const heldBack = MORE_BUNDLES.indexOf(name);
    return heldBack < 0 ? EXTENSION_BUNDLES.length : EXTENSION_BUNDLES.length + 1 + heldBack;
}
/**
 * Order the official optional bundles as both lists show them, so a bundle the profile picks from the More list
 * keeps its place among the neighbours the main list already holds.
 * @param packages - the official bundles the Host offers.
 * @returns the bundles in display order.
 */
function orderOptionalBundles(packages) {
    return [...packages].sort((a, b) => optionalBundleRank(a.name) - optionalBundleRank(b.name));
}
/** How long a toast holds: long enough to read a failure that names what broke. */
function toastHoldMs(text) {
    return Math.min(8_000, Math.max(3_000, text.length * 80));
}
const PHASE_KEYS = {
    pending: 'rowPhasePending',
    loading: 'rowPhaseLoading',
    active: 'rowPhaseActive',
    failed: 'rowPhaseFailed',
    unloading: 'rowPhaseUnloading',
};
/** Status dot naming a root-fiber phase; loading and unloading are live transitions. */
const PHASE_STATES = {
    pending: 'idle',
    loading: 'ongoing',
    active: 'done',
    failed: 'error',
    unloading: 'ongoing',
};
/** The count line over a pack's components: the total, then only the states that occur. */
function partsSummary(rows, t) {
    const failed = rows.filter(row => row.phase === 'failed').length;
    const off = rows.filter(row => !row.enabled).length;
    const running = rows.filter(row => row.enabled && row.phase === 'active').length;
    return [
        t('partsCountTotal', { count: String(rows.length) }),
        ...running > 0 ? [t('partsCountRunning', { count: String(running) })] : [],
        ...off > 0 ? [t('partsCountOff', { count: String(off) })] : [],
        ...failed > 0 ? [t('partsCountFailed', { count: String(failed) })] : [],
    ].join(' · ');
}
/** Rows beyond this count get a filter box above the list. */
const ROW_FILTER_THRESHOLD = 10;
/** The size the 36-viewBox plugin artwork renders at inside a card's 48px frame. */
const CARD_ARTWORK_SIZE = 36;
/** The size the artwork renders at inside a row's 40px frame. */
const ROW_ARTWORK_SIZE = 30;
/** The artwork of the official plugins that registered their configuration, by registration id. */
const ITEM_ARTWORK = new Map([
    ['shell', PluginArtworkTerminal],
    ['agent-loop', PluginArtworkLoop],
    ['subagent', PluginArtworkSubagent],
    ['web-search', PluginArtworkSearch],
]);
/** An official plugin's card and page artwork; plugins without their own get the default. */
function itemArtwork(id, icon) {
    if (icon !== undefined && !ITEM_ARTWORK.has(id))
        return _jsx(PackageArtwork, { src: icon });
    const Artwork = ITEM_ARTWORK.get(id) ?? PluginArtworkDefault;
    return _jsx(Artwork, { size: CARD_ARTWORK_SIZE });
}
/** Manifest images remain isolated from the page DOM; a failed decode keeps the position's default artwork. */
function PackageArtwork({ src, row = false, size = row ? ROW_ARTWORK_SIZE : CARD_ARTWORK_SIZE }) {
    const [failedSource, setFailedSource] = useState();
    const Fallback = row ? PluginArtworkSubagent : PluginArtworkDefault;
    return src === undefined || src === failedSource
        ? _jsx(Fallback, { size: size })
        : _jsx("img", { className: css.packageImage, src: src, width: size, height: size, alt: "", onError: () => { setFailedSource(src); } });
}
/** A row's switch: locked, saying why, when the Host refuses to address the row through the profile patch. */
function RowSwitch({ row, title, t, busy, onSetEnabled }) {
    const locked = row.readOnlyReason !== undefined || row.entryId === undefined;
    const change = useCallback((enabled) => { onSetEnabled(row, enabled); }, [onSetEnabled, row]);
    return (_jsx(Switch, { checked: row.enabled, label: t('partToggle', { name: title }), disabled: busy || locked, ...row.readOnlyReason === undefined ? {} : { title: managementText({ code: row.readOnlyReason }, t) }, onChange: change }));
}
/** What a row's state line says: off, or the phase its fiber is in. */
function rowStateText(row, t) {
    if (!row.enabled)
        return t('partOff');
    return row.phase === null ? t('rowStateIdle') : t(PHASE_KEYS[row.phase]);
}
/** The dot beside a row: its fiber phase, or idle. */
function rowDotState(row) {
    if (!row.enabled || row.phase === null)
        return 'idle';
    return PHASE_STATES[row.phase];
}
/** A Host metadata diagnostic does not change the package's management permissions. */
function MetadataError({ error, t }) {
    return error === undefined ? null : _jsx("p", { className: css.reason, role: "status", "data-package-meta-error": true, children: t('metadataError', { error }) });
}
/** A failed component keeps its current Host diagnostic beside its controls. */
function RuntimeError({ error, t }) {
    return error === undefined ? null : _jsxs("p", { className: css.reason, role: "status", "data-plugin-runtime-error": true, children: [t('reasonLabel'), ": ", error] });
}
/**
 * A pack's rows as a list in the order the pack declares them: a state dot,
 * the row id, one line saying its state, a configure control for a row that
 * registered a page, and, when the pack is on, a switch. A pack like base
 * carries close to a hundred rows, so a long list gets a filter.
 */
function RowsSection({ rows, t, resolveText, toggle, configure }) {
    const [filter, setFilter] = useState('');
    // Rows display one language; matching covers every language a value carries.
    const rowIndex = useMemo(() => new TextSearchIndex(rows, row => ({
        fuzzy: [row.rowId, row.moduleName, ...localizedValues(row.meta?.title)],
        substring: localizedValues(row.meta?.description),
    })), [rows]);
    const shown = rowIndex.search(filter).map(row => ({ row, ...rowText(row, resolveText) }));
    const editFilter = useCallback((event) => { setFilter(event.target.value); }, []);
    return (_jsxs("section", { className: css.detailSection, "data-plugin-rows": true, children: [_jsxs("div", { className: css.sectionHead, children: [_jsx("h4", { className: css.sectionTitle, children: t('partsLabel') }), rows.length === 0 ? null : _jsx("span", { className: css.sectionCount, children: partsSummary(rows, t) })] }), rows.length === 0 ? _jsx("p", { className: css.status, children: t('partsEmpty') }) : null, rows.length > ROW_FILTER_THRESHOLD
                ? (_jsx(Input, { type: "search", className: css.partsFilter, placeholder: t('partsFilter'), "aria-label": t('partsFilter'), value: filter, onChange: editFilter }))
                : null, rows.length > 0 && shown.length === 0 ? _jsx("p", { className: css.status, children: t('partsFilterEmpty') }) : null, shown.length === 0
                ? null
                : (_jsx("ul", { className: css.rows, children: shown.map(({ row, title, description }) => (_jsxs("li", { className: css.row, "data-plugin-row": row.entryId ?? row.rowId, ...row.phase === 'failed' ? { 'data-state': 'failed' } : row.enabled ? {} : { 'data-state': 'off' }, children: [_jsxs("div", { className: css.rowLine, children: [_jsx("span", { className: css.rowIcon, "aria-hidden": "true", children: _jsx(PackageArtwork, { src: row.meta?.icon, row: true }, row.meta?.icon) }), _jsxs("div", { className: css.rowMain, children: [configure?.has(row) === true
                                                ? (_jsxs("button", { type: "button", className: css.rowOpen, "aria-label": t('configureRow', { name: title }), onClick: () => { configure.open(row); }, children: [_jsx("span", { className: css.rowId, children: title }), _jsx(IconChevronRightOutlineRegular, { className: css.rowOpenIcon, "aria-hidden": "true" })] }))
                                                : _jsx("span", { className: css.rowId, children: title }), description === undefined ? null : _jsx("span", { className: css.rowModule, children: description }), title === row.rowId ? null : _jsx("code", { className: css.rowModule, children: row.rowId }), title === row.moduleName ? null : _jsx("code", { className: css.rowModule, children: row.moduleName })] }), _jsxs("span", { className: css.rowState, children: [_jsx(StateDot, { state: rowDotState(row) }), rowStateText(row, t)] }), toggle === undefined
                                        ? null
                                        : _jsx(RowSwitch, { row: row, title: title, t: t, busy: toggle.busy(row), onSetEnabled: toggle.onSetEnabled })] }), _jsx(MetadataError, { error: row.meta?.error, t: t }), _jsx(RuntimeError, { error: row.diagnostic, t: t })] }, row.rowId))) }))] }));
}
/** Declared install source and versions; unavailable files retain their recorded dependency spec. */
function SourceSection({ pkg, t }) {
    if (pkg.source === undefined && !pkg.installed && pkg.availability === 'installation' && !pkg.optional)
        return null;
    return (_jsxs("section", { className: css.detailSection, "data-plugin-source": true, children: [_jsx("h4", { className: css.sectionTitle, children: t('sourceTitle') }), _jsxs("dl", { className: css.facts, children: [_jsxs("div", { children: [_jsx("dt", { children: t('sourceSpec') }), _jsx("dd", { children: pkg.source !== undefined ? _jsx("code", { children: pkg.source }) : pkg.availability === 'missing'
                                    ? t(pkg.installed ? 'statusMissingFiles' : 'sourceNotInstalled') : t('sourceBuiltIn') })] }), pkg.version === undefined
                        ? null
                        : (_jsxs("div", { children: [_jsx("dt", { children: t('sourceVersion') }), _jsx("dd", { children: pkg.version })] })), pkg.installTarget === undefined ? null : (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("dt", { children: t('sourceTargetSpec') }), _jsx("dd", { children: _jsx("code", { children: pkg.installTarget.spec }) })] }), _jsxs("div", { children: [_jsx("dt", { children: t('sourceTargetVersion') }), _jsx("dd", { children: pkg.installTarget.version })] })] }))] })] }));
}
/**
 * A bundle's enable switch on its card and its page: locked, saying why, for
 * one the Host protects; off and locked for one it cannot read.
 */
function EnableSwitch({ pkg, title, t, busy, onSetEnabled }) {
    return (_jsxs("span", { className: css.bundleToggle, children: [_jsxs("span", { className: css.toggleProgress, role: "status", children: [_jsx("span", { className: css.progressAnnouncement, children: busy ? t('applyingChange', { name: title }) : '' }), busy ? _jsx(StateDot, { state: "ongoing" }) : null] }), _jsx(Switch, { checked: pkg.enabled, label: t('enableToggle', { name: title }), disabled: busy || pkg.readOnlyReason !== undefined || (!pkg.enabled && pkg.error !== undefined
                    && (pkg.error.code === 'unsupported-platform' || !(pkg.availability === 'missing' && pkg.installTarget !== undefined))), ...pkg.readOnlyReason === undefined ? {} : { title: managementText({ code: pkg.readOnlyReason }, t) }, onChange: onSetEnabled })] }));
}
/** The tag each status shows beside the title on a card and on its page; running and off show none. */
const STATUS_TAG_KEYS = {
    'running': undefined,
    'disabled': undefined,
    'not-running': 'statusNotRunning',
    'problem': 'statusProblem',
};
/** A selected bundle the Host reports an error for is not running when none of its rows has a live entry. */
function packageStatus(pkg) {
    if (pkg.enabled && pkg.error !== undefined && pkg.rows.every(row => row.entryId === undefined))
        return 'not-running';
    if (pkg.error !== undefined || (pkg.enabled && pkg.rows.some(row => row.phase === 'failed')))
        return 'problem';
    return pkg.enabled ? 'running' : 'disabled';
}
/** The danger tag a status carries. */
function StatusTag({ status, t }) {
    const key = STATUS_TAG_KEYS[status];
    return key === undefined ? null : _jsx(Tag, { className: css.statusTag, tone: "danger", children: t(key) });
}
/** The head every card shares: the artwork, the name that opens the page beside its tags, its one-liner, and what sits at the end. */
function CardHead({ title, t, onOpen, icon, tags, description, end }) {
    const descriptionId = useId();
    return (_jsxs("div", { className: css.cardHead, children: [_jsx("span", { className: css.cardIcon, "aria-hidden": "true", children: icon }), _jsxs("div", { className: css.cardMain, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("button", { type: "button", className: `${css.cardTitle} ${css.cardOpen}`, "aria-label": t('openDetail', { name: title }), "aria-describedby": description === undefined ? undefined : descriptionId, onClick: onOpen, children: title }), tags] }), description === undefined ? null : _jsx("span", { className: css.cardDesc, id: descriptionId, children: description })] }), _jsx("div", { className: css.cardEnd, children: end })] }));
}
/** First-read placeholders share the core configuration group's card and text-line layout. */
function ListSkeleton({ label }) {
    return (_jsxs("section", { className: css.group, role: "status", "aria-label": label, "data-plugin-loading": true, children: [_jsx("div", { className: css.groupHead, "aria-hidden": "true", children: _jsx("span", { className: `${css.groupTitle} ${css.skeletonText} ${css.skeletonHeading}`, children: _jsx("span", { className: `${css.skeletonFill} ${css.skeletonBar}` }) }) }), _jsx("ul", { className: css.cards, "aria-hidden": "true", children: [0, 1, 2, 3].map(index => (_jsx("li", { className: css.card, children: _jsxs("div", { className: css.cardHead, children: [_jsx("span", { className: `${css.cardIcon} ${css.skeletonFill} ${css.skeletonIcon}` }), _jsxs("div", { className: css.cardMain, children: [_jsx("div", { className: css.titleRow, children: _jsx("span", { className: `${css.cardTitle} ${css.skeletonText} ${css.skeletonTitle}`, children: _jsx("span", { className: `${css.skeletonFill} ${css.skeletonBar}` }) }) }), _jsx("span", { className: `${css.cardDesc} ${css.skeletonText} ${css.skeletonDescription}`, children: _jsx("span", { className: `${css.skeletonFill} ${css.skeletonBar}` }) })] }), _jsx("div", { className: `${css.cardEnd} ${css.skeletonActions}` })] }) }, index))) })] }));
}
/**
 * The top every page shares: the crumb that leads back, then the icon with the page's actions at its right. A page
 * without an icon, as a contributed tab's own page is, has the crumb alone.
 */
function DetailTop({ crumbLabel, crumbText, onBack, icon, actions }) {
    return (_jsxs("div", { className: css.detailTop, "data-window-drag": true, children: [_jsxs("button", { type: "button", className: css.crumb, "aria-label": crumbLabel, onClick: onBack, children: [_jsx(IconChevronDownOutlineRegular, { className: css.crumbIcon, "aria-hidden": "true" }), _jsx("span", { children: crumbText })] }), icon === undefined
                ? null
                : (_jsxs("div", { className: css.detailHead, children: [_jsx("span", { className: css.cardIcon, "aria-hidden": "true", children: icon }), actions] }))] }));
}
/** The registry version a finished version check offers for a package, when it offers one. */
function versionUpdate(check) {
    return check?.phase === 'done' ? updateCandidate(check.list)?.version : undefined;
}
/**
 * The list toolbar's sentence: the last update check of every registry package. During a manual refresh it names
 * what the refresh waits for to screen readers only, since the Refresh button shows the count.
 */
function updatesNote(packages, state, t) {
    const { versions, refreshProgress: progress } = state;
    if (progress?.phase === 'loading')
        return { text: t('loading'), hidden: true };
    if (progress?.phase === 'checking')
        return { text: t('refreshChecking', { current: String(progress.current), total: String(progress.total) }), hidden: true };
    const checks = packages.filter(pkg => pkg.update === 'registry').map(pkg => versions[pkg.name]);
    if (checks.length === 0 || checks.some(check => check === undefined || check.phase === 'checking'))
        return undefined;
    const available = checks.filter(check => versionUpdate(check) !== undefined).length;
    if (available > 0)
        return { text: t('updatesAvailable', { count: String(available) }), tone: 'info' };
    if (checks.some(check => check?.phase === 'done' && check.list.status === 'refused'))
        return { text: t('updatesFailed'), tone: 'error' };
    return { text: t('updatesNone') };
}
function updateAvailable(pkg) {
    const target = pkg.installTarget;
    // An update removes the installed package first, so a package that cannot be removed offers none.
    if (!pkg.installed || !pkg.removable || pkg.availability === 'installation' || target === undefined)
        return false;
    return pkg.version !== target.version
        || ((target.spec.startsWith('link:') || pkg.source?.startsWith('link:') === true) && pkg.source !== target.spec);
}
/**
 * One package as a card that opens its page: its name, its one-liner, its tags, its bundle switch, and why the Host
 * skipped it or does not support its platform.
 */
function PackageCard({ pkg, t, resolveText, busy, highlighted, newer, onOpen, onSetEnabled }) {
    const { title, description, beta } = packageText(pkg, resolveText);
    const status = packageStatus(pkg);
    const open = useCallback(() => { onOpen(pkg); }, [onOpen, pkg]);
    const setEnabled = useCallback((enabled) => { onSetEnabled(pkg, enabled); }, [onSetEnabled, pkg]);
    return (_jsxs("li", { className: `${css.card} ${css.cardLink}`, "data-plugin-package": pkg.name, "data-plugin-status": status, ...highlighted ? { 'data-plugin-highlight': '' } : {}, children: [_jsx(CardHead, { title: title, t: t, onOpen: open, icon: _jsx(PackageArtwork, { src: pkg.meta?.icon }, pkg.meta?.icon), tags: (_jsxs(_Fragment, { children: [beta ? _jsx(Tag, { className: css.statusTag, tone: "info", children: t('statusBeta') }) : null, _jsx(StatusTag, { status: status, t: t }), pkg.availability === 'missing' ? _jsx(Tag, { className: css.statusTag, children: t(pkg.installed ? 'statusMissingFiles' : 'statusNotInstalled') }) : null, updateAvailable(pkg) || newer !== undefined ? _jsx(Tag, { className: css.statusTag, tone: "info", children: t('statusUpdateAvailable') }) : null] })), description: description, end: _jsx(EnableSwitch, { pkg: pkg, title: title, t: t, busy: busy, onSetEnabled: setEnabled }) }), _jsx(MetadataError, { error: pkg.meta?.error, t: t }), pkg.error !== undefined && (status === 'not-running' || pkg.error.code === 'unsupported-platform')
                ? _jsx("p", { className: css.reason, role: "status", children: managementText({ ...pkg.error, incompatible: [] }, t) })
                : null] }));
}
/**
 * One official plugin as a card that opens its page: its icon, its title from
 * the registration, and the one-liner the entry renders in its summary view.
 */
function ItemCard({ item, icon, t, onOpen, renderSlot }) {
    const { id } = item;
    const open = useCallback(() => { onOpen(id); }, [id, onOpen]);
    return (_jsx("li", { className: `${css.card} ${css.cardLink}`, "data-plugin-item": item.id, children: _jsx(CardHead, { title: item.label, t: t, onOpen: open, icon: itemArtwork(item.id, icon), end: renderSlot('plugins.item.control', {}, { entryKey: item.id }), description: renderSlot('plugins.item', { view: 'summary' }, { only: item.id }) }) }));
}
/** One row as the detail slots see it. */
function rowRef(row) {
    return { rowId: row.rowId, moduleName: row.moduleName, enabled: row.enabled };
}
/** One bundle as the detail slots see it. */
function packageRef(pkg) {
    return {
        name: pkg.name,
        ...pkg.version === undefined ? {} : { version: pkg.version },
        installed: pkg.installed,
        availability: pkg.availability,
        official: pkg.official,
        enabled: pkg.enabled,
        rows: pkg.rows.map(rowRef),
    };
}
/**
 * An official plugin's page: the crumb back to the cards, its icon with the
 * contributed actions, its title with the contributed badges over its
 * one-liner, the form the entry renders, and the contributed sections.
 */
function ItemDetail({ item, icon, t, onBack, renderSlot, form }) {
    const subject = { kind: 'item', id: item.id };
    return (_jsxs("div", { className: css.detail, "data-plugin-item-detail": item.id, children: [_jsx(DetailTop, { crumbLabel: t('backToList'), crumbText: t('crumbRoot'), onBack: onBack, icon: itemArtwork(item.id, icon), actions: _jsxs("div", { className: css.detailActions, children: [renderSlot('plugins.item.control', {}, { entryKey: item.id }), renderSlot('plugins.detail.actions', { subject })] }) }), _jsxs("div", { className: css.detailMain, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("h3", { className: css.detailTitle, children: item.label }), renderSlot('plugins.detail.badge', { subject })] }), _jsx("p", { className: css.detailDesc, children: renderSlot('plugins.item', { view: 'summary' }, { only: item.id }) })] }), _jsxs("div", { className: css.detailSections, children: [_jsx("section", { className: css.detailSection, "data-plugin-config": true, children: renderSlot('plugins.item', { view: 'page', form }, { only: item.id }) }), renderSlot('plugins.detail.section', { subject })] })] }));
}
/**
 * A row's configuration page keeps its technical identity beside local package
 * text and the form supplied by its configuration entry.
 */
function RowDetail({ pkg, row, t, resolveText, onBack, renderSlot, renderFactory, form, sections }) {
    const { title } = packageText(pkg, resolveText);
    const { title: rowTitle, description } = rowText(row, resolveText);
    const key = rowConfigKey(pkg.name, row.rowId);
    const subject = { kind: 'row', pkg: packageRef(pkg), row: rowRef(row) };
    const back = useCallback(() => { onBack(pkg); }, [onBack, pkg]);
    return (_jsxs("div", { className: css.detail, "data-plugin-row-detail": key, children: [_jsx(DetailTop, { crumbLabel: t('backToPackage', { name: title }), crumbText: title, onBack: back, icon: _jsx(PackageArtwork, { src: row.meta?.icon, row: true, size: CARD_ARTWORK_SIZE }, row.meta?.icon), actions: _jsx("div", { className: css.detailActions, children: renderSlot('plugins.detail.actions', { subject }) }) }), _jsxs("div", { className: css.detailMain, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("h3", { className: css.detailTitle, children: rowTitle }), renderSlot('plugins.detail.badge', { subject })] }), rowTitle === row.rowId ? null : _jsx("p", { className: css.detailName, children: _jsx("code", { children: row.rowId }) }), _jsx("p", { className: css.detailName, children: _jsx("code", { children: row.moduleName }) }), _jsx("p", { className: css.detailDesc, children: description ?? renderSlot('plugins.row.config', { view: 'summary' }, { entryKey: key }) })] }), _jsx(MetadataError, { error: row.meta?.error, t: t }), _jsx(RuntimeError, { error: row.diagnostic, t: t }), _jsxs("div", { className: css.detailSections, "data-plugin-config": true, children: [renderSlot('plugins.row.config', { view: 'page', form }, { entryKey: key }), sections.map(section => _jsx(Fragment, { children: renderFactory('settings.section.view', { id: section.id, close: back }) }, section.id)), renderSlot('plugins.detail.section', { subject })] })] }));
}
/** The package page's primary action for one newer registry version; its own component keeps the click handler stable. */
function UpdateVersionButton({ version, t, busy, onUpdate }) {
    const update = useCallback(() => { onUpdate(version); }, [onUpdate, version]);
    return (_jsx(Button, { variant: "primary", size: "sm", icon: _jsx(IconRefreshOutlineRegular, { size: 13 }), disabled: busy, "aria-label": t('versionsUpdateLabel', { version }), onClick: update, children: t('versionsUpdateLabel', { version }) }));
}
/**
 * One package's page: the crumb back to the list; its icon with its switch
 * and, for a package the profile installed or a selection the Host can remove, uninstall; its title beside its
 * version tag, its beta tag, and its problem or not-running tag; the package name the title
 * stands for; its one-liner; the Host's problem when it reports one; the
 * configuration the bundle registered for itself; its rows with their switches
 * and configure controls, unless the Host reports an error and no rows; and where it comes from.
 */
function PackageDetail({ pkg, t, resolveText, busy, rowBusy, configured, configure, sections, renderSlot, renderFactory, inMore, versions, detail, onBack, onSetEnabled, onUninstall, onUpdate, onSetRowEnabled, onEnsureVersions, onCheckVersions, onUpdateVersion, }) {
    const { title, description, beta } = packageText(pkg, resolveText);
    const newer = versionUpdate(versions);
    const status = packageStatus(pkg);
    const subject = { kind: 'bundle', pkg: packageRef(pkg) };
    const setEnabled = useCallback((enabled) => { onSetEnabled(pkg, enabled); }, [onSetEnabled, pkg]);
    const uninstall = useCallback(() => { onUninstall(pkg); }, [onUninstall, pkg]);
    const update = useCallback(() => { onUpdate(pkg); }, [onUpdate, pkg]);
    const checkVersions = useCallback(() => { onCheckVersions(pkg); }, [onCheckVersions, pkg]);
    const updateVersion = useCallback((version) => { onUpdateVersion(pkg, version); }, [onUpdateVersion, pkg]);
    return (_jsxs("div", { className: css.detail, "data-plugin-detail": pkg.name, children: [_jsx(DetailTop, { crumbLabel: inMore ? t('backToPackage', { name: t('moreTitle') }) : t('backToList'), crumbText: t(inMore ? 'moreTitle' : 'crumbRoot'), onBack: onBack, icon: _jsx(PackageArtwork, { src: pkg.meta?.icon }, pkg.meta?.icon), actions: (_jsxs("div", { className: css.detailActions, children: [renderSlot('plugins.detail.actions', { subject }), updateAvailable(pkg) ? (_jsx(Button, { variant: "outline", size: "sm", icon: _jsx(IconRefreshOutlineRegular, { size: 13 }), disabled: busy, "aria-label": t('updateLabel', { name: title }), onClick: update, children: t('update') })) : null, newer === undefined ? null : (_jsx(UpdateVersionButton, { version: newer, t: t, busy: busy, onUpdate: updateVersion })), pkg.installed || pkg.removable
                            ? (_jsx(Button, { variant: "outline", size: "sm", className: css.danger, icon: _jsx(IconTrashOutlineRegular, { size: 13 }), "aria-label": t('uninstallLabel', { name: title }), disabled: busy || !pkg.removable || pkg.readOnlyReason !== undefined, onClick: uninstall, children: t('uninstall') }))
                            : null, _jsx(EnableSwitch, { pkg: pkg, title: title, t: t, busy: busy, onSetEnabled: setEnabled })] })) }), _jsxs("div", { className: css.detailMain, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("h3", { className: css.detailTitle, children: title }), pkg.version === undefined ? null : _jsx(Tag, { className: css.versionTag, tone: "neutral", children: t('versionTag', { version: pkg.version }) }), beta ? _jsx(Tag, { className: css.statusTag, tone: "info", children: t('statusBeta') }) : null, _jsx(StatusTag, { status: status, t: t }), pkg.availability === 'missing' ? _jsx(Tag, { className: css.statusTag, children: t(pkg.installed ? 'statusMissingFiles' : 'statusNotInstalled') }) : null, updateAvailable(pkg) || newer !== undefined ? _jsx(Tag, { className: css.statusTag, tone: "info", children: t('statusUpdateAvailable') }) : null, renderSlot('plugins.detail.badge', { subject })] }), _jsx("p", { className: css.detailName, children: _jsx("code", { "data-plugin-name": true, children: pkg.name }) }), description === undefined ? null : _jsx("p", { className: css.detailDesc, children: description })] }), _jsx(MetadataError, { error: pkg.meta?.error, t: t }), pkg.error === undefined ? null : _jsxs("p", { className: css.reason, role: "status", children: [t('reasonLabel'), ": ", managementText(pkg.error, t)] }), pkg.readOnlyReason === undefined ? null : _jsx("p", { className: css.reason, role: "status", children: managementText({ code: pkg.readOnlyReason }, t) }), _jsxs("div", { className: css.detailSections, children: [detail, configured
                        ? (_jsx("section", { className: css.detailSection, "data-plugin-config": true, children: renderSlot('plugins.bundle.config', { view: 'page' }, { entryKey: pkg.name }) }))
                        : null, sections.map(section => (_jsx("section", { className: css.detailSection, "data-plugin-config": true, children: renderFactory('settings.section.view', { id: section.id, close: onBack }) }, section.id))), pkg.availability === 'missing' || (pkg.error !== undefined && pkg.rows.length === 0) ? null : (_jsx(RowsSection, { rows: pkg.rows, t: t, resolveText: resolveText, toggle: pkg.enabled ? { busy: row => busy || rowBusy(row), onSetEnabled: onSetRowEnabled } : undefined, configure: configure })), _jsx(VersionSection, { pkg: pkg, check: versions, t: t, busy: busy, onEnsure: onEnsureVersions, onCheck: checkVersions, onUpdate: updateVersion }), _jsx(SourceSection, { pkg: pkg, t: t }), renderSlot('plugins.detail.section', { subject })] })] }));
}
/** Output lines an install run's terminal shows before its middle folds: the first and last six of a long pnpm log. */
const INSTALL_TERMINAL_LINES = 12;
/** The install terminal's display copy, from the tab's dictionary. */
function terminalLabels(t) {
    return {
        commandLine: line => t('terminalCommandLine', { n: String(line) }),
        /* v8 ignore next -- the Host reports a killed pnpm as a null exit code, never a signal name; the label interface needs one */
        signal: signal => t('terminalSignal', { signal }),
        exitCode: code => t('terminalExitCode', { code: String(code) }),
        noExitCode: t('terminalNoExitCode'),
        running: t('terminalRunning'),
        failed: t('terminalFailed'),
        done: t('terminalDone'),
        copy: t('terminalCopy'),
        copied: t('terminalCopied'),
        noOutput: t('terminalNoOutput'),
        collapseAria: t('terminalCollapseAria'),
        collapse: t('terminalCollapse'),
        expandAria: hidden => t('terminalExpandAria', { n: String(hidden) }),
        expand: hidden => t('terminalExpand', { n: String(hidden) }),
    };
}
/** The sentence under the field for a spec the check refused. */
const INPUT_PROBLEM_KEYS = {
    'invalid-spec': 'installProblemInvalid',
    'already-installed': 'installProblemInstalled',
    'shipped': 'installProblemShipped',
    'not-found': 'installProblemNotFound',
    'not-a-package': 'installProblemNotPackage',
    'not-a-bundle': 'installProblemNotBundle',
    'network': 'installProblemNetwork',
    'unknown': 'installProblemUnknown',
};
/** The spec form the install guide shows, with an example the person can drop into the field. */
const GUIDE_EXAMPLES = [
    { key: 'id', titleKey: 'installGuideIdTitle', exampleKey: 'installGuideIdExample', hintKey: 'installGuideIdHint' },
];
/** One guide row: a spec form's title and hint, its example, and the button that drops the example into the field. */
function GuideExampleRow({ title, hint, example, disabled, t, onFill }) {
    const fill = useCallback(() => { onFill(example); }, [example, onFill]);
    return (_jsxs("li", { className: css.guideItem, children: [_jsxs("div", { className: css.guideMain, children: [_jsx("span", { className: css.guideTitle, children: title }), _jsx("span", { className: css.guideHint, children: hint }), _jsxs("span", { className: css.guideExample, children: [_jsx("span", { className: css.guideExampleLabel, children: t('installGuideExampleLabel') }), _jsx("code", { children: example })] })] }), _jsx(Button, { variant: "outline", size: "sm", "aria-label": t('installGuideFillAria', { example }), disabled: disabled, onClick: fill, children: t('installGuideFill') })] }));
}
/** The one-line reading of a classified pnpm failure. */
const FAILURE_KIND_KEYS = {
    'pnpm-missing': 'installFailurePnpmMissing',
    'timeout': 'installFailureTimeout',
    'not-found': 'installFailureNotFound',
    'no-matching-version': 'installFailureNoMatchingVersion',
    'network': 'installFailureNetwork',
    'disk-full': 'installFailureDiskFull',
    'permission': 'installFailurePermission',
    'build-blocked': 'installFailureBuildBlocked',
    'integrity': 'installFailureIntegrity',
    'unknown': 'installFailureGeneric',
};
/** The navigation value of the page's own tab; contributed tabs use their registration ids. */
const INSTALLED_TAB = 'installed';
/** The heading of each screen past the spec. */
const SCREEN_TITLE_KEYS = {
    starting: 'installStarting',
    running: 'installingTitle',
    cancelling: 'installCancelling',
    applying: 'installApplying',
    unconfirmed: 'installUnconfirmedTitle',
    unknown: 'installUnknownTitle',
    done: 'installedTitle',
    failed: 'installFailedTitle',
};
/** What the spec's kind reads as when the package carries no description of its own. */
const SUBJECT_KIND_KEYS = {
    registry: undefined,
    path: 'installSubjectPath',
    git: 'installSubjectGit',
    tarball: 'installSubjectTarball',
};
/** A check no registry answered names every registry asked; any other refusal reads by its problem. */
function inputProblemSentence(problem, t, resolved) {
    const asked = problem.registries ?? [];
    return problem.problem === 'network' && asked.length > 1
        ? t('installProblemNetworkAll', { registries: registryList(asked, t, resolved) })
        : t(INPUT_PROBLEM_KEYS[problem.problem], { reason: problem.reason });
}
/** The registries asked, by name, in the dictionary's list form. */
function registryList(registries, t, resolved) {
    return registries.map(registry => registryText(registry, t, resolved).name).join(t('registryListSeparator'));
}
/** An option's name with its host in tertiary text, unless the host is the name. */
function registryOption(registry, t, resolved) {
    const { name, host } = registryText(registry, t, resolved);
    return name === host ? name : _jsxs(_Fragment, { children: [name, ' ', _jsx("span", { className: css.registryHint, children: host })] });
}
/**
 * The failed screen's one line: a pnpm failure by its kind, a refusal by its
 * code, any other failure in the Host's words; the run's output stays behind the details.
 * A run the Host laid at the spec's own host says so; one it laid at a registry
 * names every registry asked when there were several.
 */
function failureText(failure, t, install) {
    if (failure === null)
        return t('installFailureGeneric');
    // A compatibility refusal is the package's own answer, whatever pnpm's exit classified the run as.
    if (failure.error?.code === 'incompatible-version')
        return managementText({ ...failure.error, installing: true }, t);
    // Blocked scripts the Host could not name leave the person to allow them in the profile's pnpm settings by hand.
    if (failure.kind === 'build-blocked' && !failure.pendingBuilds?.length)
        return t('installFailureBuildBlockedManual');
    const host = install?.subject?.host;
    if (failure.failedAt === 'spec-host' && host !== undefined)
        return t('installFailureNetworkHost', { host });
    const asked = install?.attempts?.registries ?? [];
    if (failure.failedAt === 'registry' && (failure.kind === 'network' || failure.kind === 'timeout') && asked.length > 1) {
        return t('installFailureNetworkAll', { registries: registryList(asked, t, install?.registries?.resolved ?? null) });
    }
    if (failure.kind !== undefined)
        return t(FAILURE_KIND_KEYS[failure.kind]);
    if (failure.error !== undefined)
        return managementText(failure.error, t);
    if (failure.reason !== '')
        return failure.reason;
    // An enabled install that failed applying the bundle names that step, never the install command it already finished.
    return failure.stage === 'enable' && failure.enabled === true ? t('installFailedEnabling') : t('installFailureGeneric');
}
/** The package an install is about: its name, one-liner, version, and, when `showSpec` is set, its spec. */
function SubjectBlock({ lines, t }) {
    return (_jsxs("div", { className: css.subject, "data-install-subject": lines.spec, children: [_jsx("p", { className: css.subjectName, children: lines.title }), lines.description === undefined ? null : _jsx("p", { className: css.subjectDesc, children: lines.description }), lines.version === undefined ? null : _jsx("p", { className: css.subjectMeta, children: t('installVersion', { version: lines.version }) }), lines.showSpec ? _jsx("p", { className: css.subjectSpec, children: lines.spec }) : null] }));
}
/** The checked package as the Host read it before installing; a confirmed version keeps its tab's name and version. */
function SubjectCard({ subject, confirmed, t }) {
    const kindKey = SUBJECT_KIND_KEYS[subject.kind];
    return (_jsx(SubjectBlock, { t: t, lines: {
            spec: subject.spec,
            title: confirmed?.title ?? subject.name ?? subject.spec,
            description: subject.description ?? (kindKey === undefined ? undefined : t(kindKey)),
            version: subject.version ?? confirmed?.version,
            showSpec: confirmed !== undefined,
        } }));
}
/** Track one install field's composition, including Safari's 10ms post-composition Enter window. */
function useInstallComposition(active) {
    const composition = useRef({ active: false, until: 0 });
    useEffect(() => { composition.current = { active: false, until: 0 }; }, [active]);
    return {
        onCompositionStart: () => { composition.current.active = true; },
        onCompositionEnd: () => { composition.current = { active: false, until: Date.now() + 10 }; },
        onBlur: () => { composition.current = { active: false, until: 0 }; },
        isComposing: (event) => event.isComposing || Reflect.get(event, 'keyCode') === 229
            || composition.current.active || Date.now() < composition.current.until,
    };
}
/**
 * The install dialog: the spec and its check, then the installing, installed,
 * and failed screens over the same subject card. A failed run that left
 * install scripts undecided shows them for approval in place of plain retry.
 */
function InstallDialog({ install, t, onClose, onEditSpec, onRun, onCancel, onReconcile, onToggleDetails, onEnableNow, onApproveBuilds, onToggleRegistry, onChooseRegistry, onChangeRegistry, onUseGithubMirror, Portal, }) {
    const errorId = useId();
    const templateHintId = useId();
    const guideId = useId();
    const registryId = useId();
    const registryErrorId = useId();
    const [guideOpen, setGuideOpen] = useState(false);
    const [customRegistryDraft, setCustomRegistryDraft] = useState('');
    const { phase } = install;
    // The registry options float over the dialog from their toggle, so unfolding them never adds to its height;
    // the store folds them when a run starts, so they show at the spec only.
    const registryToggleRef = useRef(null);
    const registryPanelRef = useRef(null);
    const registryCustomRef = useRef(null);
    const registryShown = install.registryOpen && phase === 'idle';
    const specComposition = useInstallComposition(install.open && phase === 'idle');
    const registryComposition = useInstallComposition(install.open && registryShown);
    const registryAnchorName = `--dsh-registry-${registryId.replace(/[^\w-]/g, '')}`;
    useEffect(() => {
        if (registryShown && install.registryError)
            registryCustomRef.current?.focus();
    }, [registryShown, install.registryError]);
    // The hook only ever asks to close.
    useDismissOnOutsidePointer(registryToggleRef, registryShown, onToggleRegistry, registryPanelRef);
    // Escape folds the options and goes no further: the dialog under them listens for the same key.
    const onRegistryKeyDown = useCallback((event) => {
        if (event.key !== 'Escape')
            return;
        event.stopPropagation();
        onToggleRegistry();
    }, [onToggleRegistry]);
    const anotherWay = githubRecoveryRegistry(install) !== undefined && asksMirror(install);
    const switchToMirror = useCallback(() => {
        // The mirror is already asked, so the form opens with the package-name guide.
        if (anotherWay)
            setGuideOpen(true);
        onUseGithubMirror();
    }, [anotherWay, onUseGithubMirror]);
    if (githubRecoveryRegistry(install) !== undefined) {
        return (_jsx(Modal, { open: install.open, onClose: onClose, title: t(install.failure?.kind === 'timeout' ? 'installGithubTimeoutTitle' : 'installGithubFailedTitle'), closeLabel: t('close'), description: t('installGithubFailedDescription'), footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onClose, children: t('cancel') }), _jsx(Button, { variant: "primary", autoFocus: true, onClick: switchToMirror, children: t(anotherWay ? 'installTryAnotherWay' : 'installUseGithubMirror') })] })) }));
    }
    if ((phase === 'idle' || phase === 'checking') && install.confirmed !== undefined) {
        // A confirmed spec has no form to return to: the dialog names the plugin and version above the spec, with its
        // check, a refusal with a retry, or, after a cancelled run, Install.
        const checking = phase === 'checking';
        const problem = install.inputError;
        return (_jsx(Modal, { open: install.open, onClose: onClose, title: t(problem === null ? 'installConfirmedTitle' : 'installConfirmedRefused'), closeLabel: t('close'), className: css.installDialog, footer: checking ? undefined : (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onClose, children: t('close') }), _jsx(Button, { variant: "primary", autoFocus: true, onClick: onRun, children: t(problem === null ? 'installRun' : 'retry') })] })), children: _jsxs("div", { className: css.installBody, "data-install-phase": phase, children: [_jsx(SubjectBlock, { t: t, lines: { spec: install.spec, ...install.confirmed, showSpec: true } }), checking
                        ? _jsxs("p", { className: `${css.status} ${css.statusWithDot}`, role: "status", children: [_jsx(StateDot, { state: "ongoing" }), t('installChecking')] })
                        : problem === null
                            ? null
                            : (_jsx("p", { className: css.inputError, role: "alert", children: inputProblemSentence(problem, t, install.registries?.resolved ?? null) }))] }) }));
    }
    if (phase === 'idle' || phase === 'checking') {
        const checking = phase === 'checking';
        const empty = install.spec.trim() === '';
        const choice = install.registry;
        const resolved = install.registries?.resolved ?? null;
        const chosenTitle = choice.kind === 'custom' ? t('registryCustom') : registryText(choice.registry, t, resolved).name;
        const inputSentence = install.inputError === null ? null : inputProblemSentence(install.inputError, t, resolved);
        const templateHint = install.spec === INSTALL_GIT_EXAMPLE
            ? t('installGitTemplateHint')
            : install.spec === INSTALL_PATH_EXAMPLE ? t('installPathTemplateHint') : null;
        return (_jsx(Modal, { open: install.open, onClose: onClose, title: t('installTitle'), closeLabel: t('close'), ...install.mirrorRecovery ? {} : { description: t('installDescription') }, className: css.installDialog, contentClassName: css.installContent, footer: (_jsxs("div", { className: css.installFooter, children: [_jsxs("p", { className: css.installSafety, role: "note", children: [_jsx(IconWarningOutlineRegular, { size: 14, "aria-hidden": "true" }), _jsxs("span", { className: css.installSafetyText, children: [_jsx("span", { children: t('installGuideSafety') }), _jsx("span", { children: t('installUpgradeNotice') })] })] }), _jsxs(Button, { variant: "primary", className: css.wide, disabled: checking || empty, "aria-busy": checking, onClick: onRun, children: [checking ? _jsx(StateDot, { state: "ongoing" }) : null, t(checking ? 'installChecking' : 'installRun')] })] })), children: _jsxs("div", { className: css.installBody, children: [_jsx("div", { className: css.installField, children: _jsx("input", { type: "text", autoFocus: install.mirrorRecovery === true, "data-modal-autofocus": true, value: install.spec, placeholder: t('installSpecPlaceholder'), disabled: checking, "aria-label": t(install.mirrorRecovery ? 'installPackageLabel' : 'installSpecLabel'), "aria-invalid": install.inputError !== null, "aria-describedby": inputSentence !== null ? errorId : templateHint !== null ? templateHintId : undefined, onChange: (event) => { onEditSpec(event.currentTarget.value); }, onCompositionStart: specComposition.onCompositionStart, onCompositionEnd: specComposition.onCompositionEnd, onBlur: specComposition.onBlur, onKeyDown: (event) => {
                                if (specComposition.isComposing(event.nativeEvent))
                                    return;
                                if (event.key === 'Enter' && !empty && !checking)
                                    onRun();
                            } }) }), inputSentence === null
                        ? null
                        : _jsx("p", { id: errorId, className: css.inputError, role: "alert", children: inputSentence }), inputSentence === null && templateHint !== null
                        ? _jsx("p", { id: templateHintId, className: css.templateHint, role: "status", children: templateHint })
                        : null, _jsxs("div", { className: css.optionsRow, children: [_jsxs("button", { type: "button", className: css.guideToggle, "aria-expanded": guideOpen, "aria-controls": guideId, onClick: () => { setGuideOpen(open => !open); }, children: [_jsx(IconChevronDownOutlineRegular, { className: css.guideChevron, "aria-hidden": "true" }), _jsx("span", { children: t(guideOpen ? 'installGuideHide' : 'installGuideToggle') })] }), _jsxs("button", { ref: registryToggleRef, style: { anchorName: registryAnchorName }, type: "button", className: css.registryToggle, "aria-expanded": install.registryOpen, "aria-controls": registryId, "aria-haspopup": "dialog", disabled: checking, onClick: onToggleRegistry, children: [_jsx("span", { children: t('registryToggle') }), ' ', _jsx("span", { className: css.registryChosen, children: chosenTitle }), _jsx(IconChevronDownOutlineRegular, { className: css.guideChevron, "aria-hidden": "true" })] })] }), guideOpen
                        ? (_jsx("div", { id: guideId, className: css.guide, "data-install-guide": true, children: _jsx("ol", { className: css.guideList, children: GUIDE_EXAMPLES.map(({ key, titleKey, exampleKey, hintKey }) => (_jsx(GuideExampleRow, { t: t, title: t(titleKey), hint: t(hintKey), example: t(exampleKey), disabled: checking, onFill: onEditSpec }, key))) }) }))
                        : null, registryShown && _jsx(Portal, { onKeyDownCapture: onRegistryKeyDown, children: _jsxs("fieldset", { ref: registryPanelRef, id: registryId, className: css.registry, style: { positionAnchor: registryAnchorName }, "data-install-registry": true, "aria-label": t('registryLegend'), onKeyDown: (event) => {
                                if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing)
                                    return;
                                event.preventDefault();
                                event.stopPropagation();
                                const radio = event.currentTarget.querySelector('input[type="radio"]:checked');
                                const field = registryCustomRef.current;
                                if (event.shiftKey && event.target === field)
                                    radio?.focus();
                                else if (!event.shiftKey && event.target !== field)
                                    field?.focus();
                                else {
                                    onToggleRegistry();
                                    registryToggleRef.current?.focus();
                                }
                            }, children: [offeredRegistries(install.registries).map((registry) => {
                                    const checked = choice.kind === 'offered' && choice.registry === registry;
                                    return (_jsxs("label", { className: css.registryOption, "data-checked": checked, children: [_jsx("input", { type: "radio", name: registryId, checked: checked, onChange: () => {
                                                    if (choice.kind === 'custom')
                                                        setCustomRegistryDraft(choice.url);
                                                    onChooseRegistry({ kind: 'offered', registry });
                                                } }), _jsx("span", { className: css.registryTitle, children: registryOption(registry, t, resolved) })] }, registry ?? ''));
                                }), _jsxs("div", { className: css.registryOption, "data-checked": choice.kind === 'custom', onClick: (event) => {
                                        // Keep label activation from moving focus back to the radio.
                                        if (event.target.matches?.('input') !== true)
                                            event.preventDefault();
                                        registryCustomRef.current?.focus();
                                    }, children: [_jsxs("label", { className: css.registryCustomPick, children: [_jsx("input", { type: "radio", name: registryId, checked: choice.kind === 'custom', onChange: () => {
                                                        onChooseRegistry({ kind: 'custom', url: customRegistryDraft });
                                                        registryCustomRef.current?.focus();
                                                    } }), _jsx("span", { className: css.registryTitle, children: _jsx("span", { children: t('registryCustom') }) })] }), _jsx("input", { ref: registryCustomRef, type: "text", className: css.registryCustomField, "aria-label": t('registryCustom'), placeholder: t('registryCustomPlaceholder'), value: choice.kind === 'custom' ? choice.url : customRegistryDraft, "aria-invalid": install.registryError, "aria-describedby": install.registryError ? registryErrorId : undefined, onFocus: () => {
                                                if (pointerModality() && choice.kind !== 'custom')
                                                    onChooseRegistry({ kind: 'custom', url: customRegistryDraft });
                                            }, onChange: (event) => { onChooseRegistry({ kind: 'custom', url: event.currentTarget.value }); }, onCompositionStart: registryComposition.onCompositionStart, onCompositionEnd: registryComposition.onCompositionEnd, onBlur: registryComposition.onBlur, onKeyDown: (event) => {
                                                if (registryComposition.isComposing(event.nativeEvent))
                                                    return;
                                                if (event.key === 'Enter' && !empty)
                                                    onRun();
                                            } }), install.registryError
                                            ? _jsx("p", { id: registryErrorId, className: css.inputError, role: "alert", children: t('registryCustomInvalid') })
                                            : null, _jsx("span", { className: css.registryHint, children: t('registryCustomHint') })] })] }) })] }) }));
    }
    const heading = t(phase === 'done' && install.subject?.bundled ? 'installBundledTitle' : SCREEN_TITLE_KEYS[phase]);
    const pending = isInstallPending(phase);
    // A settled screen whose install never reported a run can say the details received no terminal output.
    const settledDetails = phase === 'failed' || phase === 'done' || phase === 'unknown';
    const cancellable = phase === 'starting' || phase === 'running' || phase === 'unconfirmed';
    const stoppable = cancellable || phase === 'failed' || phase === 'unknown';
    const failure = install.failure;
    const uncertainty = failure?.uncertainty;
    const uncertaintyText = failure?.uncertainty === undefined ? null : t({
        result: 'installResultUnconfirmed',
        cancellation: phase === 'applying' ? 'installApplyingCancellationError' : 'installCancelUnconfirmed',
        acceptance: 'installAwaitingAcceptance',
    }[failure.uncertainty], { reason: failure.reason });
    const pendingBuilds = phase === 'failed' ? install.failure?.pendingBuilds ?? [] : [];
    const approvable = pendingBuilds.length > 0;
    const firstRun = install.runs[0];
    // The registries the Host asked, once there is more than one: the attempt under way while it runs, a badge on each run.
    const asked = install.attempts !== null && install.attempts.registries.length > 1 ? install.attempts : null;
    const current = asked === null ? undefined : asked.registries.at(-1);
    const previous = asked === null ? undefined : asked.registries.at(-2);
    const resolved = install.registries?.resolved ?? null;
    const attemptLine = pending && asked !== null && current !== undefined && previous !== undefined
        ? t('installAttempt', {
            previous: registryText(previous, t, resolved).name, registry: registryText(current, t, resolved).name,
            index: String(asked.registries.length), total: String(asked.total),
        })
        : null;
    // Another registry is worth offering only for a failure the Host laid at the one it asked.
    const changeable = phase === 'failed' && !approvable && install.failure?.failedAt === 'registry' && install.confirmed === undefined;
    const subject = install.subject;
    return (_jsx(Modal, { open: install.open, onClose: onClose, title: heading, headless: true, className: css.installDialog, children: _jsxs("div", { className: css.wizard, "data-install-phase": phase, children: [_jsxs("div", { className: css.wizardHead, children: [phase === 'done' || (install.confirmed !== undefined && !pending)
                            ? _jsx("span", {})
                            : (_jsxs("button", { type: "button", className: css.wizardBack, "aria-label": t(install.confirmed !== undefined ? 'cancel' : pending ? 'installCancelAndEdit' : 'installEditAria'), disabled: !stoppable, onClick: onCancel, children: [_jsx(IconChevronLeftOutlineMedium, { "aria-hidden": "true" }), _jsx("span", { children: t(install.confirmed !== undefined ? 'cancel' : pending ? 'installCancelAndEdit' : 'installEdit') })] })), _jsx("button", { type: "button", className: css.wizardClose, "aria-label": t(cancellable ? 'installCloseCancels' : 'close'), onClick: onClose, children: _jsx(IconCloseOutlineMedium, { size: 14 }) })] }), _jsxs("div", { className: css.wizardScroll, children: [_jsxs("div", { className: css.wizardHero, children: [_jsx("span", { className: css.wizardIcon, "data-state": pending ? 'ongoing' : phase === 'done' ? 'done' : 'error', "aria-hidden": "true", children: pending
                                        ? _jsx(StateDot, { state: "ongoing", size: 28 })
                                        : phase === 'done'
                                            ? _jsx(IconCheckCircleFillRegular, { size: 28 })
                                            : _jsx(IconWarningOutlineRegular, { size: 28 }) }), _jsx("h2", { className: css.wizardTitle, role: phase === 'failed' ? 'alert' : 'status', children: heading }), phase === 'done' && subject?.bundled ? _jsx("p", { className: css.wizardSub, children: t('installBundledDescription') }) : null, phase === 'failed' ? _jsx("p", { className: css.wizardSub, children: failureText(install.failure, t, install) }) : null, phase === 'failed' && failure?.stage === 'enable' && failure.enabled === true
                                    && (failure.error !== undefined || failure.reason !== '')
                                    ? _jsx("p", { className: css.wizardSub, children: t('installFailedEnabling') })
                                    : null, attemptLine === null ? null : _jsx("p", { className: css.wizardSub, children: attemptLine }), uncertaintyText === null ? null : _jsx("p", { className: css.wizardSub, role: "alert", children: uncertaintyText }), phase === 'unknown' ? _jsx("p", { className: css.wizardSub, children: t('installUnknownDescription') }) : null] }), subject === null
                            ? null
                            : _jsx(SubjectCard, { subject: phase === 'done' && install.installedVersion !== null ? { ...subject, version: install.installedVersion } : subject, confirmed: install.confirmed, t: t }), approvable
                            ? _jsx(BuildApproval, { names: pendingBuilds, t: t, onApprove: onApproveBuilds })
                            : null, phase === 'done' && install.installed === null
                            ? _jsx("p", { className: css.result, role: "status", children: t('installDoneNothing') })
                            : null, phase === 'done' && install.restartRequired
                            ? _jsx("p", { className: css.resultWarn, role: "status", children: restartText('installDoneRestart', install.restartReason, t) })
                            : null, phase === 'done' && subject?.kind === 'registry' && subject.name !== undefined && subject.version !== undefined
                            && install.installedVersion !== null && install.installedVersion !== subject.version
                            // A fallback registry can serve another release than the one inspected, so only a single-registry run is explained.
                            && (install.attempts?.registries.length ?? 1) === 1
                            ? (_jsx("p", { className: css.resultWarn, role: "status", children: t('installDoneOtherVersion', {
                                    installed: install.installedVersion, version: subject.version, exact: `${subject.name}@${subject.version}`,
                                }) }))
                            : null, phase === 'done' && install.approvedBuilds.length > 0
                            ? _jsx("p", { className: css.result, role: "status", children: t('installDoneApproved', { names: install.approvedBuilds.join(', ') }) })
                            : null, _jsxs("div", { className: css.wizardFoot, children: [subject?.bundled ? null : (_jsxs("button", { type: "button", className: css.detailsToggle, "aria-expanded": install.detailsOpen, onClick: onToggleDetails, children: [_jsx("span", { children: t(install.detailsOpen ? 'installDetailsHide' : 'installDetailsShow') }), _jsx(IconChevronDownOutlineRegular, { className: css.detailsChevron, "aria-hidden": "true" })] })), uncertainty === 'result' ? _jsx(Button, { variant: "outline", size: "sm", className: css.footAction, onClick: onReconcile, children: t('installReconcile') }) : null, pending
                                    ? (_jsx(Button, { variant: "outline", size: "sm", className: css.footAction, disabled: !cancellable, onClick: onCancel, children: t(phase === 'cancelling' ? 'installCancelling' : 'installCancel') }))
                                    : null, phase === 'failed' && !approvable
                                    ? (_jsxs("span", { className: css.wizardActions, children: [changeable
                                                ? _jsx(Button, { variant: "outline", size: "sm", className: css.footAction, onClick: onChangeRegistry, children: t('installChangeRegistry') })
                                                : null, _jsx(Button, { variant: "primary", size: "sm", className: css.footAction, onClick: onRun, children: t('installRetry') })] }))
                                    : null] }), install.detailsOpen
                            ? (_jsxs("div", { className: css.detailsBody, children: [firstRun !== undefined
                                        ? _jsx("p", { className: css.installLocation, children: t('installLocation', { dir: firstRun.cwd }) })
                                        : settledDetails
                                            ? _jsx("p", { className: css.installLocation, children: t('installDetailsNoOutput') })
                                            : null, install.runs.map((run, index) => {
                                        const registry = asked?.registries[index];
                                        return (_jsxs("div", { className: css.run, children: [registry === undefined
                                                    ? null
                                                    : _jsx("p", { className: css.attemptBadge, children: t('installAttemptBadge', { index: String(index + 1), registry: registryText(registry, t, resolved).name }) }), _jsx(TerminalBlock, { command: run.command, output: run.output, running: run.exitCode === undefined, exitCode: run.exitCode, maxLines: INSTALL_TERMINAL_LINES, labels: { ...terminalLabels(t), ...phase === 'cancelling' ? { failed: t('installCancelledShort') } : {} }, className: css.terminal })] }, run.jobId));
                                    }), install.logPath === null
                                        ? null
                                        : _jsx("p", { className: css.installLocation, children: t('installLogPath', { path: install.logPath }) })] }))
                            : null] }), phase !== 'done'
                    ? null
                    : install.installed !== null && install.subject?.selection === undefined
                        ? _jsx(Button, { variant: "primary", className: css.wide, disabled: install.enabling, "aria-busy": install.enabling, onClick: onEnableNow, children: t('installEnableNow') })
                        : _jsx(Button, { variant: "primary", className: css.wide, onClick: onClose, children: t('installClose') })] }) }));
}
/** The confirmation an uninstall waits on. */
function ConfirmDialog({ name, t, onConfirm, onCancel }) {
    return (_jsx(Modal, { open: true, onClose: onCancel, title: t('confirmUninstallTitle', { name }), closeLabel: t('close'), description: t('confirmUninstallDescription'), footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onCancel, children: t('cancel') }), _jsx(Button, { variant: "primary", className: css.dangerButton, onClick: onConfirm, children: t('confirmUninstall') })] })) }));
}
/** Render the plugin manager: the official plugins and installed bundles, their pages, the install dialog, and the confirmation. */
export function PluginManagerPage(props) {
    const { t, ensure, renderSlot, resolveText } = props;
    const Portal = props.useDocumentPortal();
    const configurations = props.useConfigurations(snapshot => snapshot.view?.namespaces);
    const formFor = (id) => {
        if (!configurations?.some(view => view.ns === id))
            return undefined;
        const form = props.configForm(id);
        return { state: form.getSnapshot(), mutate: (ops, revision) => form.mutate(ops, revision) };
    };
    const state = props.usePluginManager(snapshot => snapshot);
    const ledger = props.useConfigLedger(snapshot => snapshot);
    // What is open; a package that leaves the list (uninstalled) drops back to the cards.
    const view = props.useStore(state => state.view), { setView, setTab } = props.actions;
    const tabs = props.usePluginTabs(snapshot => snapshot);
    const bundleDetails = props.useBundleDetails(snapshot => snapshot);
    const language = props.useLocale(snapshot => snapshot.active);
    const selectedTab = props.useStore(state => state.tab);
    // A contributed tab that left the ledger falls back to Installed, and stays there when it returns.
    const tab = tabs.some(item => item.id === selectedTab) ? selectedTab : INSTALLED_TAB;
    useEffect(() => { if (tab !== selectedTab)
        setTab(tab); }, [tab, selectedTab, setTab]);
    const tabsId = useId();
    const [activation, setActivation] = useState(null);
    const [headerRef] = useState(props.createHeaderRef);
    useEffect(() => { ensure(); }, [ensure]);
    // Installation highlights visible cards without changing the user's current page.
    const { highlight, clearHighlight } = { highlight: state.highlight, clearHighlight: props.clearHighlight };
    useEffect(() => {
        if (highlight === null)
            return;
        const card = document.querySelector(`[data-plugin-package="${highlight}"]`);
        if (card !== null && typeof card.scrollIntoView === 'function')
            card.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const timer = setTimeout(clearHighlight, HIGHLIGHT_MS);
        return () => { clearTimeout(timer); };
    }, [highlight, clearHighlight]);
    const noticeLine = state.notice === null || state.notice.kind === 'refresh-failed' ? null : noticeText(state.notice, t);
    const desktop = 'dshDesktop' in globalThis;
    const listed = state.packages.filter(pkg => !HIDDEN_BUNDLES.has(pkg.name)
        && (desktop || !DESKTOP_ONLY_BUNDLES.has(pkg.name))
        && (pkg.listedByDefault !== false || pkg.enabled || pkg.installed || rowsRunning(pkg))
        && (pkg.installed || pkg.official || pkg.error !== undefined));
    const mine = listed.filter(pkg => !pkg.official);
    const official = listed.filter(pkg => pkg.official);
    // Both lists read one order over the eligible bundles: the main list holds the always-held ones plus the held-back
    // ones the profile enabled, and the More list holds the eligible ones, so enabling a bundle from the More list pins it
    // to the main list without moving it among its neighbours there.
    const ordered = orderOptionalBundles(official);
    const pinned = new Set(official.filter(pinnedToMainList).map(pkg => pkg.name));
    const extensions = ordered.filter(pkg => pinned.has(pkg.name));
    const more = ordered;
    const loaded = state.status === 'ready' || state.status === 'error';
    const refreshing = state.refreshStatus === 'refreshing';
    const openPkg = view.kind === 'package' || view.kind === 'row'
        ? listed.find(pkg => pkg.name === view.name)
        : undefined;
    const openItem = view.kind === 'item' ? ledger.items.find(item => item.id === view.id) : undefined;
    // A plugin's settings page also shows on the listed row whose module registered it, or else on the bundle whose
    // package registered it, when that row or bundle registers no configuration of its own; Settings shows it either way.
    const rowModules = new Set(listed.flatMap(pkg => pkg.rows.map(row => row.moduleName)));
    const sectionsOf = (pkg, row) => ledger.rows.has(rowConfigKey(pkg.name, row.rowId)) ? [] : ledger.sections.filter(section => section.module === row.moduleName);
    const bundleSections = (pkg) => ledger.bundles.has(pkg.name) || rowModules.has(pkg.name)
        ? []
        : ledger.sections.filter(section => section.module === pkg.name);
    const openRow = view.kind === 'row' && openPkg !== undefined ? openPkg.rows.find(row => row.rowId === view.rowId) : undefined;
    const onInstalled = tab === INSTALLED_TAB;
    const showsCards = !onInstalled || (openPkg === undefined && openItem === undefined);
    const detailFromMore = (view.kind === 'package' || view.kind === 'row')
        && (view.from === 'more' || (openPkg !== undefined && MORE_BUNDLES.includes(view.name) && !pinned.has(view.name)));
    const showsMoreList = onInstalled && showsCards && (view.kind === 'more' || detailFromMore);
    // The selected contributed tab. Its own page shows only on the tab that opened it, under a crumb that names the tab.
    const contributedTab = onInstalled ? undefined : tabs.find(item => item.id === tab);
    const tabPage = view.kind === 'tabPage' && view.tab === tab ? view.page : undefined;
    const showsMainList = showsCards && !showsMoreList && tabPage === undefined;
    const installedCards = onInstalled && showsCards;
    const openPkgInMore = openPkg !== undefined && openPkg.official && detailFromMore;
    const returnTab = view.kind === 'package' || view.kind === 'row' ? view.returnTab : undefined;
    const backToMore = openPkgInMore && returnTab === undefined;
    const pkgOrigin = returnTab !== undefined ? { returnTab } : backToMore ? { from: 'more' } : {};
    // The Installed tab's panel, whatever it currently shows; the More list is not a tab panel.
    const installedPanel = tabs.length === 0 || showsMoreList
        ? {}
        : { role: 'tabpanel', id: `${tabsId}-${INSTALLED_TAB}-panel`, 'aria-labelledby': `${tabsId}-${INSTALLED_TAB}` };
    // A contributed tab's panel; its own page shows without the tabs, so it is not a tab panel then.
    const tabPanel = tabPage === undefined
        ? { role: 'tabpanel', id: `${tabsId}-${tab}-panel`, 'aria-labelledby': `${tabsId}-${tab}` }
        : {};
    const activated = listed.find(pkg => pkg.name === activation && pkg.enabled && !state.busy.includes(pkg.name));
    const setBundleEnabled = useCallback((name, enabled) => {
        setActivation(enabled ? name : null);
        props.setEnabled(name, enabled);
    }, [props]);
    const setRowEnabled = useCallback((row, enabled) => {
        /* v8 ignore next -- a row without a live entry has its switch disabled */
        if (row.entryId !== undefined)
            props.setRowEnabled(row.entryId, enabled);
    }, [props]);
    const backToList = useCallback(() => { setView({ kind: 'list' }); }, [setView]);
    const backFromPackage = useCallback(() => {
        if (returnTab !== undefined)
            setTab(returnTab);
        setView({ kind: backToMore ? 'more' : 'list' });
    }, [backToMore, returnTab, setTab, setView]);
    const rowInFlight = useCallback((row) => row.entryId !== undefined && state.busy.includes(rowKey(row.entryId)), [state.busy]);
    const enableInstalledNow = useCallback(() => {
        setActivation(state.install.installed);
        props.enableInstalled();
    }, [props, state.install.installed]);
    const openPackage = useCallback((pkg) => {
        setActivation(null);
        setView({ kind: 'package', name: pkg.name, ...showsMoreList ? { from: 'more' } : {} });
    }, [setView, showsMoreList]);
    const openItemCard = useCallback((id) => { setView({ kind: 'item', id }); }, [setView]);
    const openMoreList = useCallback(() => { setView({ kind: 'more' }); }, [setView]);
    const backToPackage = useCallback((pkg) => {
        setView({ kind: 'package', name: pkg.name, ...pkgOrigin });
    }, [pkgOrigin, setView]);
    const setPackageEnabled = useCallback((pkg, enabled) => {
        setBundleEnabled(pkg.name, enabled);
    }, [setBundleEnabled]);
    const uninstallPackage = useCallback((pkg) => { props.uninstall(pkg.name); }, [props]);
    const updatePackage = useCallback((pkg) => { props.update(pkg.name); }, [props]);
    const checkPackageVersions = useCallback((pkg) => { props.checkVersions(pkg.name); }, [props]);
    const updatePackageVersion = useCallback((pkg, version) => {
        props.openUpdate(pkg.name, version);
    }, [props]);
    const configure = (pkg) => ({
        has: row => ledger.rows.has(rowConfigKey(pkg.name, row.rowId)) || sectionsOf(pkg, row).length > 0,
        open: (row) => { setView({ kind: 'row', name: pkg.name, rowId: row.rowId, ...pkgOrigin }); },
    });
    const updates = updatesNote(mine, state, t);
    const updatePkg = state.update === null ? undefined : state.packages.find(pkg => pkg.name === state.update?.packageName);
    const packageBusy = (pkg) => bundleBusy(state, pkg.name);
    const packageCard = (pkg) => (_jsx(PackageCard, { pkg: pkg, t: t, resolveText: resolveText, busy: packageBusy(pkg), highlighted: state.highlight === pkg.name, newer: versionUpdate(state.versions[pkg.name]), onOpen: openPackage, onSetEnabled: setPackageEnabled }, pkg.name));
    const rowIcons = new Map(state.packages.flatMap(pkg => pkg.rows.flatMap(row => row.meta?.icon ? [[row.rowId, row.meta.icon]] : [])));
    const basicCards = ledger.items.map(item => (_jsx(ItemCard, { icon: rowIcons.get(item.id), item: item, t: t, renderSlot: renderSlot, onOpen: openItemCard }, `item:${item.id}`)));
    const renderGroup = (id, heading, cards) => {
        const offersMore = id === 'extensions' && more.length > 0;
        if (cards.length === 0 && !offersMore)
            return null;
        return (_jsxs("section", { className: css.group, "data-plugin-scope": "global", "data-plugin-group": id, children: [_jsxs("div", { className: css.groupHead, children: [_jsx("h3", { className: css.groupTitle, children: heading }), offersMore ? (_jsxs(Button, { size: "sm", className: css.groupMore, onClick: openMoreList, children: [t('moreAction'), _jsx(IconChevronRightOutlineRegular, { size: 14, "aria-hidden": "true" })] })) : null] }), cards.length > 0 ? _jsx("ul", { className: css.cards, children: cards }) : null] }));
    };
    return (_jsxs("section", { className: css.page, "data-plugin-panel": true, "aria-busy": state.status === 'loading' || refreshing, children: [showsMoreList ? (_jsxs("header", { className: css.moreHead, "data-window-drag": true, children: [_jsx(Button, { size: "sm", className: css.moreBack, "aria-label": t('backToList'), onClick: backToList, children: _jsx(IconChevronLeftOutlineMedium, { size: 20, "aria-hidden": "true" }) }), _jsx("h1", { className: css.pageTitle, children: t('moreTitle') })] })) : null, _jsxs("div", { className: css.pageBody, "data-plugin-body": true, children: [showsMainList
                        && (_jsx("div", { className: `${css.pageBar}${tabs.length > 0 ? ` ${css.pageBarWithTabs}` : ''}`, "data-plugin-bar": true, ref: headerRef, children: _jsxs("header", { className: css.pageHead, "data-window-drag": true, children: [_jsxs("div", { className: css.pageHeading, children: [_jsx("h1", { className: css.pageTitle, "data-plugin-header-part": "title", children: t('title') }), _jsxs("div", { className: css.pageIntro, "data-plugin-header-part": "intro", children: [_jsx("span", { children: t('intro') }), _jsx(Tooltip, { label: t('infoDescription'), side: "bottom", delayMs: 300, maxWidth: 300, portal: true, openOnClick: true, children: _jsx(Button, { variant: "ghost", size: "sm", className: css.infoButton, "aria-label": t('infoLabel'), children: _jsx(IconInfoOutlineRegular, { size: 11, "aria-hidden": "true" }) }) })] })] }), _jsxs("div", { className: css.toolbar, "data-plugin-toolbar": true, "data-plugin-header-part": "toolbar", hidden: !onInstalled, children: [updates === undefined ? null : _jsx("span", { role: "status", className: updates.hidden ? css.progressAnnouncement : css.updatesNote, "data-tone": updates.tone, children: updates.text }), _jsx(Tooltip, { label: t('refresh'), delayMs: 500, focusDelayMs: 500, side: "bottom", portal: true, disabled: !loaded || refreshing, children: _jsx(Button, { variant: "outline", size: "sm", className: css.addButton, "aria-label": t('refresh'), "aria-busy": refreshing, disabled: !loaded || refreshing, onClick: props.refresh, icon: refreshing ? _jsx(StateDot, { state: "ongoing", size: 13 }) : _jsx(IconRefreshOutlineRegular, { size: 13 }), children: state.refreshProgress?.phase === 'checking'
                                                        ? _jsx("span", { className: `${css.toolbarLabel} ${css.refreshCount}`, children: t('refreshCount', { current: String(state.refreshProgress.current), total: String(state.refreshProgress.total) }) })
                                                        : _jsx("span", { className: css.toolbarLabel, children: t('refresh') }) }) }), state.install.requestId === undefined
                                                ? _jsx(AddPluginMenu, { t: t, disabled: !loaded, openInstall: props.openInstall, renderSlot: renderSlot })
                                                : (_jsx(Tooltip, { label: t('installViewTask'), side: "bottom", delayMs: 500, focusDelayMs: 500, portal: true, disabled: !loaded, children: _jsx(Button, { variant: "primary", size: "sm", className: css.addButton, icon: _jsx(IconPlusOutlineRegular, { size: 13 }), "aria-label": t('installViewTask'), disabled: !loaded, onClick: props.openInstall, children: _jsx("span", { className: css.toolbarLabel, children: t('installViewTask') }) }) }))] }), tabs.length > 0
                                        ? (_jsx("div", { className: css.pageTabs, "data-plugin-header-part": "tabs", children: _jsx(SegmentedTabs, { size: "sm", className: css.pageTabList, label: t('tabsLabel'), value: tab, onChange: setTab, items: [
                                                    { value: INSTALLED_TAB, label: t('installedTab'), id: `${tabsId}-${INSTALLED_TAB}`, panelId: `${tabsId}-${INSTALLED_TAB}-panel` },
                                                    ...tabs.map(item => ({ value: item.id, label: item.label, id: `${tabsId}-${item.id}`, panelId: `${tabsId}-${item.id}-panel` })),
                                                ] }) }))
                                        : null] }) })), _jsx(ClientSyncNotice, { sync: props.useClientSync(snapshot => snapshot), t: t, retry: props.retryClient }), contributedTab !== undefined
                        && (_jsxs("div", { className: tabPage === undefined ? css.tabPanel : css.tabPage, ...tabPanel, children: [tabPage === undefined
                                    ? null
                                    : (_jsx(DetailTop, { crumbLabel: t('backToPackage', { name: contributedTab.label }), crumbText: contributedTab.label, onBack: backToList })), renderSlot('plugins.tab', {
                                    install: props.installFrom,
                                    update: props.openGitUpdate,
                                    openPackage: (name) => { setTab(INSTALLED_TAB); setView({ kind: 'package', name, returnTab: tab }); },
                                    page: tabPage,
                                    openPage: (page) => { setView({ kind: 'tabPage', tab, page }); },
                                    closePage: () => { setView({ kind: 'list' }); },
                                }, { only: tab })] })), installedCards && !loaded ? (_jsxs("div", { className: css.installedPanel, ...installedPanel, children: [state.status === 'loading' ? _jsx(ListSkeleton, { label: t('loading') }) : null, state.status === 'unavailable' ? (_jsxs("p", { className: `${css.status} ${css.statusWithDot}`, role: "status", children: [_jsx(StateDot, { state: "idle" }), t('unavailable')] })) : null] })) : null, state.notice === null || noticeLine === null
                        ? null
                        : (_jsx(Toast, { text: noticeLine, icon: _jsx(IconWarningOutlineRegular, {}), holdMs: toastHoldMs(noticeLine), onDone: props.dismissNotice }, state.notice.seq)), !showsCards && state.status === 'error' && !refreshing
                        ? (_jsx(FailureNotice, { message: t(state.refreshStatus === 'failed' ? 'refreshError' : 'error'), retryLabel: t('retry'), onRetry: props.refresh }))
                        : null, onInstalled && loaded && openPkg !== undefined && openRow !== undefined
                        ? (_jsx(RowDetail, { pkg: openPkg, row: openRow, form: formFor(openRow.rowId), sections: sectionsOf(openPkg, openRow), renderFactory: props.renderFactorySlot, t: t, resolveText: resolveText, renderSlot: renderSlot, onBack: backToPackage }))
                        : null, onInstalled && loaded && openPkg !== undefined && openRow === undefined
                        ? (_jsx(PackageDetail, { pkg: openPkg, t: t, resolveText: resolveText, busy: packageBusy(openPkg), rowBusy: rowInFlight, configured: ledger.bundles.has(openPkg.name), configure: configure(openPkg), sections: bundleSections(openPkg), renderFactory: props.renderFactorySlot, renderSlot: renderSlot, inMore: backToMore, detail: (_jsx(BundleDetailSection, { name: openPkg.name, version: openPkg.version, fromNpm: openPkg.availability === 'missing', language: language, details: bundleDetails, t: t, load: props.loadDetail, retry: props.retryDetail, image: props.detailImage })), onBack: backFromPackage, onSetEnabled: setPackageEnabled, onUninstall: uninstallPackage, onUpdate: updatePackage, onSetRowEnabled: setRowEnabled, versions: state.versions[openPkg.name], onEnsureVersions: props.ensureVersions, onCheckVersions: checkPackageVersions, onUpdateVersion: updatePackageVersion }))
                        : null, onInstalled && loaded && openItem !== undefined
                        ? _jsx(ItemDetail, { icon: rowIcons.get(openItem.id), form: formFor(openItem.id), item: openItem, t: t, renderSlot: renderSlot, onBack: backToList })
                        : null, loaded && installedCards
                        ? basicCards.length === 0 && official.length === 0 && mine.length === 0 && state.status !== 'error'
                            ? _jsx("div", { className: css.installedPanel, ...installedPanel, children: _jsx("p", { className: css.empty, children: t('empty') }) })
                            : (_jsxs("div", { className: css.installedPanel, ...installedPanel, children: [showsMoreList ? (_jsx("section", { className: css.group, "data-plugin-scope": "global", "data-plugin-group": "more", children: _jsx("ul", { className: css.cards, children: more.map(packageCard) }) })) : (_jsxs(_Fragment, { children: [renderGroup('basic', t('basicTitle'), basicCards), renderGroup('extensions', t('extensionsTitle'), extensions.map(packageCard)), renderGroup('bundles', t('bundlesTitle'), mine.map(packageCard))] })), state.status === 'error' && !refreshing
                                        ? (_jsx(FailureNotice, { message: t(state.refreshStatus === 'failed' ? 'refreshError' : 'error'), retryLabel: t('retry'), onRetry: props.refresh }))
                                        : null] }))
                        : null, onInstalled && activated !== undefined && !state.install.open
                        ? renderSlot('plugins.bundle.activation', {
                            packageName: activated.name,
                            onDismiss: () => { setActivation(null); },
                            onOpenDetails: () => {
                                setActivation(null);
                                setView({ kind: 'package', name: activated.name, ...showsMoreList ? { from: 'more' } : {} });
                            },
                        }, { entryKey: activated.name }) : null] }), state.update === null ? null : (_jsx(UpdateDialog, { update: state.update, title: updatePkg === undefined ? state.update.packageName : packageText(updatePkg, resolveText).title, t: t, onRun: props.runUpdate, onClose: props.closeUpdate, onToggleOutput: props.toggleUpdateOutput, onApproveBuilds: props.approveUpdateBuildsAndRetry })), _jsx(InstallDialog, { install: state.install, t: t, Portal: Portal, onClose: props.closeInstall, onEditSpec: props.editInstallSpec, onRun: props.runInstall, onCancel: props.cancelInstall, onReconcile: props.reconcileInstall, onToggleDetails: props.toggleInstallDetails, onEnableNow: enableInstalledNow, onApproveBuilds: props.approveBuildsAndRetry, onToggleRegistry: props.toggleRegistryOptions, onChooseRegistry: props.chooseRegistry, onChangeRegistry: props.changeRegistry, onUseGithubMirror: props.useGithubMirror }), state.confirm === null
                ? null
                : (_jsx(ConfirmDialog, { name: packageText(state.packages.find(pkg => pkg.name === state.confirm?.packageName) ?? { name: state.confirm.packageName }, resolveText).title, t: t, onConfirm: props.confirm, onCancel: props.cancelConfirm }))] }));
}
//# sourceMappingURL=PluginManagerPage.js.map