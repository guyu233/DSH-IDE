import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Discover: search one plugin market index, read an entry's page, and install or update a version. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, IconChevronDownOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, IconSearchOutlineRegular, IconSlidersTwoOutlineRegular, IconTrashOutlineRegular, IconWarningOutlineRegular, Input, Menu, Modal, Pill, PluginArtworkDefault, StateDot, Tag, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { isGitMarketIndexSourceAddress } from '@deepseek-ai/dsh-plugin-market-index/source';
import { displayDeclarations, indexLabel, indexMenuItems, presentedVersion, sourceFacts, withText, } from "./presentation.js";
import { PluginDetailSection } from "./PluginDetailSection.js";
import css from './DiscoverSection.module.css';
/** Typing pause before the query text is sent. */
const TEXT_DELAY_MS = 250;
/** Artwork size inside the 48px icon frame, as on the Installed tab. */
const ICON = 36;
const FAILURE_KEYS = {
    fetch: 'readFailed',
    invalid: 'readInvalid',
    changed: 'readChanged',
};
const FACT_KEYS = {
    package: 'factPackage',
    registry: 'factRegistry',
    repository: 'factRepository',
    commit: 'factCommit',
    directory: 'factDirectory',
};
function MarketIcon({ src, size }) {
    const [failed, setFailed] = useState();
    return src === undefined || src === failed
        ? _jsx(PluginArtworkDefault, { size: size })
        : (_jsx("img", { className: css.image, src: src, width: size, height: size, alt: "", loading: "lazy", referrerPolicy: "no-referrer", onError: () => { setFailed(src); } }));
}
function sourceFailureText(failure, t) {
    switch (failure.kind) {
        case 'invalid': return t('sourceInvalid');
        case 'invalid-git': return t('sourceInvalidGit');
        case 'duplicate': return t('sourceDuplicate');
        case 'unavailable': return t('sourceUnavailable');
        case 'other': return t('sourceFailed');
    }
}
function entryTitle(entry, face) {
    return entry.title === undefined ? entry.name : face.resolveText(entry.title);
}
/** Whether installation accepts a version: compatible, or covered by an exemption. */
function installable(compatibility) {
    return compatibility.compatible || compatibility.exempted;
}
/** Whether a version carries a SemVer prerelease suffix. */
function prerelease(version) {
    return version.split('+')[0]?.includes('-') === true;
}
/** The version Update offers for an entry: the presented one when it updates the installed copy, else the newest stable update. */
function updateTarget(entry) {
    const updates = (version) => version.update && installable(version.compatibility);
    const presented = presentedVersion(entry);
    return updates(presented) ? presented : entry.versions.find(version => updates(version) && !prerelease(version.version));
}
function formatDate(timestamp, language, style) {
    return new Intl.DateTimeFormat(language, { dateStyle: style }).format(new Date(timestamp * 1000));
}
/** Update for the version an installed copy updates to; its own component keeps the click handler stable. */
function UpdateAction({ target, title, t, onUpdate }) {
    const update = useCallback(() => { onUpdate(target); }, [onUpdate, target]);
    return (_jsx(Button, { variant: "outline", size: "sm", "aria-label": t('updateTitle', { name: title, version: target.version }), onClick: update, children: t('update') }));
}
/** The one action an entry offers in its current state; Install chooses its default version, and Update its update target. */
function EntryAction({ entry, title, t, onInstall, onUpdate, onOpenInstalled }) {
    const { status } = entry.installation;
    const target = updateTarget(entry);
    const version = presentedVersion(entry);
    const install = useCallback(() => { onInstall(version); }, [onInstall, version]);
    if (target !== undefined)
        return _jsx(UpdateAction, { target: target, title: title, t: t, onUpdate: onUpdate });
    if (status !== 'not-installed') {
        return (_jsx(Button, { variant: "ghost", size: "sm", "aria-label": t('openInstalled', { name: title }), onClick: onOpenInstalled, children: t(status === 'update-available' ? 'statusUpdate' : status === 'provided' ? 'statusProvided' : 'statusInstalled') }));
    }
    if (!version.compatibility.compatible && !version.compatibility.exempted) {
        return (_jsx(Tooltip, { label: t('noCompatibleVersion', { runtime: version.compatibility.runtimeVersion }), side: "bottom", portal: true, delayMs: 300, children: _jsx(Button, { variant: "outline", size: "sm", className: css.blocked, "aria-disabled": "true", "aria-label": t('installTitle', { name: title }), children: t('install') }) }));
    }
    return _jsx(Button, { variant: "outline", size: "sm", "aria-label": t('installTitle', { name: title }), onClick: install, children: t('install') });
}
function EntryCard({ entry, t, face, language, labels, onOpen, onInstall, onUpdate, onOpenInstalled }) {
    const title = entryTitle(entry, face);
    const version = presentedVersion(entry);
    const date = formatDate(version.publishTimestamp, language, 'medium');
    return (_jsxs("li", { className: css.card, "data-market-entry": entry.name, children: [_jsx("span", { className: css.icon, "aria-hidden": "true", children: _jsx(MarketIcon, { src: entry.icon, size: ICON }) }), _jsxs("div", { className: css.main, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("button", { type: "button", className: css.cardOpen, "aria-label": t('openEntry', { name: title }), onClick: onOpen, children: title }), labels.filter(label => entry.metadata.labels.includes(label.id)).map(label => _jsx(Tag, { children: label.title }, label.id))] }), entry.description === undefined ? null : _jsx("span", { className: css.description, children: face.resolveText(entry.description) }), _jsx("span", { className: css.meta, children: entry.author === undefined
                            ? t('entryMeta', { version: version.version, date })
                            : t('entryMetaAuthor', { version: version.version, author: entry.author, date }) })] }), _jsx("div", { className: css.cardEnd, children: _jsx(EntryAction, { entry: entry, title: title, t: t, onInstall: onInstall, onUpdate: onUpdate, onOpenInstalled: onOpenInstalled }) })] }));
}
/** One row of the version list: its state tags, and Update for a newer Git version of a Git copy or Install while nothing is installed. */
function VersionRow({ entry, version, title, t, language, onInstall, onUpdate }) {
    const current = entry.installation.installedVersion === version.version;
    const { compatibility } = version;
    const accepted = installable(compatibility);
    const update = useCallback(() => { onUpdate(version); }, [onUpdate, version]);
    const install = useCallback(() => { onInstall(version); }, [onInstall, version]);
    return (_jsxs("li", { className: css.versionRow, "data-market-version": version.version, children: [_jsxs("div", { className: css.main, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("span", { className: css.strong, children: version.version }), version.version === entry.defaultVersion ? _jsx(Tag, { tone: "info", children: t('versionDefault') }) : null, prerelease(version.version) ? _jsx(Tag, { tone: "neutral", children: t('versionPrerelease') }) : null, current ? _jsx(Tag, { tone: "success", children: t('versionInstalled') }) : null, compatibility.compatible ? null : _jsx(Tag, { tone: "warning", children: t(compatibility.exempted ? 'versionExempted' : 'versionIncompatible') })] }), _jsx("span", { className: css.meta, children: compatibility.compatible
                            ? formatDate(version.publishTimestamp, language, 'medium')
                            : compatibility.exempted
                                ? t('exempted')
                                : t('incompatible', { runtime: compatibility.runtimeVersion, range: Object.values(compatibility.requirements).join(' ') }) })] }), accepted && version.update ? (_jsx(Button, { variant: "ghost", size: "sm", "aria-label": t('updateTitle', { name: title, version: version.version }), onClick: update, children: t('update') })) : null, accepted && entry.installation.status === 'not-installed' ? (_jsx(Button, { variant: "ghost", size: "sm", "aria-label": t('installVersionTitle', { name: title, version: version.version }), onClick: install, children: t('install') })) : null] }));
}
function EntryDetail({ entry, listing, t, face, hooks, language, onBack, onInstall, onUpdate, onOpenInstalled }) {
    const title = entryTitle(entry, face);
    const version = presentedVersion(entry);
    const date = formatDate(version.publishTimestamp, language, 'long');
    const categoryId = entry.metadata.category;
    const category = categoryId === undefined ? undefined : listing.metadata.categories[categoryId];
    const labels = displayDeclarations(listing.metadata.labels, face.resolveText, language)
        .filter(label => entry.metadata.labels.includes(label.id));
    const { compatibility } = version;
    return (_jsxs("div", { className: css.detail, "data-market-detail": entry.name, children: [_jsxs("button", { type: "button", className: css.crumb, onClick: onBack, children: [_jsx(IconChevronDownOutlineRegular, { className: css.crumbIcon, "aria-hidden": "true" }), _jsx("span", { children: t('backToList') })] }), _jsxs("div", { className: css.detailHead, children: [_jsx("span", { className: css.icon, "aria-hidden": "true", children: _jsx(MarketIcon, { src: entry.icon, size: ICON }) }), _jsxs("div", { className: css.main, children: [_jsxs("div", { className: css.titleRow, children: [_jsx("h3", { className: css.detailTitle, children: title }), _jsx(Tag, { tone: "neutral", children: version.version })] }), title === entry.name ? null : _jsx("span", { className: css.meta, children: entry.name })] }), _jsx(EntryAction, { entry: entry, title: title, t: t, onInstall: onInstall, onUpdate: onUpdate, onOpenInstalled: onOpenInstalled })] }), entry.description === undefined ? null : _jsx("p", { className: css.detailDescription, children: face.resolveText(entry.description) }), compatibility.compatible ? null : (_jsxs("p", { className: css.notice, role: "note", children: [_jsx(IconWarningOutlineRegular, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: compatibility.exempted
                            ? t('exempted')
                            : t('incompatible', { runtime: compatibility.runtimeVersion, range: Object.values(compatibility.requirements).join(' ') }) })] })), _jsx("div", { className: css.detailDocument, children: _jsx(PluginDetailSection, { request: { url: listing.url, name: entry.name, version: version.version, npm: version.source.type === 'npm' }, t: t, loadDetail: face.loadDetail, retryDetail: face.retryDetail, detailImage: face.detailImage, useDetails: hooks.useDetails, useLocale: hooks.useLocale }) }), _jsxs("section", { className: css.detailSection, children: [_jsx("h4", { className: css.sectionTitle, children: t('versionsTitle') }), _jsx("ul", { className: css.versions, "aria-label": t('versionsLabel', { name: title }), children: entry.versions.map(item => (_jsx(VersionRow, { entry: entry, version: item, title: title, t: t, language: language, onInstall: onInstall, onUpdate: onUpdate }, item.version))) })] }), _jsxs("section", { className: css.detailSection, children: [_jsx("h4", { className: css.sectionTitle, children: t('factSource') }), _jsxs("dl", { className: css.facts, children: [entry.author === undefined ? null : _jsxs("div", { children: [_jsx("dt", { children: t('factAuthor') }), _jsx("dd", { children: entry.author })] }), entry.homepage === undefined ? null : (_jsxs("div", { children: [_jsx("dt", { children: t('factHomepage') }), _jsx("dd", { children: _jsx("a", { className: css.link, href: entry.homepage, target: "_blank", rel: "noopener noreferrer", children: entry.homepage }) })] })), entry.repository === undefined ? null : (_jsxs("div", { children: [_jsx("dt", { children: t('factSourceCode') }), _jsxs("dd", { children: [_jsx("a", { className: css.link, href: entry.repository.url, target: "_blank", rel: "noopener noreferrer", children: entry.repository.url }), entry.repository.directory === undefined ? null : _jsxs(_Fragment, { children: [" ", _jsx("code", { children: entry.repository.directory })] })] })] })), sourceFacts(entry.name, version).map(fact => (_jsxs("div", { children: [_jsx("dt", { children: t(FACT_KEYS[fact.kind]) }), _jsx("dd", { children: _jsx("code", { children: fact.value }) })] }, fact.kind))), _jsxs("div", { children: [_jsx("dt", { children: t('factPublished') }), _jsx("dd", { children: date })] }), category === undefined ? null : _jsxs("div", { children: [_jsx("dt", { children: t('factCategory') }), _jsx("dd", { children: face.resolveText(category.title) })] }), labels.length === 0 ? null : (_jsxs("div", { children: [_jsx("dt", { children: t('factLabels') }), _jsx("dd", { className: css.tags, children: labels.map(label => _jsx(Tag, { children: label.title }, label.id)) })] })), _jsxs("div", { children: [_jsx("dt", { children: t('factMarket') }), _jsx("dd", { children: face.resolveText(listing.title) })] })] })] })] }));
}
/** One configured index source, with its remove button. */
function SourceRow({ index, t, face, saving }) {
    const remove = useCallback(() => { face.removeSource(index.url); }, [face, index.url]);
    return (_jsxs("li", { className: css.sourceRow, children: [_jsxs("div", { className: css.main, children: [_jsx("span", { className: css.strong, children: indexLabel(index, face.resolveText) }), _jsx("span", { className: css.meta, children: index.url }), index.error === undefined ? null : _jsx("span", { className: css.sourceError, children: index.error })] }), _jsx(Tooltip, { label: t('removeSource'), side: "bottom", portal: true, delayMs: 300, children: _jsx(Button, { variant: "ghost", size: "sm", icon: _jsx(IconTrashOutlineRegular, { size: 13 }), "aria-label": t('removeSourceNamed', { url: index.url }), disabled: saving, onClick: remove }) })] }));
}
function SourcesDialog({ state, t, face }) {
    const git = isGitMarketIndexSourceAddress(state.draft);
    const editDraft = useCallback((event) => { face.editDraft(event.target.value); }, [face]);
    const editPath = useCallback((event) => {
        face.editSourceOptions({ path: event.target.value });
    }, [face]);
    const editRef = useCallback((event) => {
        face.editSourceOptions({ ref: event.target.value });
    }, [face]);
    return (_jsx(Modal, { open: state.editing, onClose: face.toggleSources, title: t('sourcesTitle'), closeLabel: t('close'), description: t('sourcesDescription'), className: css.dialog, children: _jsxs("div", { className: css.dialogBody, children: [state.indexes.length === 0 ? null : (_jsx("ul", { className: css.sourceList, "aria-label": t('sourcesLabel'), children: state.indexes.map(index => (_jsx(SourceRow, { index: index, t: t, face: face, saving: state.saving }, index.url))) })), _jsxs("form", { className: css.sourceForm, onSubmit: (event) => { event.preventDefault(); face.addSource(); }, children: [_jsxs("label", { className: css.sourceField, children: [t('sourceUrl'), _jsx(Input, { value: state.draft, placeholder: t(git ? 'sourceRepositoryPlaceholder' : 'sourcePlaceholder'), "aria-invalid": state.sourceFailure !== null, disabled: state.saving, autoComplete: "off", spellCheck: false, "data-modal-autofocus": true, onChange: editDraft })] }), git ? (_jsxs(_Fragment, { children: [_jsxs("label", { className: css.sourceField, children: [t('sourcePath'), _jsx(Input, { value: state.sourceOptions.path, placeholder: t('sourcePathPlaceholder'), disabled: state.saving, spellCheck: false, onChange: editPath })] }), _jsxs("label", { className: css.sourceField, children: [t('sourceRef'), _jsx(Input, { value: state.sourceOptions.ref, placeholder: t('sourceDefaultRef'), disabled: state.saving, spellCheck: false, onChange: editRef })] })] })) : null, _jsx("div", { className: css.sourceActions, children: _jsx(Button, { type: "submit", variant: "primary", size: "sm", icon: _jsx(IconPlusOutlineRegular, { size: 13 }), disabled: state.saving || state.draft.trim() === '', children: t('addSource') }) })] }), state.sourceFailure === null ? null : _jsx("p", { className: css.error, role: "alert", children: sourceFailureText(state.sourceFailure, t) }), _jsxs("p", { className: css.notice, role: "note", children: [_jsx(IconWarningOutlineRegular, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t('sourcesTrust') })] })] }) }));
}
function ConfirmDialog({ choice, t, face, onCancel, onConfirm }) {
    if (choice === null)
        return null;
    return _jsx(ConfirmBody, { choice: choice, t: t, face: face, onCancel: onCancel, onConfirm: onConfirm });
}
/** The confirmation of one chosen version and title; the click handler reads the choice as a constant. */
function ConfirmBody({ choice, t, face, onCancel, onConfirm }) {
    const { entry, version } = choice;
    const title = entryTitle(entry, face);
    const confirm = useCallback(() => { onConfirm(choice); }, [choice, onConfirm]);
    return (_jsx(Modal, { open: true, onClose: onCancel, title: t('confirmTitle', { name: title }), closeLabel: t('close'), className: css.dialog, footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: onCancel, children: t('cancel') }), _jsx(Button, { variant: "primary", autoFocus: true, onClick: confirm, children: t('install') })] })), children: _jsxs("div", { className: css.dialogBody, children: [_jsxs("div", { className: css.confirmHead, children: [_jsx("span", { className: css.icon, "aria-hidden": "true", children: _jsx(MarketIcon, { src: entry.icon, size: ICON }) }), _jsxs("div", { className: css.main, children: [_jsx("span", { className: css.strong, children: title }), _jsx("span", { className: css.meta, children: version.version })] })] }), _jsxs("dl", { className: css.facts, children: [entry.author === undefined ? null : _jsxs("div", { children: [_jsx("dt", { children: t('factAuthor') }), _jsx("dd", { children: entry.author })] }), sourceFacts(entry.name, version).map(fact => (_jsxs("div", { children: [_jsx("dt", { children: t(FACT_KEYS[fact.kind]) }), _jsx("dd", { children: _jsx("code", { children: fact.value }) })] }, fact.kind)))] }), version.compatibility.compatible ? null : (_jsxs("p", { className: css.notice, role: "note", children: [_jsx(IconWarningOutlineRegular, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t('exempted') })] })), _jsxs("p", { className: css.notice, role: "note", children: [_jsx(IconWarningOutlineRegular, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: t('installTrust') })] })] }) }));
}
function ListSkeleton({ label }) {
    return (_jsx("ul", { className: css.cards, role: "status", "aria-label": label, "aria-busy": "true", children: [0, 1, 2, 3].map(index => (_jsxs("li", { className: css.card, "aria-hidden": "true", children: [_jsx("span", { className: `${css.icon} ${css.skeletonFill}` }), _jsxs("div", { className: css.main, children: [_jsx("span", { className: `${css.skeletonBar} ${css.skeletonTitle} ${css.skeletonFill}` }), _jsx("span", { className: `${css.skeletonBar} ${css.skeletonDescription} ${css.skeletonFill}` })] })] }, index))) }));
}
/** The sort menu id of a sort. */
function sortMenuId(sort) {
    return sort.kind === 'key' ? `key:${sort.id}` : sort.kind;
}
/** Whether a query selects every plugin of the index. */
function unfiltered(query) {
    return query.text.trim() === '' && query.category === null && query.labels.length === 0;
}
/** Copy of the filter button: the plain label, or how many labels the query filters by. */
function filterLabel(count, t) {
    if (count === 0)
        return t('filter');
    return t('filterCount', { count: String(count) });
}
/** What a read shows when it lists no plugin: the loading skeleton, or the note that it matched nothing. */
function NoResults({ listing, value, t }) {
    if (value !== null) {
        // Results are published together with the query they answer.
        return _jsx("p", { className: css.muted, children: t(unfiltered(listing.answered) ? 'emptyIndex' : 'noMatches') });
    }
    if (listing.status !== 'loading')
        return null;
    return _jsx(ListSkeleton, { label: t('loading') });
}
function ResultCards({ value, busy, ready, t, face, language, labels, onOpen, onInstall, onUpdate, openPackage }) {
    return (_jsxs(_Fragment, { children: [_jsx("ul", { className: css.cards, "aria-busy": busy, children: value.entries.map(entry => (_jsx(EntryCardRow, { entry: entry, t: t, face: face, language: language, labels: labels, onOpen: onOpen, onInstall: onInstall, onUpdate: onUpdate, openPackage: openPackage }, entry.name))) }), value.nextOffset === null
                ? null
                : (_jsx(Button, { variant: "outline", size: "sm", className: css.more, disabled: !ready, onClick: face.more, children: t('showMore') }))] }));
}
/** The detail page of the opened entry, with its actions bound to that entry. */
function EntryPage({ entry, listing, t, face, hooks, language, onBack, onInstall, onUpdate, openPackage }) {
    const { name } = entry;
    const install = useCallback((version) => { onInstall({ entry, version }); }, [entry, onInstall]);
    const update = useCallback((version) => { onUpdate({ entry, version }); }, [entry, onUpdate]);
    const openInstalled = useCallback(() => { openPackage(name); }, [name, openPackage]);
    return (_jsx(EntryDetail, { entry: entry, listing: listing, t: t, face: face, hooks: hooks, language: language, onBack: onBack, onInstall: install, onUpdate: update, onOpenInstalled: openInstalled }));
}
/** One entry card, with its actions bound to that entry. */
function EntryCardRow({ entry, ...actions }) {
    const { t, face, language, labels, onOpen, onInstall, onUpdate, openPackage } = actions;
    const open = useCallback(() => { onOpen(entry); }, [entry, onOpen]);
    const install = useCallback((version) => { onInstall({ entry, version }); }, [entry, onInstall]);
    const update = useCallback((version) => { onUpdate({ entry, version }); }, [entry, onUpdate]);
    const openInstalled = useCallback(() => { openPackage(entry.name); }, [entry.name, openPackage]);
    return (_jsx(EntryCard, { entry: entry, t: t, face: face, language: language, labels: labels, onOpen: open, onInstall: install, onUpdate: update, onOpenInstalled: openInstalled }));
}
/** One category filter pill; its own component keeps the click handler stable. */
function CategoryPill({ id, title, active, onSelect }) {
    const choose = useCallback(() => { onSelect(id); }, [id, onSelect]);
    return _jsx(Pill, { active: active, "aria-pressed": active, onClick: choose, children: title });
}
function Browser({ state, listing, t, face, hooks, language, onInstall, onUpdate, openPackage }) {
    const { query, value } = listing;
    const [text, setText] = useState(query.text);
    const [menu, setMenu] = useState(null);
    const [opened, setOpened] = useState(null);
    useEffect(() => {
        if (text === query.text)
            return undefined;
        const timer = setTimeout(() => { face.search(withText(query, text)); }, TEXT_DELAY_MS);
        return () => { clearTimeout(timer); };
    }, [text, query, face]);
    const declarations = useMemo(() => ({
        categories: value === null ? [] : displayDeclarations(value.metadata.categories, face.resolveText, language),
        labels: value === null ? [] : displayDeclarations(value.metadata.labels, face.resolveText, language),
        sortKeys: value === null ? [] : displayDeclarations(value.metadata.sortKeys, face.resolveText, language),
    }), [value, face, language]);
    // A reload keeps the opened plugin current while its page is loaded.
    const openEntry = opened === null ? undefined : value?.entries.find(entry => entry.name === opened.name) ?? opened;
    const { sort } = query;
    const directed = sort.kind === 'published' || sort.kind === 'key';
    const closeDetail = useCallback(() => { setOpened(null); }, []);
    const chooseSort = useCallback((id) => {
        setMenu(null);
        if (id === 'direction' && directed) {
            face.search({ ...query, sort: { ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' } });
            return;
        }
        if (id === 'index' || id === 'relevance') {
            face.search({ ...query, sort: { kind: id } });
            return;
        }
        if (id === 'published') {
            face.search({ ...query, sort: { kind: 'published', direction: 'desc' } });
            return;
        }
        const key = declarations.sortKeys.find(item => `key:${item.id}` === id);
        /* v8 ignore next -- every other menu id names a declared sort key */
        if (key !== undefined)
            face.search({ ...query, sort: { kind: 'key', id: key.id, direction: key.declaration.order } });
    }, [declarations.sortKeys, directed, face, query, sort]);
    const toggleMenu = useCallback((name) => {
        setMenu(menu === name ? null : name);
    }, [menu]);
    const closeMenu = useCallback(() => { setMenu(null); }, []);
    const editText = useCallback((event) => {
        setText(event.target.value);
    }, []);
    const chooseIndex = useCallback((id) => {
        setMenu(null);
        if (id === 'manage')
            face.toggleSources();
        else
            face.select(id);
    }, [face]);
    const openMarketMenu = useCallback(() => { toggleMenu('market'); }, [toggleMenu]);
    const openSortMenu = useCallback(() => { toggleMenu('sort'); }, [toggleMenu]);
    const searchAllCategories = useCallback(() => {
        face.search({ ...query, category: null });
    }, [face, query]);
    const chooseCategory = useCallback((id) => {
        face.search({ ...query, category: id });
    }, [face, query]);
    const chooseLabel = useCallback((id) => {
        const labels = query.labels.includes(id) ? query.labels.filter(label => label !== id) : [...query.labels, id];
        face.search({ ...query, labels });
    }, [face, query]);
    const openFilterMenu = useCallback(() => { toggleMenu('filter'); }, [toggleMenu]);
    if (openEntry !== undefined && value !== null) {
        return (_jsx(EntryPage, { entry: openEntry, listing: value, t: t, face: face, hooks: hooks, language: language, onBack: closeDetail, onInstall: onInstall, onUpdate: onUpdate, openPackage: openPackage }));
    }
    const indexItems = indexMenuItems(state.indexes, face.resolveText);
    const market = indexItems.find(item => item.id === listing.url)?.label ?? indexLabel({ url: listing.url }, face.resolveText);
    const sortOptions = [
        ...query.text.trim() === '' ? [] : [{ id: 'relevance', label: t('sortRelevance') }],
        { id: 'index', label: t('sortDefault') },
        { id: 'published', label: t('sortPublished') },
        ...declarations.sortKeys.map(item => ({ id: `key:${item.id}`, label: item.title })),
    ];
    // The Controller drops a sort key the index no longer declares, and relevance follows the text.
    const sortName = sortOptions.find(option => option.id === sortMenuId(sort)).label;
    const busy = listing.status === 'loading' && value !== null;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.toolbar, "data-discover-toolbar": true, children: [_jsx(Menu, { open: menu === 'market', onClose: closeMenu, portal: true, autoFocus: true, selectedId: listing.url, items: indexItems.map(({ id, label }) => ({ id, label: _jsx("span", { className: css.indexMenuName, children: label }) })), footer: [{ id: 'manage', label: t('manageSources'), icon: _jsx(IconSlidersTwoOutlineRegular, { size: 14 }) }], onSelect: chooseIndex, anchor: (_jsxs(Button, { variant: "ghost", size: "sm", className: css.marketButton, "aria-haspopup": "menu", "aria-expanded": menu === 'market', "aria-label": t('marketMenu', { market }), title: market, onClick: openMarketMenu, children: [_jsx("span", { className: css.marketName, children: market }), _jsx(IconChevronDownOutlineRegular, { size: 12, "aria-hidden": "true" })] })) }), _jsx(Input, { className: css.search, type: "search", icon: _jsx(IconSearchOutlineRegular, { size: 14 }), value: text, placeholder: t('search'), "aria-label": t('search'), onChange: editText }), declarations.labels.length === 0 ? null : (_jsx(Menu, { open: menu === 'filter', onClose: closeMenu, portal: true, autoFocus: true, align: "end", selectedIds: query.labels, items: declarations.labels.map(item => ({ id: item.id, label: item.title })), onSelect: chooseLabel, anchor: (_jsx(Button, { variant: "ghost", size: "sm", "aria-haspopup": "menu", "aria-expanded": menu === 'filter', icon: _jsx(IconSlidersTwoOutlineRegular, { size: 13 }), onClick: openFilterMenu, children: filterLabel(query.labels.length, t) })) })), _jsx(Menu, { open: menu === 'sort', onClose: closeMenu, portal: true, autoFocus: true, align: "end", selectedId: sortMenuId(sort), items: sortOptions, ...directed
                            ? { footer: [{ id: 'direction', label: t(sort.direction === 'asc' ? 'switchToDescending' : 'switchToAscending') }] }
                            : {}, onSelect: chooseSort, anchor: (_jsxs(Button, { variant: "ghost", size: "sm", "aria-haspopup": "menu", "aria-expanded": menu === 'sort', onClick: openSortMenu, children: [t('sortBy', { sort: sortName }), _jsx(IconChevronDownOutlineRegular, { size: 12, "aria-hidden": "true" })] })) }), _jsx(Tooltip, { label: t('refresh'), side: "bottom", portal: true, delayMs: 500, focusDelayMs: 500, children: _jsx(Button, { variant: "ghost", size: "sm", "aria-label": t('refresh'), disabled: listing.status === 'loading', onClick: face.refresh, icon: busy ? _jsx(StateDot, { state: "ongoing" }) : _jsx(IconRefreshOutlineRegular, { size: 14 }) }) })] }), declarations.categories.length === 0 ? null : (_jsxs("div", { className: css.categories, role: "group", "aria-label": t('categoriesLabel'), children: [_jsx(Pill, { active: query.category === null, "aria-pressed": query.category === null, onClick: searchAllCategories, children: t('allCategories') }), declarations.categories.map(item => (_jsx(CategoryPill, { id: item.id, title: item.title, active: query.category === item.id, onSelect: chooseCategory }, item.id)))] })), listing.failure === null ? null : (_jsxs("div", { className: css.failure, children: [_jsxs("p", { className: css.error, role: "alert", children: [_jsx(StateDot, { state: "error" }), t(FAILURE_KEYS[listing.failure])] }), _jsx(Button, { variant: "outline", size: "sm", onClick: face.retry, children: t('retry') })] })), value !== null && value.total > 0 ? (_jsx(ResultCards, { value: value, busy: busy, ready: listing.status === 'ready', t: t, face: face, language: language, labels: declarations.labels, onOpen: setOpened, onInstall: onInstall, onUpdate: onUpdate, openPackage: openPackage })) : (_jsx(NoResults, { listing: listing, value: value, t: t }))] }));
}
/** Render the Discover tab of the Plugins page. */
export function DiscoverSection(props) {
    const { t, install, update, openPackage } = props;
    const face = props;
    const state = props.useDiscover(snapshot => snapshot);
    const language = props.useLocale(snapshot => snapshot.active);
    const [confirming, setConfirming] = useState(null);
    useEffect(() => { props.ensure(); }, [props.ensure]);
    const chooseInstall = useCallback((choice) => { setConfirming(choice); }, []);
    /* The Plugins page confirms an update in its own dialog, which names both versions. */
    const updateChosen = useCallback(({ entry, version }) => {
        update({ packageName: entry.name, version: version.version, spec: version.install.spec });
    }, [update]);
    const cancelInstall = useCallback(() => { setConfirming(null); }, []);
    const confirmInstall = useCallback(({ entry, version }) => {
        setConfirming(null);
        install({ ...version.install, title: entryTitle(entry, face), version: version.version });
    }, [face, install]);
    let body;
    if (state.status === 'idle' || state.status === 'loading') {
        body = _jsx(ListSkeleton, { label: t('loading') });
    }
    else if (state.status === 'error') {
        body = (_jsxs("div", { className: css.failure, children: [_jsxs("p", { className: css.error, role: "alert", children: [_jsx(StateDot, { state: "error" }), t('sourcesFailed')] }), _jsx(Button, { variant: "outline", size: "sm", onClick: props.reload, children: t('retry') })] }));
    }
    else if (state.listing === null) {
        body = (_jsxs("div", { className: css.empty, children: [_jsx(PluginArtworkDefault, { size: 48 }), _jsx("p", { className: css.emptyTitle, children: t('emptyTitle') }), _jsx("p", { className: css.muted, children: t('emptyDescription') }), _jsx(Button, { variant: "primary", size: "sm", icon: _jsx(IconPlusOutlineRegular, { size: 13 }), onClick: props.toggleSources, children: t('addFirstSource') })] }));
    }
    else {
        body = (_jsx(Browser, { state: state, listing: state.listing, t: t, face: face, hooks: { useDetails: props.useDetails, useLocale: props.useLocale }, language: language, onInstall: chooseInstall, onUpdate: updateChosen, openPackage: openPackage }, state.listing.url));
    }
    return (_jsxs("div", { className: css.section, "data-plugin-tab": "discover", children: [body, _jsx(SourcesDialog, { state: state, t: t, face: face }), _jsx(ConfirmDialog, { choice: confirming, t: t, face: face, onCancel: cancelInstall, onConfirm: confirmInstall })] }));
}
//# sourceMappingURL=DiscoverSection.js.map