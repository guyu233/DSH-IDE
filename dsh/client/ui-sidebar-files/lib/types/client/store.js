/**
 * Shares one navigator per pane across the Session's file tabs. The injected face owns the lifetime of
 * each pane's listings, expansion, geometry and search state.
 * @see [The navigator](../../README.md#the-navigator)
 */
import { defineStore } from '@deepseek-ai/dsh-client-store';
import { isAbsoluteWorkspacePath, parseFileAddress, relativePathUnder } from '@deepseek-ai/dsh-util-workspace-path';
/** The navigator's width before a pane has a preference, in CSS pixels. */
export const DEFAULT_NAVIGATOR_WIDTH = 260;
/** The narrowest navigator, when the row has room for it. */
const NAVIGATOR_MINIMUM = 180;
/** What a navigator floating over the row leaves of it uncovered. */
const ROW_REMAINDER = 120;
/**
 * The row width from which a preview's navigator takes its width from the
 * body instead of floating over it. Fixed, so resizing the tree never moves
 * the navigator between the two layouts.
 */
export const PUSH_FROM = 560;
/** The body width a navigator that takes its width from the body leaves. */
const PREVIEW_MINIMUM = 320;
/** The navigator card's left plus right margin in that layout (FilesBody.module.css `.push`). */
const PUSH_MARGINS = 16;
/**
 * Fit the navigator to the row it shares with the preview. In a row at least
 * `PUSH_FROM` wide the navigator sits beside the body, so it is at most the
 * row less its card's margins and `PREVIEW_MINIMUM`; in a narrower row it
 * floats over the body and is at most the row less `ROW_REMAINDER`.
 * @param available - the row's width in CSS pixels; `undefined` before it is measured.
 * @param width - the pane's width preference.
 * @returns the resize bounds and the width drawn.
 */
export function navigatorGeometry(available, width) {
    // Unmeasured, the preference is drawn as asked until the row reports its width.
    if (available === undefined) {
        const drawn = Math.max(NAVIGATOR_MINIMUM, width);
        return { minimum: NAVIGATOR_MINIMUM, maximum: drawn, width: drawn };
    }
    const maximum = Math.max(0, available - (available >= PUSH_FROM ? PUSH_MARGINS + PREVIEW_MINIMUM : ROW_REMAINDER));
    const minimum = Math.min(NAVIGATOR_MINIMUM, maximum);
    return { minimum, maximum, width: Math.min(Math.max(minimum, width), maximum) };
}
/**
 * The absolute path of one child entry.
 *
 * Joined with `/` whatever the parent's separators: the Host resolves mixed
 * separators, and the tree only needs a stable key.
 * @param parent - absolute path of the listed directory.
 * @param name - the entry's basename.
 * @returns the child's absolute path.
 */
export function childPath(parent, name) {
    return `${parent.replace(/[/\\]+$/, '')}/${name}`;
}
/**
 * Whether a root is a Windows drive or UNC path, in either separator spelling,
 * where names compare regardless of case.
 * @param root - the tree's root, or a prefix built from it.
 * @returns `true` for a drive letter followed by a separator, or a leading double separator.
 */
function windowsRoot(root) {
    const path = root.replace(/\\/g, '/');
    return /^[A-Za-z]:\//.test(path) || path.startsWith('//');
}
/**
 * Walk the listed levels to a workspace-relative path, keeping the listing's
 * spelling of each name; a Windows root also matches names regardless of case.
 * @param tree - the pane's tree.
 * @param relativePath - the path under the tree's root, `/`-separated.
 * @param last - what the last segment may name: a file only, or the directory a
 *   reveal walks to as well, which joins the ancestors so it is expanded.
 * @returns the ancestors found so far, the path's tree key, and whether a level is pending.
 */
export function locateFile(tree, relativePath, last = 'file') {
    const caseless = windowsRoot(tree.root);
    const parts = relativePath.split('/');
    const ancestors = [];
    let parent = tree.root;
    for (const [index, part] of parts.entries()) {
        const level = tree.levels[parent];
        if (level?.kind !== 'ready')
            return { ancestors, current: undefined, pending: level === undefined || level.kind === 'loading' };
        const final = index === parts.length - 1;
        const candidates = level.level.entries.filter(entry => (final ? last === 'any' || entry.type === 'file' : entry.type === 'directory'));
        const entry = candidates.find(candidate => candidate.name === part)
            ?? (caseless ? candidates.find(candidate => candidate.name.toLowerCase() === part.toLowerCase()) : undefined);
        if (entry === undefined)
            return { ancestors, current: undefined, pending: level.refreshing === true };
        const path = childPath(parent, entry.name);
        if (entry.type === 'directory')
            ancestors.push({ parent, path });
        parent = path;
    }
    return { ancestors, current: parent, pending: false };
}
/**
 * The workspace-relative path of the file a tab shows, when it is a file of
 * this Session under the tree's root; dot segments are not resolved here. An
 * absolute path is under a Windows drive or UNC root regardless of case and
 * separator spelling, and under a POSIX root only with the root's exact case.
 * @param address - the tab's content address.
 * @param sessionId - the Session the tree lists.
 * @param root - the tree's root.
 * @param hostId - optional execution host id of the tree; omitted for the local host.
 * @returns the `/`-separated relative path, or `undefined` for anything else.
 */
export function relativeFileOf(address, sessionId, root, hostId) {
    const file = parseFileAddress(address);
    if (file?.scope !== 'session' || file.sessionId !== sessionId || file.hostId !== hostId)
        return undefined;
    const path = file.path.replace(/\\/g, '/');
    const normalized = isAbsoluteWorkspacePath(path) ? relativePathUnder(root, path) : path;
    if (normalized === undefined || normalized === '' || isAbsoluteWorkspacePath(normalized))
        return undefined;
    return normalized.split('/').some(part => part === '' || part === '.' || part === '..') ? undefined : normalized;
}
/**
 * One pane's record, created by its first write.
 * @param state - the draft.
 * @param paneId - the pane being written.
 * @returns the pane's record.
 */
function pane(state, paneId) {
    state.byPane[paneId] ??= {
        open: undefined, width: DEFAULT_NAVIGATOR_WIDTH, tree: undefined, query: '', searchBarOpen: false, search: undefined,
    };
    return state.byPane[paneId];
}
/**
 * One pane's tree, which every writer after `start` relies on: the face only
 * dispatches while it holds the pane's records, and `forget` runs as it drops them.
 * @param state - the draft.
 * @param paneId - the pane being written.
 * @returns the pane's tree.
 */
function tree(state, paneId) {
    const started = state.byPane[paneId]?.tree;
    if (started === undefined)
        throw new Error(`ui-sidebar-files: no tree for pane "${paneId}"`);
    return started;
}
/**
 * Declare the file tree's store.
 *
 * A factory rather than a shared handle: the registration declares it as an
 * exclusive store, so the framework mints one instance per session.
 * @returns the store handle to declare on the registration.
 */
export function createFilesStore() {
    return defineStore({
        init: () => ({ byPane: {} }),
        actions: {
            autoRefresh: (d, paneId, enabled) => { tree(d, paneId).autoRefresh = enabled; },
            /**
             * Seed one pane's tree at its workspace root, with the root expanded.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param root - absolute path of the workspace root.
             */
            start: (d, paneId, root, hostId) => {
                const state = pane(d, paneId);
                const previous = state.tree;
                if (previous !== undefined && (previous.root !== root || previous.hostId !== hostId)) {
                    state.search = undefined;
                }
                state.tree = {
                    root,
                    ...(hostId === undefined ? {} : { hostId }),
                    levels: {},
                    expanded: [root],
                    autoRefresh: true,
                };
            },
            /**
             * Mark one directory as being listed; a listed level keeps its entries and is marked refreshing.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param path - absolute directory path.
             */
            loading: (d, paneId, path) => {
                const state = tree(d, paneId);
                const level = state.levels[path];
                if (level?.kind !== 'ready')
                    state.levels[path] = { kind: 'loading' };
                else if (level.refreshing !== true)
                    state.levels[path] = { ...level, refreshing: true };
            },
            /**
             * Record one directory's contents.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param path - absolute directory path.
             * @param level - the listing to show under it.
             */
            loaded: (d, paneId, path, level) => {
                const state = tree(d, paneId);
                const previous = state.levels[path];
                if (previous?.kind === 'ready') {
                    const directories = new Set(level.entries.filter(entry => entry.type === 'directory').map(entry => entry.name));
                    for (const entry of previous.level.entries) {
                        if (entry.type !== 'directory' || directories.has(entry.name))
                            continue;
                        const removed = childPath(path, entry.name);
                        state.expanded = state.expanded.filter(value => value !== removed && !value.startsWith(`${removed}/`));
                        state.levels = Object.fromEntries(Object.entries(state.levels)
                            .filter(([key]) => key !== removed && !key.startsWith(`${removed}/`)));
                    }
                }
                state.levels[path] = { kind: 'ready', level };
            },
            /**
             * Record why one directory could not be listed, and end the refresh of the levels below it.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param path - absolute directory path.
             * @param failure - the settled Remote failure.
             */
            failed: (d, paneId, path, failure) => {
                const state = tree(d, paneId);
                const level = state.levels[path];
                state.levels[path] = level?.kind === 'ready'
                    ? { kind: 'ready', level: level.level, failure }
                    : { kind: 'failed', failure };
                // A directory that failed to list lists none below it, so their kept listings are the latest known.
                const below = `${path.replace(/[/\\]+$/, '')}/`;
                for (const [key, kept] of Object.entries(state.levels)) {
                    if (!key.startsWith(below) || kept.kind !== 'ready' || kept.refreshing !== true)
                        continue;
                    state.levels[key] = kept.failure === undefined
                        ? { kind: 'ready', level: kept.level }
                        : { kind: 'ready', level: kept.level, failure: kept.failure };
                }
            },
            /**
             * Open a collapsed directory, or collapse an open one.
             *
             * A collapsed level keeps what it loaded, so reopening it draws at once.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param path - absolute directory path.
             */
            toggled: (d, paneId, path) => {
                const state = tree(d, paneId);
                const at = state.expanded.indexOf(path);
                if (at >= 0)
                    state.expanded.splice(at, 1);
                else
                    state.expanded.push(path);
            },
            /**
             * Show or hide one pane's navigator.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param open - whether the navigator is shown.
             */
            shown: (d, paneId, open) => { pane(d, paneId).open = open; },
            /**
             * Show or hide the files page's search bar without changing its search.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param open - whether the search bar is shown.
             */
            searchBarShown: (d, paneId, open) => { pane(d, paneId).searchBarOpen = open; },
            /**
             * Record one pane's navigator width preference.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param width - the preferred width, in CSS pixels.
             */
            resized: (d, paneId, width) => { pane(d, paneId).width = width; },
            /**
             * Forget one pane's navigator and tree.
             * @param d - draft state.
             * @param paneId - the pane whose records go.
             */
            forget: (d, paneId) => {
                d.byPane = Object.fromEntries(Object.entries(d.byPane).filter(([id]) => id !== paneId));
            },
            /**
             * Record the search field's text. A blank query ends the search, and the
             * pane draws its tree again; otherwise the last result stays drawn until
             * the next is recorded.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param query - the text as typed.
             */
            queried: (d, paneId, query) => {
                const state = pane(d, paneId);
                state.query = query;
                if (query.trim() === '')
                    state.search = undefined;
            },
            /**
             * Record that a search started, keeping the last result drawn; ignored while the query is blank.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             */
            searching: (d, paneId, clear) => {
                const state = d.byPane[paneId];
                const result = clear === true ? undefined : state?.search?.result;
                if (state !== undefined && state.query.trim() !== '') {
                    state.search = { pending: true, result: result?.kind === 'failed' ? undefined : result };
                }
            },
            /**
             * Record a search's result, ending the pending search; ignored while the query is blank.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param result - what the search found, or why it failed.
             */
            searched: (d, paneId, result) => {
                const state = d.byPane[paneId];
                if (state !== undefined && state.query.trim() !== '')
                    state.search = { pending: false, result };
            },
            /**
             * Open a collapsed directory of the search's tree, or collapse an open
             * one; the listed tree's expansion stays as it was.
             * @param d - draft state.
             * @param paneId - the pane being drawn.
             * @param path - absolute directory path.
             */
            searchToggled: (d, paneId, path) => {
                const result = d.byPane[paneId]?.search?.result;
                if (result?.kind !== 'found')
                    return;
                const at = result.tree.expanded.indexOf(path);
                if (at >= 0)
                    result.tree.expanded.splice(at, 1);
                else
                    result.tree.expanded.push(path);
            },
        },
    });
}
//# sourceMappingURL=store.js.map