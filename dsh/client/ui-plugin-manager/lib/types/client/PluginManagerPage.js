import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Global plugin management: grouped cards for official configuration and
 * optional bundles, the Installed group's cards for the profile's bundles,
 * their row switches, the install dialog with its guide and folded pnpm
 * output, the uninstall confirmation, and the toasts an action's outcome
 * becomes. A bundle's page lists the rows it contributes as the Host runs
 * them; a plugin's configuration renders on its own page through the slots
 * the page declares.
 */
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, FailureNotice, focusWithoutRing, IconArrowBigUpOutlineRegular, IconCheckCircleFillRegular, IconChevronDownOutlineRegular, IconChevronLeftOutlineMedium, IconChevronRightOutlineRegular, IconCloseOutlineMedium, IconDisableOutlineRegular, IconDownloadOutlineRegular, IconEnableFillMedium, IconEllipsisOutlineRegular, IconPackageAddOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, IconTrashOutlineRegular, IconWarningOutlineRegular, Input, Menu, MenuItemButton, Modal, pointerModality, useClipboardCopy, PluginArtworkDefault, PluginArtworkLoop, PluginArtworkSearch, PluginArtworkSubagent, PluginArtworkTerminal, SegmentedTabs, StateDot, Switch, Tag, TerminalBlock, Toast, Tooltip, useDismissOnOutsidePointer, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CONNECTOR_BUNDLES, EXTENSION_BUNDLES, MORE_BUNDLES } from '@deepseek-ai/dsh-official-bundles';
import { listedInPlugins } from '@deepseek-ai/dsh-plugin-manager/catalog';
import { localizedValues, TextSearchIndex } from '@deepseek-ai/dsh-util-text-search';
import { rowConfigKey } from './config-ledger.js';
import { INSTALL_GIT_EXAMPLE, INSTALL_PATH_EXAMPLE } from './locales.js';
import { bundleBusy, asksMirror, githubRecoveryRegistry, isInstallPending, offeredRegistries, rowKey, updateCandidate, } from './manager-store.js';
import { managementText, noticeText, packageText, registryText, restartText, rowText } from './presentation.js';
import { UpdateDialog, VersionSection } from './versions.js';
import { BuildApproval } from './BuildApproval.js';
import { BundleDetailSection, bundleDocumentHasOverview, bundleDocumentImage, } from './BundleDetailSection.js';
import { bundleDetailKey } from './detail-store.js';
import { OFFICIAL_PREVIEW_DOCUMENT, officialPreviewFile } from './official-previews.js';
import { ClientSyncNotice } from './ClientSyncNotice.js';
import { PackageErrorNotice } from './PackageErrorNotice.js';
import { MyPluginsWorkspace } from './MyPluginsWorkspace.js';
import { CARD_ARTWORK_SIZE, PackageArtwork, PluginDetailHero } from './PluginDetailShell.js';
import { PluginDetailSkeleton } from './PluginDetailSkeleton.js';
import { useDetailInformation } from './use-detail-information.js';
import my from './MyPluginsWorkspace.module.css';
import unified from './UnifiedPluginDetail.module.css';
import css from './PluginManagerPage.module.css';
function WorkspaceEmptyState({ title, hint, colorScheme }) {
    return (_jsxs("div", { className: my.empty, children: [_jsx("span", { className: my.emptyArtwork, "data-plugin-empty-artwork": true, "data-color-scheme": colorScheme, "aria-hidden": "true" }), _jsx("h2", { children: title }), _jsx("p", { children: hint })] }));
}
/** The primary action installs; the adjacent menu offers every add-plugin path. */
function AddPluginMenu({ t, disabled, openInstall, renderSlot }) {
    const [open, setOpen] = useState(false);
    const onDismiss = useCallback(() => { setOpen(false); }, []);
    const onOpenInstall = useCallback(() => { setOpen(false); openInstall(); }, [openInstall]);
    const onToggleMenu = useCallback(() => { setOpen(value => !value); }, []);
    const onAnchorKeyDown = useCallback((event) => {
        if (!open && event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
        }
    }, [open]);
    return (_jsxs("span", { className: css.addGroup, role: "group", "aria-label": t('addPlugin'), children: [_jsx(Tooltip, { label: t('addPlugin'), side: "bottom", delayMs: 500, focusDelayMs: 500, portal: true, disabled: disabled, children: _jsx(Button, { variant: "primary", size: "sm", className: css.addPrimary, icon: _jsx(IconPlusOutlineRegular, { size: 13 }), "aria-label": t('addPlugin'), disabled: disabled, onClick: onOpenInstall, children: _jsx("span", { className: css.toolbarLabel, children: t('addPlugin') }) }) }), _jsxs(Menu, { open: open, onClose: onDismiss, align: "end", portal: true, autoFocus: true, listClassName: css.addMenu, anchor: (_jsx(Button, { variant: "primary", size: "sm", className: css.addMore, disabled: disabled, "aria-label": t('chooseAddMethod'), "aria-haspopup": "menu", "aria-expanded": open, onClick: onToggleMenu, onKeyDown: onAnchorKeyDown, children: _jsx(IconChevronDownOutlineRegular, { size: 12, "aria-hidden": "true" }) })), children: [_jsx(MenuItemButton, { icon: _jsx(IconDownloadOutlineRegular, { size: 14 }), onSelect: onOpenInstall, children: _jsxs("span", { className: css.addMenuItem, children: [_jsx("span", { children: t('installExisting') }), _jsx("span", { className: css.addMenuDescription, children: t('installExistingDescription') })] }) }), renderSlot('plugins.add.actions', { onDismiss })] })] }));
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
/** Total count above the component list. */
function partsSummary(rows, t) {
    return t('partsCountTotal', { count: String(rows.length) });
}
/** Rows beyond this count get a filter box above the list. */
const ROW_FILTER_THRESHOLD = 10;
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
/** A row's switch: locked, saying why, when the Host refuses to address the row through the profile patch. */
function RowSwitch({ row, title, t, busy, onSetEnabled }) {
    const locked = row.readOnlyReason !== undefined || row.entryId === undefined;
    const onChange = useCallback((enabled) => { onSetEnabled(row, enabled); }, [onSetEnabled, row]);
    return (_jsx(Switch, { checked: row.enabled, label: t('partToggle', { name: title }), disabled: busy || locked, ...row.readOnlyReason === undefined ? {} : { title: managementText({ code: row.readOnlyReason }, t) }, onChange: onChange }));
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
function RuntimeError({ error }) {
    return error === undefined ? null : _jsx("p", { className: css.reason, role: "status", "data-plugin-runtime-error": true, children: error });
}
/**
 * A pack's rows as a list in the order the pack declares them: a state dot,
 * the row id, one line saying its state, a configure control for a row that
 * registered a page, and, when the pack is on, a switch. A pack like base
 * carries close to a hundred rows, so a long list gets a filter.
 */
function RowsSection({ rows, t, resolveText, toggle, configure }) {
    const [filter, setFilter] = useState('');
    const onFilterChange = useCallback((event) => { setFilter(event.target.value); }, []);
    // Rows display one language; matching covers every language a value carries.
    const rowIndex = useMemo(() => new TextSearchIndex(rows, row => ({
        fuzzy: [row.rowId, row.moduleName, ...localizedValues(row.meta?.title)],
        substring: localizedValues(row.meta?.description),
    })), [rows]);
    const shown = rowIndex.search(filter).map(row => ({ row, ...rowText(row, resolveText) }));
    return (_jsxs("section", { className: css.detailSection, "data-plugin-rows": true, children: [_jsxs("div", { className: css.sectionHead, children: [_jsx("h4", { className: css.sectionTitle, children: t('partsLabel') }), rows.length === 0 ? null : _jsx("span", { className: css.sectionCount, children: partsSummary(rows, t) })] }), rows.length === 0 ? _jsx("p", { className: css.status, children: t('partsEmpty') }) : null, rows.length > ROW_FILTER_THRESHOLD
                ? (_jsx(Input, { type: "search", className: css.partsFilter, placeholder: t('partsFilter'), "aria-label": t('partsFilter'), value: filter, onChange: onFilterChange }))
                : null, rows.length > 0 && shown.length === 0 ? _jsx("p", { className: css.status, children: t('partsFilterEmpty') }) : null, shown.length === 0
                ? null
                : (_jsx("ul", { className: css.rows, children: shown.map(({ row, title, description }) => (_jsxs("li", { className: css.row, "data-plugin-row": row.entryId ?? row.rowId, ...row.phase === 'failed' ? { 'data-state': 'failed' } : row.enabled ? {} : { 'data-state': 'off' }, children: [_jsxs("div", { className: css.rowLine, children: [_jsx("span", { className: css.rowIcon, "aria-hidden": "true", children: _jsx(PackageArtwork, { src: row.meta?.icon, row: true }, row.meta?.icon) }), _jsxs("div", { className: css.rowMain, children: [configure?.has(row) === true
                                                ? (_jsxs("button", { type: "button", className: css.rowOpen, "aria-label": t('configureRow', { name: title }), onClick: () => { configure.open(row); }, children: [_jsx("span", { className: css.rowId, children: title }), _jsx(IconChevronRightOutlineRegular, { className: css.rowOpenIcon, "aria-hidden": "true" })] }))
                                                : _jsx("span", { className: css.rowId, children: title }), description === undefined ? null : _jsx("span", { className: css.rowModule, children: description }), title === row.rowId ? null : _jsx("code", { className: css.rowModule, children: row.rowId }), title === row.moduleName ? null : _jsx("code", { className: css.rowModule, children: row.moduleName })] }), _jsxs("span", { className: css.rowState, children: [_jsx(StateDot, { state: rowDotState(row) }), rowStateText(row, t)] }), toggle === undefined
                                        ? null
                                        : _jsx(RowSwitch, { row: row, title: title, t: t, busy: toggle.busy(row), onSetEnabled: toggle.onSetEnabled })] }), _jsx(MetadataError, { error: row.meta?.error, t: t }), _jsx(RuntimeError, { error: row.diagnostic })] }, row.rowId))) }))] }));
}
/** Center a highlighted sidebar entry inside its scroll rail without disturbing the detail pane. */
function scrollHighlightedEntry(rail, entry) {
    if (rail.hasAttribute('data-mobile')) {
        if (typeof entry.scrollIntoView === 'function')
            entry.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
    }
    const entryRect = entry.getBoundingClientRect();
    const railRect = rail.getBoundingClientRect();
    const target = Math.max(0, rail.scrollTop + entryRect.top - railRect.top - (rail.clientHeight - entryRect.height) / 2);
    if (typeof rail.scrollTo === 'function')
        rail.scrollTo({ top: target, behavior: 'smooth' });
    else
        rail.scrollTop = target;
}
/** Version and package facts; unavailable files retain their recorded dependency spec. */
function PackageFacts({ pkg, t }) {
    return (_jsxs("dl", { className: css.facts, "data-plugin-source": true, children: [pkg.version === undefined ? null : (_jsxs("div", { children: [_jsx("dt", { children: t('sourceVersion') }), _jsx("dd", { children: pkg.version })] })), _jsxs("div", { children: [_jsx("dt", { children: t('sourceSpec') }), _jsx("dd", { children: pkg.source !== undefined ? _jsx("code", { children: pkg.source }) : pkg.availability === 'missing'
                            ? t(pkg.installed ? 'statusMissingFiles' : 'sourceNotInstalled') : t('sourceBuiltIn') })] }), _jsxs("div", { children: [_jsx("dt", { children: t('sourcePackageName') }), _jsx("dd", { children: _jsx("code", { "data-plugin-name": true, children: pkg.name }) })] }), pkg.installTarget === undefined || pkg.name === '@deepseek-ai/dsh-subagent-codex'
                || pkg.name === '@deepseek-ai/dsh-subagent-claude-code' ? null : (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("dt", { children: t('sourceTargetSpec') }), _jsx("dd", { children: _jsx("code", { children: pkg.installTarget.spec }) })] }), _jsxs("div", { children: [_jsx("dt", { children: t('sourceTargetVersion') }), _jsx("dd", { children: pkg.installTarget.version })] })] }))] }));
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
/**
 * The top bar a detail subpage shares: the crumb leading back, optional icon, and trailing actions.
 */
function DetailTop({ crumbLabel, crumbText, onBack, icon, actions, drag = true }) {
    return (_jsxs("div", { className: css.detailTop, "data-window-drag": drag ? '' : undefined, children: [_jsxs("button", { type: "button", className: css.crumb, "aria-label": crumbLabel, onClick: onBack, children: [_jsx(IconChevronDownOutlineRegular, { className: css.crumbIcon, "aria-hidden": "true" }), _jsx("span", { children: crumbText })] }), icon === undefined
                ? null
                : (_jsxs("div", { className: css.detailHead, children: [_jsx("span", { className: css.cardIcon, "aria-hidden": "true", children: icon }), actions] }))] }));
}
/** The registry version a finished version check offers for a package, when it offers one. */
function versionUpdate(check) {
    return check?.phase === 'done' ? updateCandidate(check.list)?.version : undefined;
}
/** Screen-reader announcement during a manual refresh; the Refresh button itself shows the check count. */
function refreshAnnouncement(progress, t) {
    if (progress?.phase === 'loading')
        return t('loading');
    if (progress?.phase === 'checking')
        return t('refreshChecking', { current: String(progress.current), total: String(progress.total) });
    return undefined;
}
function needsInstallation(pkg) {
    return !pkg.installed && pkg.availability === 'missing';
}
function updateAvailable(pkg) {
    const target = pkg.installTarget;
    // An update removes the installed package first, so a package that cannot be removed offers none.
    if (!pkg.installed || !pkg.removable || pkg.availability === 'installation' || target === undefined)
        return false;
    return pkg.version !== target.version
        || ((target.spec.startsWith('link:') || pkg.source?.startsWith('link:') === true) && pkg.source !== target.spec);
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
 * @param props Plugin state, localized labels, and the profile update action.
 * @returns The shared enable or disable button for plugin details.
 */
export function PluginEnableButton({ checked, disabled, label, onChange, primary, busy, title, t, }) {
    const toggle = useCallback(() => { onChange(!checked); }, [onChange, checked]);
    let icon = _jsx(IconEnableFillMedium, { size: 13 });
    if (busy)
        icon = _jsx(StateDot, { state: "ongoing" });
    else if (checked)
        icon = _jsx(IconDisableOutlineRegular, { size: 13 });
    return (_jsx(Button, { variant: !checked && primary ? 'primary' : 'outline', size: "md", className: unified.actionControl, role: "switch", "aria-checked": checked, "aria-label": label, title: title, "aria-busy": busy || undefined, disabled: busy || disabled, onClick: toggle, icon: icon, children: t(checked ? 'unifiedDisablePlugin' : 'unifiedEnablePlugin') }));
}
/**
 * A built-in official plugin's detail & configuration pane inside the workspace.
 */
function ItemDetail({ item, icon, renderSlot, form }) {
    const subject = { kind: 'item', id: item.id };
    return (_jsxs("div", { className: unified.detail, "data-plugin-item-detail": item.id, children: [_jsxs("div", { className: unified.hero, children: [_jsxs("div", { className: unified.identity, children: [_jsx("span", { className: unified.icon, "aria-hidden": "true", children: itemArtwork(item.id, icon) }), _jsxs("div", { className: unified.headingRow, children: [_jsx("h3", { children: item.label }), renderSlot('plugins.detail.badge', { subject })] }), _jsx("p", { className: unified.description, children: renderSlot('plugins.item', { view: 'summary' }, { only: item.id }) }), _jsxs("div", { className: unified.actions, children: [renderSlot('plugins.item.control', { view: 'detail' }, { entryKey: item.id }), renderSlot('plugins.detail.actions', { subject })] })] }), renderSlot('plugins.item.preview', {}, { entryKey: item.id })] }), _jsx("div", { className: unified.columns, "data-compact": "true", children: _jsxs("div", { className: unified.main, children: [_jsx("section", { className: unified.section, "data-plugin-config": true, children: renderSlot('plugins.item', { view: 'page', form }, { only: item.id }) }), renderSlot('plugins.detail.section', { subject })] }) })] }));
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
    return (_jsxs("div", { className: css.detail, "data-plugin-row-detail": key, children: [_jsx(DetailTop, { drag: false, crumbLabel: t('backToPackage', { name: title }), crumbText: title, onBack: onBack, icon: _jsx(PackageArtwork, { src: row.meta?.icon, row: true, size: CARD_ARTWORK_SIZE }, row.meta?.icon), actions: _jsx("div", { className: css.detailActions, children: renderSlot('plugins.detail.actions', { subject }) }) }), _jsxs("div", { className: css.detailMain, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("h3", { className: css.detailTitle, children: rowTitle }), renderSlot('plugins.detail.badge', { subject })] }), rowTitle === row.rowId ? null : _jsx("p", { className: css.detailName, children: _jsx("code", { children: row.rowId }) }), _jsx("p", { className: css.detailName, children: _jsx("code", { children: row.moduleName }) }), _jsx("p", { className: css.detailDesc, children: description ?? renderSlot('plugins.row.config', { view: 'summary' }, { entryKey: key }) })] }), _jsx(MetadataError, { error: row.meta?.error, t: t }), _jsx(RuntimeError, { error: row.diagnostic }), _jsxs("div", { className: css.detailSections, "data-plugin-config": true, children: [renderSlot('plugins.row.config', { view: 'page', form }, { entryKey: key }), sections.map(section => _jsx(Fragment, { children: renderFactory('settings.section.view', { id: section.id, close: onBack }) }, section.id)), renderSlot('plugins.detail.section', { subject })] })] }));
}
/** Secondary package actions, with destructive operations behind the shared menu. */
function PackageMoreMenu({ t, busy, onUninstall }) {
    const [open, setOpen] = useState(false);
    const close = useCallback(() => { setOpen(false); }, []);
    const toggle = useCallback(() => { setOpen(value => !value); }, []);
    const uninstall = useCallback(() => { setOpen(false); onUninstall(); }, [onUninstall]);
    const onKeyDown = useCallback((event) => {
        if (!open && event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
        }
    }, [open]);
    return (_jsx(Menu, { open: open, onClose: close, align: "end", portal: true, autoFocus: true, anchor: (_jsx(Button, { variant: "outline", size: "md", className: `${unified.actionControl} ${unified.moreAction}`, "aria-label": t('moreAction'), "aria-haspopup": "menu", "aria-expanded": open, disabled: busy, onClick: toggle, onKeyDown: onKeyDown, children: _jsx(IconEllipsisOutlineRegular, { size: 16, "aria-hidden": "true" }) })), children: _jsx(MenuItemButton, { danger: true, disabled: busy, icon: _jsx(IconTrashOutlineRegular, { size: 16 }), onSelect: uninstall, children: t('uninstall') }) }));
}
/**
 * One package's unified workspace detail pane: hero header with actions, segmented Settings/Overview tabs,
 * and responsive Version/Source rail (or Information tab at narrow widths). Configuration stays mounted across tab switches.
 */
function PackageDetail({ pkg, t, resolveText, busy, rowBusy, configured, configure, sections, renderSlot, renderFactory, versions, document, section, onSection, returnCrumb, onBack, onSetEnabled, onUninstall, onUpdate, onSetRowEnabled, onEnsureVersions, onCheckVersions, onUpdateVersion, }) {
    const { title, description, beta } = packageText(pkg, resolveText);
    const newer = versionUpdate(versions);
    const status = packageStatus(pkg);
    const subject = { kind: 'bundle', pkg: packageRef(pkg) };
    const tabsId = useId();
    const documentKey = bundleDetailKey(document.name, document.version, document.language);
    useEffect(() => {
        document.load(document.name, document.version, document.language, document.fromNpm);
    }, [documentKey, document.details]);
    const canUseOfficialPreview = pkg.official || CONNECTOR_BUNDLES.some(bundle => bundle === pkg.name);
    const officialPreview = canUseOfficialPreview ? officialPreviewFile(pkg.name, document.language) : undefined;
    const officialPreviewSrc = officialPreview === undefined
        ? undefined
        : document.image(pkg.name, OFFICIAL_PREVIEW_DOCUMENT, officialPreview, document.fromNpm);
    const docImage = canUseOfficialPreview ? bundleDocumentImage(document) : undefined;
    const preview = officialPreviewSrc === undefined
        ? undefined
        : { src: officialPreviewSrc, alt: docImage?.alt ?? '' };
    const hasOverview = bundleDocumentHasOverview(document, preview !== undefined);
    const hasFiles = pkg.availability !== 'missing';
    const hasMain = hasFiles || hasOverview;
    const visibleSection = hasOverview && (section === 'overview' || !hasFiles) ? 'overview' : 'settings';
    const information = useDetailInformation(visibleSection, onSection);
    const compactInfo = hasMain && information.compact;
    const needsInstall = needsInstallation(pkg);
    const hasUpdate = updateAvailable(pkg);
    let primaryAction = 'enable';
    if (needsInstall)
        primaryAction = 'install';
    else if (newer !== undefined)
        primaryAction = 'upgrade';
    else if (hasUpdate)
        primaryAction = 'update';
    const enableDisabled = busy || pkg.readOnlyReason !== undefined || (!pkg.enabled && pkg.error !== undefined
        && (pkg.error.code === 'unsupported-platform' || !(pkg.availability === 'missing' && pkg.installTarget !== undefined)));
    const canUninstall = pkg.removable && pkg.readOnlyReason === undefined;
    const directUninstall = pkg.error !== undefined && pkg.installed && canUninstall && !pkg.official
        && pkg.availability !== 'installation' && pkg.installTarget === undefined;
    const skippedRows = pkg.availability === 'missing' || (pkg.error !== undefined && pkg.rows.length === 0);
    const sectionTab = (value, label) => ({ value, label: _jsx("span", { className: css.tabLabel, "data-text": label, children: label }), id: `${tabsId}-${value}`, panelId: `${tabsId}-${value}-panel` });
    const tabItems = [
        ...(hasFiles ? [sectionTab('settings', t('unifiedSettings'))] : []),
        ...(hasOverview ? [sectionTab('overview', t('unifiedOverview'))] : []),
        ...(compactInfo ? [sectionTab('information', t('versionsTitle'))] : []),
    ];
    const [firstTab, ...restTabs] = tabItems;
    const showTabs = firstTab !== undefined;
    const onUpgrade = useCallback(() => { onUpdateVersion(newer); }, [onUpdateVersion, newer]);
    return (_jsxs("div", { className: unified.detail, "data-plugin-detail": pkg.name, children: [returnCrumb ? (_jsx("div", { className: my.detailBackBar, children: _jsxs("button", { type: "button", className: css.crumb, "aria-label": t('backToList'), onClick: onBack, children: [_jsx(IconChevronDownOutlineRegular, { className: css.crumbIcon, "aria-hidden": "true" }), _jsx("span", { children: t('crumbRoot') })] }) })) : null, _jsx(PluginDetailHero, { iconSrc: pkg.meta?.icon, title: title, badges: (_jsxs(_Fragment, { children: [pkg.version === undefined ? null : _jsx(Tag, { className: css.versionTag, tone: "neutral", children: t('versionTag', { version: pkg.version }) }), beta ? _jsx(Tag, { className: css.statusTag, tone: "info", children: t('statusBeta') }) : null, _jsx(StatusTag, { status: status, t: t }), pkg.availability === 'missing' ? _jsx(Tag, { className: css.statusTag, children: t(pkg.installed ? 'statusMissingFiles' : 'statusNotInstalled') }) : null, renderSlot('plugins.detail.badge', { subject })] })), description: description, actions: (_jsxs(_Fragment, { children: [pkg.error === undefined ? null : _jsx(PackageErrorNotice, { error: pkg.error, t: t, canUninstall: canUninstall }, pkg.name), hasUpdate && (_jsx(Button, { variant: primaryAction === 'update' ? 'primary' : 'outline', size: "md", className: unified.actionControl, icon: _jsx(IconArrowBigUpOutlineRegular, { size: 13 }), disabled: busy, "aria-label": t('updateLabel', { name: title }), onClick: onUpdate, children: t('update') })), newer === undefined ? null : (_jsx(Button, { variant: "primary", size: "md", className: unified.actionControl, icon: _jsx(IconArrowBigUpOutlineRegular, { size: 13 }), disabled: busy, "aria-label": t('versionsUpdateLabel', { version: newer }), onClick: onUpgrade, children: t('versionsUpdateLabel', { version: newer }) })), needsInstall ? (_jsx(Button, { variant: "primary", size: "md", className: unified.actionControl, icon: _jsx(IconPackageAddOutlineRegular, { size: 16 }), "aria-label": t('installActionLabel', { name: title }), disabled: enableDisabled || pkg.installTarget === undefined, onClick: onUpdate, children: t('unifiedInstallPlugin') })) : null, (!needsInstall || pkg.enabled) && (!directUninstall || pkg.enabled) && (_jsxs(_Fragment, { children: [_jsxs("span", { className: css.progressAnnouncement, role: "status", children: [busy ? _jsx(StateDot, { state: "ongoing" }) : null, busy ? t('applyingChange', { name: title }) : ''] }), _jsx(PluginEnableButton, { t: t, checked: pkg.enabled, primary: primaryAction === 'enable', label: t('enableToggle', { name: title }), busy: busy, disabled: enableDisabled, onChange: onSetEnabled, title: pkg.readOnlyReason === undefined ? undefined : managementText({ code: pkg.readOnlyReason }, t) }, pkg.name)] })), directUninstall && (_jsx(Button, { variant: "outline", size: "md", className: `${css.danger} ${unified.actionControl}`, icon: busy ? _jsx(StateDot, { state: "ongoing" }) : _jsx(IconTrashOutlineRegular, { size: 13 }), "aria-label": t('uninstallLabel', { name: title }), "aria-busy": busy || undefined, disabled: busy, onClick: onUninstall, children: t('uninstall') })), !directUninstall && canUninstall && (_jsx("span", { className: unified.secondaryActions, children: _jsx(PackageMoreMenu, { t: t, busy: busy, onUninstall: onUninstall }, pkg.name) })), _jsx("div", { className: unified.slotActions, children: renderSlot('plugins.detail.actions', { subject }) })] })), preview: preview, previewKey: pkg.name, t: t }), _jsx(MetadataError, { error: pkg.meta?.error, t: t }), pkg.readOnlyReason === undefined || pkg.readOnlyReason === 'management-required' ? null : _jsx("p", { className: css.reason, role: "status", children: managementText({ code: pkg.readOnlyReason }, t) }), _jsx("div", { ref: information.navigationRef, className: unified.sectionNavigation, "data-tabs": showTabs ? 'visible' : 'hidden', children: showTabs ? (_jsx(SegmentedTabs, { className: unified.tabs, label: title, value: information.value, onChange: information.select, items: [firstTab, ...restTabs] })) : null }), _jsxs("div", { className: unified.columns, "data-compact": information.compact, children: [_jsxs("div", { className: unified.main, hidden: !hasMain || (compactInfo && information.value === 'information'), children: [hasFiles && (_jsxs("div", { className: unified.panel, hidden: visibleSection !== 'settings', role: "tabpanel", id: `${tabsId}-settings-panel`, "aria-labelledby": `${tabsId}-settings`, children: [configured && (_jsx("section", { className: unified.section, "data-plugin-config": true, children: renderSlot('plugins.bundle.config', { view: 'page' }, { entryKey: pkg.name }) })), sections.map(entry => (_jsx("section", { className: unified.section, "data-plugin-config": true, children: renderFactory('settings.section.view', { id: entry.id, close: onBack }) }, entry.id))), !skippedRows && renderSlot('plugins.bundle.settings', { subject }), !skippedRows && (_jsx("div", { className: unified.components, children: _jsx(RowsSection, { rows: pkg.rows, t: t, resolveText: resolveText, toggle: pkg.enabled ? { busy: row => busy || rowBusy(row), onSetEnabled: onSetRowEnabled } : undefined, configure: configure }) })), !configured && sections.length === 0 && skippedRows && (_jsx("p", { className: unified.noSettings, children: t('unifiedNoSettings') }))] })), hasOverview ? (_jsx("div", { className: unified.panel, hidden: visibleSection !== 'overview', role: "tabpanel", id: `${tabsId}-overview-panel`, "aria-labelledby": `${tabsId}-overview`, children: _jsx("div", { className: unified.document, children: _jsx(BundleDetailSection, { ...document }) }) })) : null] }), _jsx("aside", { className: unified.rail, "data-package-info": true, hidden: compactInfo && information.value !== 'information', role: compactInfo ? 'tabpanel' : 'complementary', id: `${tabsId}-information-panel`, "aria-labelledby": compactInfo ? `${tabsId}-information` : undefined, children: _jsxs("section", { className: `${css.detailSection} ${css.versionInformation}`, "data-plugin-versions": true, children: [_jsx(VersionSection, { pkg: pkg, check: versions, t: t, busy: busy, onEnsure: onEnsureVersions, onCheck: onCheckVersions, onUpdate: onUpdateVersion }), _jsx(PackageFacts, { pkg: pkg, t: t })] }) })] }), renderSlot('plugins.detail.section', { subject })] }));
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
function GuideExampleFillButton({ example, label, ariaLabel, disabled, onEditSpec }) {
    const onClick = useCallback(() => { onEditSpec(example); }, [onEditSpec, example]);
    return (_jsx(Button, { variant: "outline", size: "sm", "aria-label": ariaLabel, disabled: disabled, onClick: onClick, children: label }));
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
    const anotherWay = asksMirror(install);
    const onGithubRecovery = useCallback(() => {
        // The mirror is already asked, so the form opens with the package-name guide.
        if (anotherWay)
            setGuideOpen(true);
        onUseGithubMirror();
    }, [anotherWay, onUseGithubMirror]);
    if (githubRecoveryRegistry(install) !== undefined) {
        return (_jsx(Modal, { open: install.open, onClose: onClose, title: t(install.failure?.kind === 'timeout' ? 'installGithubTimeoutTitle' : 'installGithubFailedTitle'), closeLabel: t('close'), description: t('installGithubFailedDescription'), footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onClose, children: t('cancel') }), _jsx(Button, { variant: "primary", autoFocus: true, onClick: onGithubRecovery, children: t(anotherWay ? 'installTryAnotherWay' : 'installUseGithubMirror') })] })) }));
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
                        ? (_jsx("div", { id: guideId, className: css.guide, "data-install-guide": true, children: _jsx("ol", { className: css.guideList, children: GUIDE_EXAMPLES.map(({ key, titleKey, exampleKey, hintKey }) => (_jsxs("li", { className: css.guideItem, children: [_jsxs("div", { className: css.guideMain, children: [_jsx("span", { className: css.guideTitle, children: t(titleKey) }), _jsx("span", { className: css.guideHint, children: t(hintKey) }), _jsxs("span", { className: css.guideExample, children: [_jsx("span", { className: css.guideExampleLabel, children: t('installGuideExampleLabel') }), _jsx("code", { children: t(exampleKey) })] })] }), _jsx(GuideExampleFillButton, { example: t(exampleKey), label: t('installGuideFill'), ariaLabel: t('installGuideFillAria', { example: t(exampleKey) }), disabled: checking, onEditSpec: onEditSpec })] }, key))) }) }))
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
                            : null] }), phase === 'done' && (install.installed !== null && install.subject?.selection !== true
                    ? _jsx(Button, { variant: "primary", className: css.wide, disabled: install.enabling, "aria-busy": install.enabling, onClick: onEnableNow, children: t('installEnableNow') })
                    : _jsx(Button, { variant: "primary", className: css.wide, onClick: onClose, children: t('installClose') }))] }) }));
}
/** The confirmation an uninstall waits on. */
function ConfirmDialog({ name, t, onConfirm, onCancel }) {
    return (_jsx(Modal, { open: true, onClose: onCancel, title: t('confirmUninstallTitle', { name }), closeLabel: t('close'), description: t('confirmUninstallDescription'), footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onCancel, children: t('cancel') }), _jsx(Button, { variant: "primary", className: css.dangerButton, onClick: onConfirm, children: t('confirmUninstall') })] })) }));
}
function ActionFailureDialog({ title, target, detail, t, onClose }) {
    const { copied, onCopy } = useClipboardCopy(detail);
    return (_jsxs(Modal, { open: true, title: title, closeLabel: t('close'), onClose: onClose, footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onCopy, children: t(copied ? 'terminalCopied' : 'terminalCopy') }), _jsx(Button, { variant: "primary", onClick: onClose, children: t('close') })] })), children: [target && _jsx("div", { className: css.failureTarget, children: target }), _jsx("div", { className: css.actionDiagnostic, children: detail })] }));
}
/** Render the plugin manager: two-column My Plugins workspace, contributed tabs, install/update dialogs, and confirmations. */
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
    const rememberedView = props.useStore(storeState => storeState.view), { setView, setTab } = props.actions;
    const mineCompact = props.useMediaQuery('(max-width: 767px)');
    const [mineMobileDetail, setMineMobileDetail] = useState(() => rememberedView.kind !== 'list' && rememberedView.kind !== 'empty');
    const mineWorkspace = useRef(null);
    const mineBack = useRef(null);
    const mineListScroll = useRef(0);
    const mineFocus = useRef(null);
    const pageBody = useRef(null);
    const state = props.usePluginManager(snapshot => snapshot);
    const ledger = props.useConfigLedger(snapshot => snapshot);
    const detailTabs = props.useStore(storeState => storeState.detailTabs);
    const expandedGroupIds = props.useStore(storeState => storeState.expandedGroups);
    const expandedGroups = useMemo(() => new Set(expandedGroupIds), [expandedGroupIds]);
    const navScrollTop = props.useStore(storeState => storeState.navScrollTop);
    const detailScrollTop = props.useStore(storeState => storeState.detailScrollTop);
    const sidebarWidth = props.useStore(storeState => storeState.sidebarWidth);
    const detailScrollRef = useRef(detailScrollTop);
    const detailScrollRestored = useRef(false);
    const tabs = props.usePluginTabs(snapshot => snapshot);
    const sections = props.useSections(snapshot => snapshot);
    const bundleDetails = props.useBundleDetails(snapshot => snapshot);
    const language = props.useLocale(snapshot => snapshot.active);
    const colorScheme = props.useTheme(snapshot => snapshot.active.colorScheme);
    const selectedTab = props.useStore(storeState => storeState.tab);
    // A contributed tab that left the ledger falls back to Installed, and stays there when it returns.
    const tab = tabs.some(item => item.id === selectedTab) ? selectedTab : INSTALLED_TAB;
    useEffect(() => { if (tab !== selectedTab)
        setTab(tab); }, [tab, selectedTab, setTab]);
    const tabsId = useId();
    const [activation, setActivation] = useState(null);
    useEffect(() => { ensure(); }, [ensure]);
    const previousMineView = useRef(rememberedView);
    useLayoutEffect(() => {
        const changed = previousMineView.current !== rememberedView;
        previousMineView.current = rememberedView;
        if (!changed)
            return;
        if (!mineCompact) {
            detailScrollRef.current = 0;
            pageBody.current.scrollTop = 0;
        }
        if (rememberedView.kind === 'list' || rememberedView.kind === 'empty') {
            setMineMobileDetail(false);
            return;
        }
        if (mineCompact)
            mineFocus.current = 'detail';
        setMineMobileDetail(true);
    }, [rememberedView, mineCompact]);
    useLayoutEffect(() => {
        const workspace = mineWorkspace.current;
        const intent = mineFocus.current;
        mineFocus.current = null;
        if (workspace === null || pageBody.current === null)
            return;
        const active = document.activeElement;
        const hiddenFocus = active instanceof HTMLElement && active.closest('[hidden]') !== null && workspace.contains(active);
        if (intent === null && !hiddenFocus)
            return;
        if (mineCompact && intent !== null) {
            pageBody.current.scrollTop = intent === 'list' ? mineListScroll.current : 0;
        }
        const target = mineCompact && mineMobileDetail
            ? mineBack.current
            : workspace.querySelector('nav [aria-current="page"]') ?? workspace.querySelector('nav button');
        if (target !== null)
            focusWithoutRing(target, { preventScroll: true });
    }, [mineCompact, mineMobileDetail]);
    // Installation highlights visible sidebar entries without changing the user's current tab or detail scroll.
    const { highlight, clearHighlight } = { highlight: state.highlight, clearHighlight: props.clearHighlight };
    useEffect(() => {
        if (highlight === null)
            return;
        const navigation = mineWorkspace.current?.querySelector('nav') ?? null;
        if (navigation !== null && !navigation.hidden) {
            const rail = navigation.hasAttribute('data-mobile')
                ? navigation
                : navigation.querySelector('[data-plugin-scroll-list]');
            const entry = rail?.querySelector(`[data-plugin-package="${highlight}"]`) ?? null;
            if (rail !== null && entry !== null)
                scrollHighlightedEntry(rail, entry);
        }
        const timer = setTimeout(clearHighlight, HIGHLIGHT_MS);
        return () => { clearTimeout(timer); };
    }, [highlight, clearHighlight]);
    const closeFailure = useCallback(() => { setFailureDialog(null); }, []);
    const [failureDialog, setFailureDialog] = useState(null);
    const failure = state.notice?.kind === 'failed' ? state.notice : undefined;
    const error = failure?.error;
    const detail = error?.code === 'operation-error' ? error.diagnostic?.trim() || undefined : undefined;
    const noticeLine = state.notice === null || state.notice.kind === 'refresh-failed' ? null : noticeText(state.notice, t);
    const desktop = 'dshDesktop' in globalThis;
    const listed = useMemo(() => state.packages.filter(pkg => listedInPlugins({ ...pkg, enabled: pkg.enabled || rowsRunning(pkg) }, desktop)), [state.packages, desktop]);
    const listedByName = useMemo(() => new Map(listed.map(pkg => [pkg.name, pkg])), [listed]);
    const ownedBySections = useMemo(() => new Set(sections.flatMap(section => section.snapshot.ownedPackages ?? [])), [sections]);
    const mine = useMemo(() => listed.filter(pkg => !pkg.official), [listed]);
    const installedMine = useMemo(() => mine.filter(pkg => !ownedBySections.has(pkg.name)), [mine, ownedBySections]);
    const official = useMemo(() => listed.filter(pkg => pkg.official), [listed]);
    // Official extensions stay ordered consistently between folded and expanded sidebar states.
    const ordered = useMemo(() => orderOptionalBundles(official), [official]);
    const rowModules = useMemo(() => new Set(listed.flatMap(pkg => pkg.rows.map(row => row.moduleName))), [listed]);
    const sectionsOf = (pkg, row) => ledger.rows.has(rowConfigKey(pkg.name, row.rowId)) ? [] : ledger.sections.filter(section => section.module === row.moduleName);
    const bundleSections = (pkg) => ledger.bundles.has(pkg.name) || rowModules.has(pkg.name)
        ? []
        : ledger.sections.filter(section => section.module === pkg.name);
    const loaded = state.status === 'ready' || state.status === 'error';
    const refreshing = state.refreshStatus !== 'idle';
    const retrying = state.refreshStatus === 'retrying';
    const onInstalled = tab === INSTALLED_TAB;
    useLayoutEffect(() => {
        if (!onInstalled || mineCompact) {
            detailScrollRestored.current = false;
            return;
        }
        if (!loaded || detailScrollRestored.current)
            return;
        detailScrollRestored.current = true;
        detailScrollRef.current = detailScrollTop;
        const body = pageBody.current;
        body.scrollTop = detailScrollTop;
    }, [onInstalled, mineCompact, loaded, detailScrollTop]);
    useLayoutEffect(() => {
        if (!onInstalled || mineCompact)
            return;
        return () => { props.actions.setDetailScrollTop(detailScrollRef.current); };
    }, [onInstalled, mineCompact, props.actions]);
    const view = rememberedView;
    const showPendingLanding = (state.status === 'idle' || state.status === 'loading')
        && (view.kind === 'list' || view.kind === 'empty');
    const activeSection = view.kind === 'section' ? sections.find(section => section.id === view.sectionId) : undefined;
    const activeSectionEntry = view.kind === 'section'
        ? activeSection?.snapshot.entries.find(entry => entry.id === view.entryId)
        : undefined;
    const activeSectionPkg = activeSectionEntry?.packageName === undefined
        ? undefined
        : listedByName.get(activeSectionEntry.packageName);
    const openPkg = view.kind === 'package' || view.kind === 'row'
        ? listedByName.get(view.name)
        : activeSectionPkg;
    const openItem = view.kind === 'item' ? ledger.items.find(item => item.id === view.id) : undefined;
    const openRow = view.kind === 'row' && openPkg !== undefined ? openPkg.rows.find(row => row.rowId === view.rowId) : undefined;
    const openSection = view.kind === 'section' && activeSection !== undefined && activeSectionPkg === undefined
        ? { sectionId: activeSection.id, entryId: view.entryId }
        : undefined;
    // Trigger initial version checks for unselected installed registry plugins so pending-update dots appear promptly.
    useEffect(() => {
        if (!loaded || state.status !== 'ready' || state.install.open)
            return;
        for (const pkg of mine) {
            if (pkg.name !== openPkg?.name && pkg.installed && pkg.update === 'registry' && state.versions[pkg.name] === undefined) {
                props.ensureVersions(pkg.name);
            }
        }
    }, [loaded, state.status, state.install.open, state.versions, mine, openPkg?.name, props.ensureVersions]);
    const contributedTab = onInstalled ? undefined : tabs.find(item => item.id === tab);
    const tabPage = view.kind === 'tabPage' && view.tab === tab ? view.page : undefined;
    const returnTab = (view.kind === 'package' || view.kind === 'row') && 'returnTab' in view ? view.returnTab : undefined;
    const validReturnTab = returnTab !== undefined && tabs.some(item => item.id === returnTab) ? returnTab : undefined;
    const installedPanel = tabs.length === 0
        ? {}
        : { role: 'tabpanel', id: `${tabsId}-${INSTALLED_TAB}-panel`, 'aria-labelledby': `${tabsId}-${INSTALLED_TAB}` };
    const tabPanel = tabPage === undefined
        ? { role: 'tabpanel', id: `${tabsId}-${tab}-panel`, 'aria-labelledby': `${tabsId}-${tab}` }
        : {};
    const activationJump = useRef(null);
    const activated = listed.find(pkg => pkg.name === activation && pkg.enabled && !state.busy.includes(pkg.name));
    useEffect(() => {
        if (activation === null) {
            activationJump.current = null;
            return;
        }
        if (!activated || state.install.open || !onInstalled || activationJump.current === activated.name)
            return;
        activationJump.current = activated.name;
        props.actions.setDetailTab(activated.name, 'settings');
        setView({ kind: 'package', name: activated.name });
        pageBody.current.scrollTop = 0;
    }, [activation, activated, state.install.open, onInstalled, props.actions, setView]);
    const setBundleEnabled = useCallback((name, enabled) => {
        setActivation(enabled ? name : null);
        props.setEnabled(name, enabled);
    }, [props.setEnabled]);
    const setRowEnabled = useCallback((row, enabled) => {
        /* v8 ignore next -- a row without a live entry has its switch disabled */
        if (row.entryId !== undefined)
            props.setRowEnabled(row.entryId, enabled);
    }, [props.setRowEnabled]);
    const configure = (pkg) => ({
        has: row => ledger.rows.has(rowConfigKey(pkg.name, row.rowId)) || sectionsOf(pkg, row).length > 0,
        open: (row) => {
            // Cancel any pending activation jump so opening a row configuration is not overwritten when enable settles.
            activationJump.current = pkg.name;
            setTab(INSTALLED_TAB);
            setView({ kind: 'row', name: pkg.name, rowId: row.rowId, ...returnTab === undefined ? {} : { returnTab } });
        },
    });
    const announcement = refreshAnnouncement(state.refreshProgress, t);
    const updatePkg = state.update === null ? undefined : state.packages.find(pkg => pkg.name === state.update?.packageName);
    const packageBusy = (pkg) => bundleBusy(state, pkg.name);
    const selectSectionEntry = useCallback((sectionId, entryId) => {
        if (mineCompact) {
            mineListScroll.current = pageBody.current.scrollTop;
            mineFocus.current = 'detail';
        }
        setMineMobileDetail(true);
        setActivation(null);
        setTab(INSTALLED_TAB);
        setView({ kind: 'section', sectionId, entryId });
    }, [mineCompact, setTab, setView]);
    const rowIcons = useMemo(() => new Map(state.packages.flatMap(pkg => pkg.rows.flatMap(row => row.meta?.icon ? [[row.rowId, row.meta.icon]] : []))), [state.packages]);
    const packageEntry = (pkg, prefix, overrides) => {
        const { title } = packageText(pkg, resolveText);
        return {
            id: `${prefix}:${pkg.name}`,
            label: overrides?.label ?? title,
            packageName: pkg.name,
            searchTitles: localizedValues(pkg.meta?.title),
            enabled: pkg.enabled,
            needsInstall: needsInstallation(pkg),
            status: packageStatus(pkg),
            iconSrc: pkg.meta?.icon ?? overrides?.iconSrc,
            highlighted: state.highlight === pkg.name,
            hasUpdate: updateAvailable(pkg) || versionUpdate(state.versions[pkg.name]) !== undefined,
        };
    };
    const mineGroups = [
        {
            id: 'installed',
            label: t('bundlesTitle'),
            initiallyVisibleCount: 10,
            entries: installedMine.map(pkg => packageEntry(pkg, 'package')),
        },
        {
            id: 'builtin',
            label: t('basicTitle'),
            entries: ledger.items.map(item => ({
                id: `item:${item.id}`,
                label: item.label,
                itemId: item.id,
                iconSrc: rowIcons.get(item.id),
                iconKind: item.id,
            })),
        },
        ...sections.map((section) => {
            const { action, initiallyVisibleCount } = section.snapshot;
            let headerAction;
            if (action !== undefined) {
                headerAction = action.items === undefined
                    ? {
                        label: action.label,
                        active: openSection?.sectionId === section.id && openSection.entryId === action.entryId,
                        onClick: () => { selectSectionEntry(section.id, action.entryId); },
                    }
                    : {
                        label: action.label,
                        items: action.items,
                    };
            }
            return {
                id: section.id,
                label: section.snapshot.label,
                keepWhenEmpty: action !== undefined,
                ...(initiallyVisibleCount === undefined ? {} : { initiallyVisibleCount, pinEnabled: true }),
                ...(headerAction === undefined ? {} : { headerAction }),
                entries: section.snapshot.entries.map((entry) => {
                    const pkg = entry.packageName === undefined ? undefined : listedByName.get(entry.packageName);
                    if (pkg !== undefined)
                        return packageEntry(pkg, 'package', { label: entry.label, iconSrc: entry.iconSrc });
                    return {
                        id: `section:${section.id}:${entry.id}`,
                        label: entry.label,
                        ...(entry.packageName === undefined ? {} : { packageName: entry.packageName }),
                        ...(entry.enabled === undefined ? {} : { enabled: entry.enabled }),
                        iconSrc: entry.iconSrc,
                        customToggle: entry.toggle,
                    };
                }),
            };
        }),
        {
            id: 'experimental',
            label: t('extensionsTitle'),
            initiallyVisibleIds: ordered.filter(pinnedToMainList).map(pkg => `experimental:${pkg.name}`),
            entries: ordered.map(pkg => packageEntry(pkg, 'experimental')),
        },
    ];
    let mineSelected;
    if (openPkg !== undefined)
        mineSelected = `${openPkg.official ? 'experimental' : 'package'}:${openPkg.name}`;
    else if (openItem !== undefined)
        mineSelected = `item:${openItem.id}`;
    else if (openSection !== undefined)
        mineSelected = `section:${openSection.sectionId}:${openSection.entryId}`;
    const selectMine = useCallback((id, section = 'settings') => {
        if (id.startsWith('section:')) {
            const rest = id.slice(8);
            const separator = rest.indexOf(':');
            selectSectionEntry(rest.slice(0, separator), rest.slice(separator + 1));
            return;
        }
        if (mineCompact) {
            mineListScroll.current = pageBody.current.scrollTop;
            mineFocus.current = 'detail';
        }
        setMineMobileDetail(true);
        setActivation(null);
        if (id.startsWith('item:')) {
            setTab(INSTALLED_TAB);
            setView({ kind: 'item', id: id.slice(5) });
            return;
        }
        const separator = id.indexOf(':');
        const name = id.slice(separator + 1);
        props.actions.setDetailTab(name, section);
        setTab(INSTALLED_TAB);
        setView({ kind: 'package', name });
    }, [selectSectionEntry, mineCompact, props.actions, setTab, setView]);
    const hasAnyEntries = installedMine.length > 0
        || ledger.items.length > 0
        || ordered.length > 0
        || sections.some(section => section.snapshot.entries.length > 0 || section.snapshot.action !== undefined);
    const sync = props.useClientSync(snapshot => snapshot);
    const showEmptyNotice = loaded && !hasAnyEntries && state.status !== 'error' && sync.failures.length === 0;
    const leaveDetail = useCallback(() => {
        if (returnTab !== undefined) {
            setTab(validReturnTab ?? INSTALLED_TAB);
            setView({ kind: 'list' });
            return;
        }
        if (mineCompact) {
            mineFocus.current = 'list';
            setMineMobileDetail(false);
        }
    }, [returnTab, validReturnTab, mineCompact, setTab, setView]);
    const onTabChange = useCallback((next) => {
        if (next === INSTALLED_TAB)
            setMineMobileDetail(false);
        setTab(next);
    }, [setTab]);
    const onCloseTabPage = useCallback(() => { setView({ kind: 'list' }); }, [setView]);
    const openPkgName = openPkg?.name ?? '';
    const onBackFromRow = useCallback(() => {
        setView({ kind: 'package', name: openPkgName, ...returnTab === undefined ? {} : { returnTab } });
    }, [openPkgName, returnTab, setView]);
    const isRowBusy = useCallback((row) => row.entryId !== undefined && state.busy.includes(rowKey(row.entryId)), [state.busy]);
    const onOpenPkgSection = useCallback((nextSection) => { props.actions.setDetailTab(openPkgName, nextSection); }, [props.actions, openPkgName]);
    const onOpenPkgSetEnabled = useCallback((enabled) => { setBundleEnabled(openPkgName, enabled); }, [setBundleEnabled, openPkgName]);
    const onOpenPkgUninstall = useCallback(() => { props.uninstall(openPkgName); }, [props.uninstall, openPkgName]);
    const onOpenPkgUpdate = useCallback(() => { props.update(openPkgName); }, [props.update, openPkgName]);
    const onOpenPkgCheckVersions = useCallback(() => { props.checkVersions(openPkgName); }, [props.checkVersions, openPkgName]);
    const onOpenPkgUpdateVersion = useCallback((version) => { props.openUpdate(openPkgName, version); }, [props.openUpdate, openPkgName]);
    const onEnableInstalled = useCallback(() => {
        setActivation(state.install.installed);
        props.enableInstalled();
    }, [state.install.installed, props.enableInstalled]);
    let workspaceDetail = null;
    if (showPendingLanding) {
        workspaceDetail = _jsx(WorkspaceEmptyState, { title: t('mineSelectTitle'), hint: t('mineSelectHint'), colorScheme: colorScheme });
    }
    else if (!loaded) {
        if (state.status === 'loading') {
            workspaceDetail = _jsx(PluginDetailSkeleton, { label: t('loading') });
        }
        else if (state.status === 'unavailable') {
            workspaceDetail = (_jsxs("p", { className: `${css.status} ${css.statusWithDot}`, role: "status", children: [_jsx(StateDot, { state: "idle" }), t('unavailable')] }));
        }
    }
    else if (openPkg !== undefined && openRow !== undefined) {
        workspaceDetail = (_jsx(RowDetail, { pkg: openPkg, row: openRow, form: formFor(openRow.rowId), sections: sectionsOf(openPkg, openRow), renderFactory: props.renderFactorySlot, t: t, resolveText: resolveText, renderSlot: renderSlot, onBack: onBackFromRow }));
    }
    else if (openPkg !== undefined) {
        workspaceDetail = (_jsx(PackageDetail, { pkg: openPkg, t: t, resolveText: resolveText, busy: packageBusy(openPkg), rowBusy: isRowBusy, configured: ledger.bundles.has(openPkg.name), configure: configure(openPkg), sections: bundleSections(openPkg), renderFactory: props.renderFactorySlot, renderSlot: renderSlot, section: detailTabs[openPkg.name] ?? 'settings', onSection: onOpenPkgSection, returnCrumb: returnTab !== undefined, document: {
                name: openPkg.name,
                version: openPkg.version,
                fromNpm: openPkg.availability === 'missing',
                language,
                details: bundleDetails,
                t,
                load: props.loadDetail,
                retry: props.retryDetail,
                image: props.detailImage,
            }, onBack: leaveDetail, onSetEnabled: onOpenPkgSetEnabled, onUninstall: onOpenPkgUninstall, onUpdate: onOpenPkgUpdate, onSetRowEnabled: setRowEnabled, versions: state.versions[openPkg.name], onEnsureVersions: props.ensureVersions, onCheckVersions: onOpenPkgCheckVersions, onUpdateVersion: onOpenPkgUpdateVersion }, openPkg.name));
    }
    else if (openItem !== undefined) {
        workspaceDetail = _jsx(ItemDetail, { icon: rowIcons.get(openItem.id), form: formFor(openItem.id), item: openItem, renderSlot: renderSlot });
    }
    else if (openSection !== undefined) {
        workspaceDetail = (_jsx("div", { "data-plugin-section-detail": openSection.sectionId, children: renderSlot('plugins.section.detail', {
                entryId: openSection.entryId,
                install: props.installFrom,
                openPackage: (name) => {
                    props.actions.setDetailTab(name, 'settings');
                    setTab(INSTALLED_TAB);
                    setView({ kind: 'package', name });
                },
                selectEntry: (entryId) => { selectSectionEntry(openSection.sectionId, entryId); },
                clearSelection: () => { setView({ kind: 'empty' }); },
            }, { entryKey: openSection.sectionId }) }));
    }
    else if (showEmptyNotice) {
        workspaceDetail = _jsx("p", { className: css.empty, children: t('empty') });
    }
    else {
        workspaceDetail = (_jsx(WorkspaceEmptyState, { title: t(hasAnyEntries ? 'mineSelectTitle' : 'mineEmptyTitle'), hint: t(hasAnyEntries ? 'mineSelectHint' : 'mineEmptyHint'), colorScheme: colorScheme }));
    }
    return (_jsxs("section", { className: css.page, "data-plugin-panel": true, "aria-busy": state.status === 'loading' || refreshing, children: [_jsxs("div", { className: css.pageBody, ref: pageBody, "data-plugin-body": true, onScroll: (event) => {
                    if (onInstalled && !mineCompact)
                        detailScrollRef.current = event.currentTarget.scrollTop;
                }, children: [tabPage === undefined && (_jsx("div", { className: `${css.pageBar} ${css.pageBarWorkspace}${tabs.length > 0 ? ` ${css.pageBarWithTabs}` : ''}`, "data-plugin-bar": true, children: _jsxs("header", { className: css.pageHead, "data-window-drag": true, children: [_jsx("div", { className: css.pageHeading, children: _jsx("h1", { className: css.pageTitle, "data-plugin-header-part": "title", children: t('title') }) }), _jsxs("div", { className: css.toolbar, "data-plugin-toolbar": true, "data-plugin-header-part": "toolbar", hidden: !onInstalled, children: [announcement === undefined ? null : _jsx("span", { role: "status", className: css.progressAnnouncement, children: announcement }), _jsx(Tooltip, { label: t('refresh'), delayMs: 500, focusDelayMs: 500, side: "bottom", portal: true, disabled: !loaded || refreshing, children: _jsx(Button, { variant: "outline", size: "sm", className: css.addButton, "aria-label": t('refresh'), "aria-busy": refreshing, disabled: !loaded || refreshing, onClick: props.refresh, icon: refreshing ? _jsx(StateDot, { state: "ongoing", size: 13 }) : _jsx(IconRefreshOutlineRegular, { size: 13 }), children: state.refreshProgress?.phase === 'checking'
                                                    ? _jsx("span", { className: `${css.toolbarLabel} ${css.refreshCount}`, children: t('refreshCount', { current: String(state.refreshProgress.current), total: String(state.refreshProgress.total) }) })
                                                    : _jsx("span", { className: css.toolbarLabel, children: t('refresh') }) }) }), state.install.requestId === undefined
                                            ? _jsx(AddPluginMenu, { t: t, disabled: !loaded, openInstall: props.openInstall, renderSlot: renderSlot })
                                            : (_jsx(Tooltip, { label: t('installViewTask'), side: "bottom", delayMs: 500, focusDelayMs: 500, portal: true, disabled: !loaded, children: _jsx(Button, { variant: "primary", size: "sm", className: css.addButton, icon: _jsx(IconPlusOutlineRegular, { size: 13 }), "aria-label": t('installViewTask'), disabled: !loaded, onClick: props.openInstall, children: _jsx("span", { className: css.toolbarLabel, children: t('installViewTask') }) }) }))] }), tabs.length > 0 && (_jsx("div", { className: css.pageTabs, "data-plugin-header-part": "tabs", children: _jsx(SegmentedTabs, { className: css.pageTabList, label: t('tabsLabel'), value: tab, onChange: onTabChange, items: [
                                            { value: INSTALLED_TAB, label: _jsx("span", { className: css.tabLabel, "data-text": t('installedTab'), children: t('installedTab') }), id: `${tabsId}-${INSTALLED_TAB}`, panelId: `${tabsId}-${INSTALLED_TAB}-panel` },
                                            ...tabs.map(item => ({ value: item.id, label: _jsx("span", { className: css.tabLabel, "data-text": item.label, children: item.label }), id: `${tabsId}-${item.id}`, panelId: `${tabsId}-${item.id}-panel` })),
                                        ] }) }))] }) })), contributedTab !== undefined && (_jsxs("div", { className: tabPage === undefined ? css.tabPanel : css.tabPage, ...tabPanel, children: [tabPage !== undefined && (_jsx(DetailTop, { crumbLabel: t('backToPackage', { name: contributedTab.label }), crumbText: contributedTab.label, onBack: onCloseTabPage })), renderSlot('plugins.tab', {
                                install: props.installFrom,
                                update: props.openGitUpdate,
                                openPackage: (name) => {
                                    props.actions.setDetailTab(name, 'settings');
                                    setTab(INSTALLED_TAB);
                                    setView({ kind: 'package', name, returnTab: tab });
                                },
                                page: tabPage,
                                openPage: (page) => { setView({ kind: 'tabPage', tab, page }); },
                                closePage: () => { setView({ kind: 'list' }); },
                            }, { only: tab })] })), onInstalled && (_jsxs("div", { ref: mineWorkspace, className: `${my.workspace} ${css.myWorkspace}`, "data-compact": mineCompact || undefined, style: !mineCompact && sidebarWidth !== null
                            ? { '--mine-sidebar-width': `${String(sidebarWidth)}px` }
                            : undefined, ...installedPanel, children: [!showEmptyNotice && (_jsx(MyPluginsWorkspace, { loading: state.status === 'loading' && state.packages.length === 0, notices: (_jsxs(_Fragment, { children: [(retrying || (state.status === 'error' && !refreshing)) && (_jsx(FailureNotice, { className: css.readError, message: t('error'), retryLabel: t('retry'), retryBusy: retrying, onRetry: props.refresh })), _jsx(ClientSyncNotice, { sync: sync, t: t, retry: props.retryClient })] })), announceLoading: mineCompact || showPendingLanding, compact: mineCompact, hidden: mineCompact && mineMobileDetail, groups: mineGroups, selected: mineSelected, onSelect: selectMine, expandedGroups: expandedGroups, onToggleGroup: props.actions.toggleGroup, initialScrollTop: navScrollTop, onScrollTopChange: props.actions.setNavScrollTop, sidebarWidth: sidebarWidth, onResizeSidebar: props.actions.setSidebarWidth, t: t })), _jsxs("div", { className: my.detailPane, hidden: mineCompact && !mineMobileDetail, children: [mineCompact && (_jsx("div", { className: my.mobileBar, children: _jsxs("button", { ref: mineBack, type: "button", className: my.back, onClick: () => {
                                                mineFocus.current = 'list';
                                                setMineMobileDetail(false);
                                            }, children: [_jsx(IconChevronLeftOutlineMedium, { size: 18, "aria-hidden": "true" }), _jsx("span", { children: t('mineBackToList') })] }) })), _jsxs("div", { className: my.content, "data-empty": showPendingLanding || (loaded && openPkg === undefined && openItem === undefined
                                            && openSection === undefined && !showEmptyNotice) || undefined, children: [workspaceDetail, activated !== undefined && !state.install.open && (renderSlot('plugins.bundle.activation', {
                                                packageName: activated.name,
                                                onDismiss: () => { setActivation(null); },
                                                onOpenDetails: () => {
                                                    setActivation(null);
                                                    props.actions.setDetailTab(activated.name, 'settings');
                                                    setView({ kind: 'package', name: activated.name });
                                                },
                                            }, { entryKey: activated.name }))] })] })] })), state.notice !== null && noticeLine !== null && (_jsx(Toast, { text: noticeLine, icon: _jsx(IconWarningOutlineRegular, {}), ...detail === undefined ? {} : {
                            actions: [{
                                    prefix: t('failureDetailsPrefix'),
                                    label: t('packageErrorShow'),
                                    onClick: () => {
                                        setFailureDialog({ title: noticeLine, target: failure?.packageName, detail });
                                        props.dismissNotice();
                                    },
                                }],
                        }, holdMs: toastHoldMs(noticeLine), onDone: props.dismissNotice }, state.notice.seq))] }), failureDialog && _jsx(ActionFailureDialog, { ...failureDialog, t: t, onClose: closeFailure }), state.update === null ? null : (_jsx(UpdateDialog, { update: state.update, title: updatePkg === undefined ? state.update.packageName : packageText(updatePkg, resolveText).title, t: t, onRun: props.runUpdate, onClose: props.closeUpdate, onToggleOutput: props.toggleUpdateOutput, onApproveBuilds: props.approveUpdateBuildsAndRetry })), _jsx(InstallDialog, { install: state.install, t: t, Portal: Portal, onClose: props.closeInstall, onEditSpec: props.editInstallSpec, onRun: props.runInstall, onCancel: props.cancelInstall, onReconcile: props.reconcileInstall, onToggleDetails: props.toggleInstallDetails, onEnableNow: onEnableInstalled, onApproveBuilds: props.approveBuildsAndRetry, onToggleRegistry: props.toggleRegistryOptions, onChooseRegistry: props.chooseRegistry, onChangeRegistry: props.changeRegistry, onUseGithubMirror: props.useGithubMirror }), state.confirm === null ? null : (_jsx(ConfirmDialog, { name: packageText(state.packages.find(pkg => pkg.name === state.confirm?.packageName) ?? { name: state.confirm.packageName }, resolveText).title, t: t, onConfirm: props.confirm, onCancel: props.cancelConfirm }))] }));
}
//# sourceMappingURL=PluginManagerPage.js.map