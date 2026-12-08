(() => {
// Editor = DSH open-in-app × VS Code open-folder.
//
//   1) open-in-app half: selectSessionDirectory → POST { app, path }
//   2) VS Code half:     Host spawns  <ide> … <path>  (same as `code <folder>`)
//
// Create-or-focus is VS Code's single-instance job; we do not track windows.
// Official `/open-in-app/open` catalog can't list this fork, so the wire is
// `/dsh-ide/launch` with the same { app, path } shape.
const NS = 'dsh-ide';
const APP_ID = 'dsh-ide';
const LAUNCH_ROUTE = '/dsh-ide/launch';
const LAUNCH_TIMEOUT_MS = 20_000;
let React;
let launchBusy = false;
let launchRevision = 0;

const launchListeners = new Set();
const pendingControllers = new Set();
const launchStore = {
  getSnapshot: () => launchRevision,
  subscribe(listener) {
    launchListeners.add(listener);
    return () => launchListeners.delete(listener);
  },
  publish() {
    for (const listener of [...launchListeners]) listener();
  },
};

// Runtime strings (ModuleLoader browser half cannot require package JSON).
// Catalog/meta truth stays in catalog/locale/*.json - regenerate via scripts/sync-client-locale.mjs.
const DICT = {
  zh: {
    menu: '编辑器',
    opening: '正在打开编辑器…',
    failure: '无法打开编辑器',
    failureTransport: '无法打开编辑器，请检查连接后重试。',
    failureWithReason: '无法打开编辑器：{reason}',
    failureNoDirectory: '所选对象没有可打开的工作目录。',
    failureBusy: '编辑器正在打开。',
    failureForbidden: '访问被拒绝，请重新连接 DeepSeek Harness 后重试。',
    failureInvalidRequest: '编辑器无法打开该目录。',
    failureLaunch: '编辑器窗口启动失败。',
    retry: '重试',
  },
  en: {
    menu: 'Editor',
    opening: 'Opening the editor…',
    failure: 'Could not open the editor',
    failureTransport: 'Could not open the editor. Check the connection and try again.',
    failureWithReason: 'Could not open the editor: {reason}',
    failureNoDirectory: 'The selected item has no workspace directory to open.',
    failureBusy: 'The editor is already opening.',
    failureForbidden: 'Access was refused. Reconnect to DeepSeek Harness and try again.',
    failureInvalidRequest: 'The editor could not open that directory.',
    failureLaunch: 'The editor window could not be started.',
    retry: 'Retry',
  },
};

function localizedFailure(t, status, code, reason) {
  if (status === 401 || status === 403 || code === 'forbidden') return t('failureForbidden');
  if (code === 'launch-busy') return t('failureBusy');
  if (code === 'not-found' || code === 'bad-request' || code === 'unsupported-media-type'
    || code === 'payload-too-large' || (status >= 400 && status < 500)) {
    return t('failureInvalidRequest');
  }
  // Always prefer the concrete Host/L2 reason when present (install / lock / spawn / …).
  if (typeof reason === 'string' && reason.trim().length > 0) {
    return t('failureWithReason', { reason: reason.trim().slice(0, 200) });
  }
  if (code === 'install-incomplete' || status === 503
    || code === 'launch-failed' || code === 'launch-contract' || status === 502) {
    return t('failureLaunch');
  }
  return t('failureTransport');
}

function registerDictionaries(locale) {
  return locale.register(NS, Object.freeze({
    zh: DICT.zh,
    en: DICT.en,
  }));
}

function selectWorkspacePathForSession(workspacesSnapshot, sessionId) {
  const rows = workspacesSnapshot?.workspaces ?? workspacesSnapshot?.items ?? workspacesSnapshot;
  if (!Array.isArray(rows) || !sessionId) return undefined;
  for (const row of rows) {
    if (row && typeof row.path === 'string' && Array.isArray(row.sessionIds) && row.sessionIds.includes(sessionId)) {
      return row.path;
    }
  }
  return undefined;
}

// Session-directory helpers mirror `@deepseek-ai/dsh-api-session-controller`'s
// client `directories` module. They are inlined because the browser module
// table exposes the package's `./client` bundle only - a `require()` of the
// package's internal `./client/directories` path fails at factory time.
function projectedString(values, key) {
  if (values === undefined) return undefined;
  const value = Reflect.get(values, key);
  return typeof value === 'string' ? value : undefined;
}

function selectSessionDirectory(state, sessionId) {
  if (!state || !sessionId) return undefined;
  return projectedString(state.projectionsBySession?.[sessionId]?.values, 'workingDirectory')
    ?? projectedString(state.byId?.[sessionId]?.projectionValues, 'workingDirectory')
    ?? state.byId?.[sessionId]?.cwd;
}

function sessionDirectory(sessions, sessionId) {
  if (!sessions || !sessionId) return undefined;
  const live = sessions.binding?.(sessionId)?.session?.projections?.faceOf?.('workingDirectory')?.getSnapshot?.();
  return (typeof live === 'string' ? live : undefined) ?? selectSessionDirectory(sessions.list?.getSnapshot?.(), sessionId);
}

function normalizeWorkspacePath(path) {
  if (typeof path !== 'string') return undefined;
  const trimmed = path.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * True when this catalog client is running inside the DSH-IDE workbench
 * (CanvasHost portals share that window). Desktop Harness has neither marker.
 * Open-editor menu rows are Desktop-only — redundant once already in the IDE.
 */
function isEmbeddedInDshIde() {
  try {
    return !!(window.__DSH_IDE_CANVAS__ || window.__DSH_IDE_THEME__);
  } catch {
    return false;
  }
}

/**
 * Same live workspace → focus-only (omit path); otherwise open that folder.
 * Page-half equality only — Host L2 has no folder memory; Peer/CLI decide.
 */
function launchBodyForPath(path) {
  const want = normalizeWorkspacePath(path);
  if (!want) return null;
  const live = normalizeWorkspacePath(window.__DSH_IDE__?.getWorkspace?.());
  if (live && pathsEqualLoose(live, want)) {
    // Intentional menu click: forceFocus so the IDE window is brought forward.
    return { app: APP_ID, focus: true };
  }
  return { app: APP_ID, path: want, focus: true };
}

function pathsEqualLoose(a, b) {
  const norm = (p) => p.replace(/[\\/]+$/, '').toLowerCase();
  return norm(a) === norm(b);
}

/**
 * Same handoff as open-in-app: one busy gate, JSON `{ app, path? }`, retryable notice.
 */
async function launchEditor(path, t, notify) {
  const body = launchBodyForPath(path);
  if (!body) {
    notify(t('failureNoDirectory'), false);
    return;
  }
  if (launchBusy) {
    notify(t('failureBusy'), false);
    return;
  }
  launchBusy = true;
  launchRevision += 1;
  launchStore.publish();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LAUNCH_TIMEOUT_MS);
  pendingControllers.add(controller);
  let failed = false;
  try {
    const response = await fetch(LAUNCH_ROUTE, {
      method: 'POST',
      credentials: 'same-origin',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      let code;
      let reason;
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed?.code === 'string') code = parsed.code;
        // Prefer `error` (L2 detail) when present; fall back to `message`.
        const detail = [parsed?.error, parsed?.message]
          .find((value) => typeof value === 'string' && value.trim().length > 0);
        if (detail) reason = detail.trim().slice(0, 200);
      } catch {
        if (text.trim()) reason = text.trim().slice(0, 200);
      }
      failed = true;
      notify(localizedFailure(t, response.status, code, reason), false, {
        label: t('retry'),
        run: () => launchEditor(path, t, notify),
        failureLabel: t('failure'),
      });
    }
  } catch (error) {
    failed = true;
    const reason = error?.name === 'AbortError'
      ? 'launch timed out'
      : String(error?.message ?? error).slice(0, 200);
    notify(reason ? t('failureWithReason', { reason }) : t('failureTransport'), false, {
      label: t('retry'),
      run: () => launchEditor(path, t, notify),
      failureLabel: t('failure'),
    });
  } finally {
    clearTimeout(timeout);
    pendingControllers.delete(controller);
    launchBusy = false;
    launchRevision += 1;
    launchStore.publish();
  }
  if (!failed) notify(t('menu'), true);
}

/** Colored laptop + orca mark — same brand as icon.svg / workbench dsh-whale.svg. */
function EditorMenuIcon() {
  return React.createElement('svg', {
    viewBox: '0 0 64 64', width: 16, height: 16, 'aria-hidden': true,
    focusable: false, fill: 'none', style: { display: 'block', flex: 'none' },
  },
    React.createElement('rect', { x: 6, y: 10, width: 40, height: 30, rx: 3.5, fill: '#3D5A80' }),
    React.createElement('rect', { x: 9, y: 13, width: 34, height: 22, rx: 1.5, fill: '#E8F1FF' }),
    React.createElement('path', {
      d: 'M14 18.5 L17.5 22 L14 25.5', stroke: '#4D6BFE', strokeWidth: 1.8,
      strokeLinecap: 'round', strokeLinejoin: 'round',
    }),
    React.createElement('path', {
      d: 'M22 18.5 L18.5 22 L22 25.5', stroke: '#4D6BFE', strokeWidth: 1.8,
      strokeLinecap: 'round', strokeLinejoin: 'round',
    }),
    React.createElement('path', {
      d: 'M25.5 27.5h6.5M25.5 30.5h10M25.5 33.5h8', stroke: '#6B8CFF', strokeWidth: 1.6,
      strokeLinecap: 'round',
    }),
    React.createElement('path', {
      d: 'M4 40.5 H48 C49.2 40.5 50 41.3 50 42.2 C50 43.3 49 44 47.6 44 H6.4 C5 44 4 43.3 4 42.2 C4 41.3 4.8 40.5 6 40.5 Z',
      fill: '#2F4566',
    }),
    React.createElement('path', {
      d: 'M38.2 28.5 C42.8 25.2 49.5 26.8 54.2 30.6 C56.4 32.4 57.8 35.1 58.2 38.1 C58.5 40.6 57.6 43.1 55.8 44.7 C53.2 47 49.4 47.6 46 46.4 C42.8 45.3 40.4 43 38.2 40.1 C36.5 37.8 35.4 35.1 35.8 32.2 C36.1 30.6 36.8 29.3 38.2 28.5 Z',
      fill: '#0B1220',
    }),
    React.createElement('path', {
      d: 'M41.2 38.8 C43.6 42.2 47.5 44.4 51.4 44.2 C53.6 44.1 55.4 43.1 56.4 41.4 C54.8 43.6 51.8 44.5 48.8 43.6 C45.8 42.6 43.5 40.6 41.8 38.2 C41.5 38.4 41.3 38.6 41.2 38.8 Z',
      fill: '#F5F8FF',
    }),
    React.createElement('path', {
      d: 'M45.6 32.2 C46.9 31.4 48.6 31.8 49.2 33.1 C49.7 34.2 49.1 35.5 47.9 35.9 C46.6 36.4 45.2 35.6 44.8 34.3 C44.5 33.3 44.9 32.6 45.6 32.2 Z',
      fill: '#F5F8FF',
    }),
    React.createElement('circle', { cx: 46.6, cy: 34.1, r: 1.15, fill: '#0B1220' }),
    React.createElement('path', {
      d: 'M50.2 29.8 C52.4 27.2 55.8 26.4 58.2 27.8 C55.6 28.2 53.2 29.6 51.4 31.8 C50.9 31 50.5 30.3 50.2 29.8 Z',
      fill: '#0B1220',
    }),
    React.createElement('path', {
      d: 'M35.6 34.6 C33.2 33.2 30.6 34.4 29.4 36.6 C31.4 35.8 33.6 36.2 35.2 37.6 C35.5 36.5 35.6 35.5 35.6 34.6 Z',
      fill: '#0B1220',
    }),
  );
}

/**
 * The one seam the IDE is allowed to touch on this side.
 *   compose / focus / setWorkspace / getWorkspace / runCommand
 *
 * setWorkspace projects workbench folders[0] as this window's workspace
 * identity (default session cwd / sidebar scope). It is not a path jail.
 *
 * Composer contract = ui-conversation ComposerContentEditable:
 *   data-composer-input + contenteditable (tests query `[data-composer-input]`).
 */
const COMPOSER_SELECTOR = '[data-composer-input][contenteditable="true"]';

function visibleComposer() {
  const node = document.querySelector(COMPOSER_SELECTOR);
  if (!node) return null;
  const element = node;
  if (element.offsetParent === null && element.getClientRects().length === 0) return null;
  return element;
}

function writeComposer(element, text) {
  if (!(element instanceof HTMLElement) || !element.isContentEditable) return false;
  element.focus();
  document.execCommand('insertText', false, text);
  element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
  return true;
}

function installBridge() {
  let workspacePath = null;
  const api = {
    compose(text) {
      const element = visibleComposer();
      if (!element) return false;
      return writeComposer(element, text);
    },
    focus() {
      const element = visibleComposer();
      element?.focus();
      return element !== null;
    },
    setWorkspace(path) {
      if (typeof path !== 'string' || path.length === 0) return false;
      if (workspacePath === path) return true;
      workspacePath = path;
      window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path } }));
      return true;
    },
    getWorkspace() {
      return workspacePath;
    },
    /** Human-UI only: ask the IDE workbench to run a command (`dsh-ide:command`). */
    runCommand(id, ...args) {
      if (typeof id !== 'string' || id.trim().length === 0) return false;
      window.dispatchEvent(new CustomEvent('dsh-ide:command', { detail: { id: id.trim(), args } }));
      return true;
    },
  };
  window.__DSH_IDE__ = Object.freeze(api);
  return () => {
    if (window.__DSH_IDE__ === api) delete window.__DSH_IDE__;
  };
}

window.__ModuleLoader__.load({
  id: 'dsh-ide',
  factory(require) {
    React = require('react');
    return {
      inject: ['slots', 'locale', 'contextMenus', 'sessions', 'workspaces'],
      apply(pluginCtx) {
        pluginCtx.effect(installBridge, 'dsh-ide: bridge');
        pluginCtx.effect(() => registerDictionaries(pluginCtx.locale), 'dsh-ide: locale');
        const t = pluginCtx.locale.bind(NS);
        const notify = (...args) => pluginCtx.contextMenus.notify(...args);
        const launchWithFeedback = path => launchEditor(path, t, notify);
        const workspacesList = pluginCtx.workspaces?.list;
        pluginCtx.effect(() => () => {
          for (const controller of pendingControllers) controller.abort();
          pendingControllers.clear();
        }, 'dsh-ide: abort pending launches');

        // Bind IDE folders[0] → Host Workspace registration (session default cwd).
        pluginCtx.effect(() => {
          const ensure = (path) => {
            const want = normalizeWorkspacePath(path);
            if (!want || typeof pluginCtx.workspaces?.create !== 'function') return;
            void pluginCtx.workspaces.create({ path: want }).catch((error) => {
              notify(t('failureWithReason', { reason: String(error?.message ?? error).slice(0, 120) }), false);
            });
          };
          const onWorkspace = (event) => {
            ensure(event?.detail?.path ?? window.__DSH_IDE__?.getWorkspace?.());
          };
          window.addEventListener('dsh-ide:workspace', onWorkspace);
          ensure(window.__DSH_IDE__?.getWorkspace?.());
          return () => window.removeEventListener('dsh-ide:workspace', onWorkspace);
        }, 'dsh-ide: ensure workspace for folders[0]');

        // Same as ui-open-in-app: list snapshot for menu visibility; live face at click.
        // Prefer the live IDE workspace when the session has no directory of its own.
        const resolveWorkspaceForSession = (sessionId, { live = false } = {}) => {
          let fromSession;
          if (live && sessionDirectory && pluginCtx.sessions) {
            fromSession = normalizeWorkspacePath(sessionDirectory(pluginCtx.sessions, sessionId));
          } else {
            fromSession = normalizeWorkspacePath(
              selectSessionDirectory(pluginCtx.sessions?.list?.getSnapshot?.(), sessionId),
            );
          }
          if (fromSession) return fromSession;
          const fromList = normalizeWorkspacePath(selectWorkspacePathForSession(workspacesList?.getSnapshot?.(), sessionId));
          if (fromList) return fromList;
          return normalizeWorkspacePath(window.__DSH_IDE__?.getWorkspace?.());
        };

        pluginCtx.effect(() => pluginCtx.slots.inject('contextMenu.icon', () => pluginCtx.slots.register({
          name: 'contextMenu.icon', key: 'dsh-ide.editor',
        }, EditorMenuIcon)), 'dsh-ide: menu icon');

        // Sole Desktop entry: 「编辑器」 in session / header More / workspace menus.
        // No header utility icon — that would duplicate this menu row.
        for (const target of ['session', 'sessionHeader']) {
          pluginCtx.effect(() => pluginCtx.contextMenus.register({
            id: 'dsh-ide.editor',
            target,
            order: 500,
            observe: () => [pluginCtx.locale, pluginCtx.sessions.list, workspacesList, launchStore]
              .filter(source => source && typeof source.subscribe === 'function'),
            resolve: ({ sessionId }) => {
              if (isEmbeddedInDshIde()) return [];
              const path = resolveWorkspaceForSession(sessionId);
              if (!path) return [];
              return [{
                id: 'open',
                label: launchBusy ? t('opening') : t('menu'),
                icon: { key: 'dsh-ide.editor' },
                failureLabel: t('failure'),
                separatorBefore: false,
                run: () => {
                  const launchedPath = resolveWorkspaceForSession(sessionId, { live: true });
                  return launchedPath ? launchWithFeedback(launchedPath) : notify(t('failureNoDirectory'), false);
                },
              }];
            },
          }), `dsh-ide: ${target} menu action`);
        }

        pluginCtx.effect(() => pluginCtx.contextMenus.register({
          id: 'dsh-ide.editor', target: 'workspace', order: 210,
          observe: () => [pluginCtx.locale, launchStore],
          resolve: ({ path: workspacePath }) => {
            if (isEmbeddedInDshIde()) return [];
            const path = normalizeWorkspacePath(workspacePath);
            if (!path) return [];
            return [{
              id: 'open',
              label: launchBusy ? t('opening') : t('menu'),
              icon: { key: 'dsh-ide.editor' },
              failureLabel: t('failure'),
              run: () => launchWithFeedback(path),
            }];
          },
        }), 'dsh-ide: Workspace menu action');
      },
    };
  },
});
})();
