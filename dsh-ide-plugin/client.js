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
let launchListeners;
let pendingControllers;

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

function launchStore() {
  if (launchListeners === undefined) {
    const listeners = new Set();
    let snapshot = launchRevision;
    launchListeners = {
      getSnapshot: () => snapshot,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      publish() {
        snapshot = launchRevision;
        for (const listener of [...listeners]) listener();
      },
    };
  }
  return launchListeners;
}

const EXTRA_DICTIONARIES = Object.freeze({
  ja: DICT.en, es: DICT.en, fr: DICT.en, de: DICT.en, ru: DICT.en, pt: DICT.en,
});

function launchController() {
  if (pendingControllers === undefined) {
    pendingControllers = new Set();
  }
  return pendingControllers;
}

function localizedFailure(t, status, code, reason) {
  if (status === 401 || status === 403 || code === 'forbidden') return t('failureForbidden');
  if (code === 'not-found' || code === 'bad-request' || code === 'unsupported-media-type'
    || code === 'payload-too-large' || status >= 400 && status < 500) return t('failureInvalidRequest');
  if (code === 'launch-failed' || status === 502) return t('failureLaunch');
  if (typeof reason === 'string' && reason.length > 0 && status >= 500) return t('failureWithReason', { reason });
  return t('failureTransport');
}

function registerDictionaries(locale) {
  return locale.register(NS, Object.freeze({ zh: DICT.zh, en: DICT.en, ...EXTRA_DICTIONARIES }));
}

function projectedString(values, key) {
  if (values === undefined || values === null) return undefined;
  const value = Reflect.get(values, key);
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Local fallback if the Host module table does not expose client/directories. */
function selectSessionDirectoryFallback(state, sessionId) {
  if (!state || !sessionId) return undefined;
  return projectedString(state.projectionsBySession?.[sessionId]?.values, 'workingDirectory')
    ?? projectedString(state.byId?.[sessionId]?.projectionValues, 'workingDirectory')
    ?? projectedString(state.byId?.[sessionId], 'cwd');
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

function normalizeWorkspacePath(path) {
  if (typeof path !== 'string') return undefined;
  const trimmed = path.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Same handoff as open-in-app: one busy gate, JSON `{ app, path }`, and a
 * localized, retryable failure notice. Every early failure uses the same path.
 */
async function launchEditor(path, t, notify) {
  if (!path) {
    notify(t('failureNoDirectory'), false);
    return;
  }
  if (launchBusy) {
    notify(t('failureBusy'), false);
    return;
  }
  launchBusy = true;
  launchRevision += 1;
  launchStore().publish();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LAUNCH_TIMEOUT_MS);
  launchController().add(controller);
  let failed = false;
  try {
    // Same-origin session auth like open-in-app (owner Peer). No custom UI header.
    const response = await fetch(LAUNCH_ROUTE, {
      method: 'POST',
      credentials: 'same-origin',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ app: APP_ID, path }),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      let code;
      let reason;
      try {
        const body = JSON.parse(text);
        if (typeof body?.code === 'string') code = body.code;
        if (typeof body?.message === 'string' && body.message.length > 0) reason = body.message.slice(0, 160);
        else if (typeof body?.error === 'string' && body.error.length > 0) reason = body.error.slice(0, 160);
      } catch {}
      failed = true;
      notify(localizedFailure(t, response.status, code, reason), false, {
        label: t('retry'),
        run: () => launchEditor(path, t, notify),
        failureLabel: t('failure'),
      });
    }
  } catch {
    failed = true;
    notify(t('failureTransport'), false, {
      label: t('retry'),
      run: () => launchEditor(path, t, notify),
      failureLabel: t('failure'),
    });
  } finally {
    clearTimeout(timeout);
    launchController().delete(controller);
    launchBusy = false;
    launchRevision += 1;
    launchStore().publish();
  }
  if (!failed) notify(t('menu'), true);
}

/** Colored laptop + orca mark — same brand as icon.svg / workbench dsh-whale.svg. */
function EditorMenuIcon() {
  return React.createElement('svg', {
    viewBox: '0 0 64 64', width: 16, height: 16, 'aria-hidden': true,
    focusable: false, fill: 'none', style: { display: 'block', flex: 'none' },
  },
    // Laptop shell
    React.createElement('rect', { x: 6, y: 10, width: 40, height: 30, rx: 3.5, fill: '#3D5A80' }),
    React.createElement('rect', { x: 9, y: 13, width: 34, height: 22, rx: 1.5, fill: '#E8F1FF' }),
    // Code glyphs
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
    // Orca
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
 *
 * It is a plain object on `window`, set once when the client half loads:
 *   compose(text)     -> drop text into the DSH composer (used by `dsh.send*`)
 *   focus()           -> put the caret in the composer
 *   setWorkspace(path)-> tell DSH which folder the IDE is showing
 *
 * No DOM is exposed, no URL is exposed, and nothing here holds a credential.
 */
const COMPOSER_SELECTOR = [
  '[data-dsh-composer] textarea',
  'textarea[data-dsh-composer]',
  '.dsh-composer textarea',
  'textarea[placeholder]',
  'textarea',
  '[contenteditable="true"][role="textbox"]',
  '[contenteditable="true"]',
].join(', ');

function visibleComposer() {
  const node = document.querySelector(COMPOSER_SELECTOR);
  if (!node) return null;
  const element = node;
  if (element.offsetParent === null && element.getClientRects().length === 0) return null;
  return element;
}

function writeComposer(element, text) {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    setter?.call(element, text);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (element instanceof HTMLElement && element.isContentEditable) {
    element.focus();
    document.execCommand('insertText', false, text);
    element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    return true;
  }
  return false;
}

function installBridge() {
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
      return typeof path === 'string' && path.length > 0;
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
    // Reuse official open-in-app directory helpers (same package inject).
    let selectSessionDirectory = selectSessionDirectoryFallback;
    let sessionDirectory;
    try {
      const directories = require('@deepseek-ai/dsh-api-session-controller/client/directories');
      if (typeof directories.selectSessionDirectory === 'function') {
        selectSessionDirectory = directories.selectSessionDirectory;
      }
      if (typeof directories.sessionDirectory === 'function') {
        sessionDirectory = directories.sessionDirectory;
      }
    } catch {
      // Module table may omit the subpath; fallback keeps the Editor usable.
    }
    return {
      inject: ['slots', 'locale', 'contextMenus', 'sessions', 'workspaces'],
      apply(pluginCtx) {
        pluginCtx.effect(installBridge, 'dsh-ide: bridge');
        pluginCtx.effect(() => registerDictionaries(pluginCtx.locale), 'dsh-ide: locale');
        const t = pluginCtx.locale.bind(NS);
        const launchState = launchStore();
        const notify = (...args) => pluginCtx.contextMenus.notify(...args);
        const launchWithFeedback = path => launchEditor(path, t, notify);
        const workspacesList = pluginCtx.workspaces?.list;
        pluginCtx.effect(() => () => {
          for (const controller of launchController()) controller.abort();
          launchController().clear();
        }, 'dsh-ide: abort pending launches');

        // Same as ui-open-in-app: list snapshot for menu visibility; live face at click.
        const resolveWorkspaceForSession = (sessionId, { live = false } = {}) => {
          let fromSession;
          if (live && sessionDirectory && pluginCtx.sessions) {
            fromSession = normalizeWorkspacePath(sessionDirectory(pluginCtx.sessions, sessionId));
          } else {
            const sessionsSnap = pluginCtx.sessions?.list?.getSnapshot?.();
            fromSession = normalizeWorkspacePath(selectSessionDirectory(sessionsSnap, sessionId));
          }
          if (fromSession) return fromSession;
          return normalizeWorkspacePath(selectWorkspacePathForSession(workspacesList?.getSnapshot?.(), sessionId));
        };

        pluginCtx.effect(() => pluginCtx.slots.inject('contextMenu.icon', () => pluginCtx.slots.register({
          name: 'contextMenu.icon', key: 'dsh-ide.editor',
        }, EditorMenuIcon)), 'dsh-ide: menu icon');

        // Keep the same open action beside the official "Open In" group on both
        // Session surfaces. Workspace keeps its own native-opening group.
        for (const target of ['session', 'sessionHeader']) {
          pluginCtx.effect(() => pluginCtx.contextMenus.register({
            id: 'dsh-ide.editor',
            target,
            order: 500,
            observe: () => [pluginCtx.locale, pluginCtx.sessions.list, workspacesList, launchState]
              .filter(source => source && typeof source.subscribe === 'function'),
            resolve: ({ sessionId }) => {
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
          observe: () => [pluginCtx.locale, launchState],
          resolve: ({ path: workspacePath }) => {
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
