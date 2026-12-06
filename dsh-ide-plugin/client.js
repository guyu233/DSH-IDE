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
// Catalog/meta truth stays in locale/*.json — regenerate via scripts/sync-client-locale.mjs.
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
    toolsToggle: '工作区工具',
    toolsToggleHide: '隐藏工作区工具',
    toolsMore: '更多工具',
    toolsEmpty: '暂无可用工具',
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
    toolsToggle: 'Workspace tools',
    toolsToggleHide: 'Hide workspace tools',
    toolsMore: 'More tools',
    toolsEmpty: 'No tools available',
  },
};

function localizedFailure(t, status, code, reason) {
  if (status === 401 || status === 403 || code === 'forbidden') return t('failureForbidden');
  if (code === 'not-found' || code === 'bad-request' || code === 'unsupported-media-type'
    || code === 'payload-too-large' || status >= 400 && status < 500) return t('failureInvalidRequest');
  if (code === 'launch-failed' || status === 502) return t('failureLaunch');
  if (typeof reason === 'string' && reason.length > 0 && status >= 500) return t('failureWithReason', { reason });
  return t('failureTransport');
}

function registerDictionaries(locale) {
  return locale.register(NS, Object.freeze({
    zh: DICT.zh,
    en: DICT.en,
    // Non-zh locales fall back to English until locale/*.json grows.
    ja: DICT.en, es: DICT.en, fr: DICT.en, de: DICT.en, ru: DICT.en, pt: DICT.en,
  }));
}

function projectedString(values, key) {
  if (values === undefined || values === null) return undefined;
  const value = Reflect.get(values, key);
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Local fallback if Host omits client/directories. */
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
 * Cursor Z3t-shaped body: same live workspace → focus-only (omit path);
 * otherwise open/focus that folder. Door still re-checks via ideFolders.
 */
function launchBodyForPath(path) {
  const want = normalizeWorkspacePath(path);
  if (!want) return null;
  const live = normalizeWorkspacePath(window.__DSH_IDE__?.getWorkspace?.());
  if (live && pathsEqualLoose(live, want)) {
    // Intentional menu click: forceFocus so Door brings the window forward.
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
        if (typeof parsed?.message === 'string' && parsed.message.length > 0) reason = parsed.message.slice(0, 160);
        else if (typeof parsed?.error === 'string' && parsed.error.length > 0) reason = parsed.error.slice(0, 160);
      } catch { }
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
 *   compose(text) / focus() / setWorkspace(path) / getWorkspace()
 *
 * setWorkspace projects workbench folders[0] as this window's workspace
 * identity (default session cwd / sidebar scope). It is not a path jail:
 * absolute @/read outside the folder stays allowed.
 *
 * alpha.4 composer is Lexical contenteditable (`data-composer-input`);
 * keep legacy textarea / data-dsh-composer as narrow fallbacks only.
 */
const COMPOSER_SELECTOR = [
  '[data-slot="conversation.composer.bar"] [data-composer-input][contenteditable="true"]',
  '[data-slot="conversation.composer"] [data-composer-input][contenteditable="true"]',
  '[data-composer-input][contenteditable="true"][role="textbox"]',
  '[data-dsh-composer] [data-composer-input][contenteditable="true"]',
  '[data-dsh-composer] textarea',
  'textarea[data-dsh-composer]',
  '.dsh-composer textarea',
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

function projectIdeWorkspaceAttr(path) {
  try {
    const root = document.documentElement;
    if (!root) return;
    if (typeof path === 'string' && path.length > 0) {
      root.dataset.dshIdeWorkspace = path;
    } else {
      delete root.dataset.dshIdeWorkspace;
    }
  } catch {
    // document may be unavailable during teardown
  }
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
      projectIdeWorkspaceAttr(path);
      window.dispatchEvent(new CustomEvent('dsh-ide:workspace', { detail: { path } }));
      return true;
    },
    getWorkspace() {
      return workspacePath;
    },
    /** Human-UI only: ask the IDE workbench to run a command. */
    runCommand(id, ...args) {
      if (typeof id !== 'string' || id.trim().length === 0) return false;
      window.dispatchEvent(new CustomEvent('dsh-ide:command', { detail: { id: id.trim(), args } }));
      return true;
    },
  };
  window.__DSH_IDE__ = Object.freeze(api);
  return () => {
    projectIdeWorkspaceAttr(null);
    if (window.__DSH_IDE__ === api) delete window.__DSH_IDE__;
  };
}

/** Guide kinds owned by Desktop chrome that IDE must not re-surface here. */
const HIDDEN_GUIDE_KINDS = new Set(['files', 'terminal', 'guide']);

function guideEntryKey(entry) {
  return `${entry.kind}:${entry.id}`;
}

function revealRightbarDock() {
  window.dispatchEvent(new CustomEvent('dsh-ide:reveal-rightbar'));
}

/**
 * Header tools menu: official DSH rightbar guide entries + plugin `guide.actions`.
 * No Cursor/VS Code command hardcoding — kinds come from `sidebarRightTabs`.
 */
function IdeToolsEntry({
  t, renderSlot, openGuide,
  useGuideEntries = (select) => select([]),
  useGuideActions = (select) => select(false),
  useShortcuts = (select) => select([]),
}) {
  const { useState, useEffect, useRef, useMemo, useCallback, createElement: h } = React;
  const createPortal = IdeToolsEntry.createPortal;
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const rootRef = useRef(null);
  const entries = useGuideEntries(list => list);
  const hasActions = useGuideActions(registered => registered);
  const shortcuts = useShortcuts(rows => rows);

  useEffect(() => {
    if (!open) {
      setMoreOpen(false);
      return undefined;
    }
    const onPointer = (event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-dsh-ide-tools-menu]')) return;
      setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const visible = useMemo(
    () => (Array.isArray(entries) ? entries : []).filter(entry => entry && !HIDDEN_GUIDE_KINDS.has(entry.kind)),
    [entries],
  );

  const pick = useCallback((kind) => {
    openGuide?.(kind);
    setOpen(false);
  }, [openGuide]);

  const shortcutFor = useCallback((kind) => {
    const row = shortcuts.find(entry => entry?.id === `${kind}.new` || entry?.id === kind || entry?.id === `sidebar.right.${kind}`);
    return row?.keys?.join?.('+') || row?.aria || undefined;
  }, [shortcuts]);

  const cubeIcon = h('svg', { width: 18, height: 18, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, 'aria-hidden': true },
    h('path', { d: 'M8 2.5l5 2.8v5.4L8 13.5 3 10.7V5.3z', strokeLinejoin: 'round' }),
    h('path', { d: 'M8 2.5v11M3 5.3l5 2.8 5-2.8', strokeLinejoin: 'round' }),
  );

  const menu = open ? h('div', {
    role: 'menu',
    'data-dsh-ide-tools-menu': '',
    style: {
      position: 'fixed',
      zIndex: 2147483646,
      width: 280,
      padding: 8,
      borderRadius: 12,
      border: '0.5px solid var(--dsw-alias-border-l3, rgba(0,0,0,.12))',
      background: 'var(--dsw-alias-bg-layer-1, #fff)',
      boxShadow: '0 8px 28px rgba(0,0,0,.18)',
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      ...(rootRef.current ? (() => {
        const r = rootRef.current.getBoundingClientRect();
        return { top: Math.round(r.bottom + 6), left: Math.max(12, Math.round(r.right - 280)) };
      })() : { top: 80, right: 24 }),
    },
  },
    visible.length === 0 && !hasActions
      ? h('div', { style: { padding: '12px 10px', fontSize: 13, color: 'var(--dsw-alias-label-tertiary, #999)' } }, t('toolsEmpty'))
      : null,
    ...visible.map(entry => {
      const Icon = entry.icon;
      const title = typeof entry.title === 'function' ? entry.title() : String(entry.title ?? entry.kind);
      const shortcut = shortcutFor(entry.kind);
      return h('button', {
        key: guideEntryKey(entry),
        type: 'button',
        role: 'menuitem',
        onClick: () => pick(entry.kind),
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          width: '100%',
          minHeight: 44,
          padding: '8px 10px',
          margin: 0,
          border: '0.5px solid var(--dsw-alias-border-l3, rgba(0,0,0,.10))',
          borderRadius: 10,
          background: 'var(--dsw-alias-bg-layer-1, #fff)',
          color: 'var(--dsw-alias-label-primary, #111)',
          cursor: 'pointer',
          textAlign: 'left',
        },
      },
        h('span', { style: { display: 'flex', width: 28, height: 28, alignItems: 'center', justifyContent: 'center', color: 'var(--dsw-alias-label-secondary, #666)' } },
          Icon ? h(Icon, { size: 18 }) : cubeIcon,
        ),
        h('span', { style: { flex: 1, fontSize: 14, lineHeight: 1.3 } }, title),
        shortcut ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary, #999)' } }, shortcut) : null,
      );
    }),
    hasActions && renderSlot ? h('div', {
      style: {
        marginTop: 4,
        paddingTop: 6,
        borderTop: '0.5px solid var(--dsw-alias-border-l3, rgba(0,0,0,.08))',
        position: 'relative',
      },
    },
      h('button', {
        type: 'button',
        role: 'menuitem',
        'aria-haspopup': 'menu',
        'aria-expanded': moreOpen ? 'true' : 'false',
        onClick: (event) => {
          event.stopPropagation();
          setMoreOpen(value => !value);
        },
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          minHeight: 36,
          padding: '6px 10px',
          margin: 0,
          border: 'none',
          borderRadius: 8,
          background: moreOpen ? 'var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06))' : 'transparent',
          color: 'var(--dsw-alias-label-primary, #111)',
          cursor: 'pointer',
          textAlign: 'left',
          fontSize: 13,
        },
      },
        h('span', { style: { display: 'flex' }, 'aria-hidden': true },
          h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'currentColor' },
            h('rect', { x: 2, y: 2, width: 5, height: 5, rx: 1 }),
            h('rect', { x: 9, y: 2, width: 5, height: 5, rx: 1 }),
            h('rect', { x: 2, y: 9, width: 5, height: 5, rx: 1 }),
            h('path', { d: 'M10.5 10.5h3v1h-3zm0 0v3h1v-3z' }),
          ),
        ),
        h('span', { style: { flex: 1 } }, t('toolsMore')),
        h('span', { 'aria-hidden': true }, '›'),
      ),
      moreOpen ? h('div', {
        role: 'menu',
        style: {
          marginTop: 4,
          padding: 4,
          borderRadius: 10,
          border: '0.5px solid var(--dsw-alias-border-l3, rgba(0,0,0,.12))',
          background: 'var(--dsw-alias-bg-layer-1, #fff)',
        },
      },
        renderSlot('sidebar.right.tab.guide.actions', {
          entries: [],
          region: 'rightbar',
          onOpen: (id) => {
            setOpen(false);
            setMoreOpen(false);
            // Panel plugins open themselves via inject; keep dismiss only.
            void id;
          },
          onPinnedChange: () => {},
          onDismiss: () => {
            setMoreOpen(false);
            setOpen(false);
          },
        }),
      ) : null,
    ) : null,
  ) : null;

  return h('div', {
    ref: rootRef,
    style: { position: 'relative', flex: 'none' },
    'data-dsh-ide-tools': '',
  },
    h('button', {
      type: 'button',
      'aria-expanded': open ? 'true' : 'false',
      'aria-haspopup': 'menu',
      'aria-label': open ? t('toolsToggleHide') : t('toolsToggle'),
      title: open ? t('toolsToggleHide') : t('toolsToggle'),
      onClick: () => setOpen(value => !value),
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 28,
        height: 28,
        margin: 0,
        padding: 0,
        border: 'none',
        borderRadius: 8,
        background: open ? 'var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06))' : 'transparent',
        color: 'var(--dsw-alias-label-secondary, #666)',
        cursor: 'pointer',
      },
    },
      h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': true },
        h('rect', { x: 2, y: 2, width: 5, height: 5, rx: 1.2 }),
        h('rect', { x: 9, y: 2, width: 5, height: 5, rx: 1.2 }),
        h('rect', { x: 2, y: 9, width: 5, height: 5, rx: 1.2 }),
        h('rect', { x: 9, y: 9, width: 5, height: 5, rx: 1.2 }),
      ),
    ),
    menu && createPortal ? createPortal(menu, document.body) : menu,
  );
}

window.__ModuleLoader__.load({
  id: 'dsh-ide',
  factory(require) {
    React = require('react');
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
        const notify = (...args) => pluginCtx.contextMenus.notify(...args);
        const launchWithFeedback = path => launchEditor(path, t, notify);
        const workspacesList = pluginCtx.workspaces?.list;
        pluginCtx.effect(() => () => {
          for (const controller of pendingControllers) controller.abort();
          pendingControllers.clear();
        }, 'dsh-ide: abort pending launches');

        // Bind IDE folders[0] → Host Workspace registration (session default cwd).
        // Idempotent create; failures stay soft so Desktop-shaped hosts still work.
        pluginCtx.effect(() => {
          const ensure = (path) => {
            const want = normalizeWorkspacePath(path);
            if (!want || typeof pluginCtx.workspaces?.create !== 'function') return;
            void pluginCtx.workspaces.create({ path: want }).catch(() => { });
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

        // Official rightbar guide list + plugin guide.actions (not Cursor command hardcoding).
        pluginCtx.inject(['sidebarRight', 'sidebarRightTabs', 'shortcuts', 'uiSession'], (scope) => {
          const { sidebarRight, sidebarRightTabs, shortcuts, uiSession } = scope;
          try {
            IdeToolsEntry.createPortal = require('react-dom').createPortal;
          } catch {
            IdeToolsEntry.createPortal = null;
          }
          // Do NOT re-declare `sidebar.right.tab.guide.actions` here — Host's
          // `sidebar.right.pane.tab` already owns that slot. Re-declare throws
          // "slot … is already declared" and breaks the Canvas host. Consume
          // the existing root slot via renderSlot / entriesOfSlot only.
          pluginCtx.effect(() => pluginCtx.slots.inject('conversation.session.header.utilities', () => pluginCtx.slots.register({
            name: 'conversation.session.header.utilities',
            id: 'dsh-ide-tools',
            order: -20,
            locale: NS,
            inject: () => ({
              openGuide: (kind) => {
                if (typeof kind !== 'string' || kind.length === 0) return;
                revealRightbarDock();
                const sessionId = uiSession?.adapter?.current?.getSnapshot?.()?.key;
                try {
                  if (sessionId && typeof sidebarRight.openTabIn === 'function') {
                    sidebarRight.openTabIn(sessionId, kind);
                  } else {
                    sidebarRight.openTab(kind);
                  }
                } catch (error) {
                  console.warn('[dsh-ide] openGuide failed', kind, error);
                }
              },
              hooks: {
                guideEntries: {
                  getSnapshot: () => {
                    const list = typeof sidebarRightTabs.guide === 'function' ? sidebarRightTabs.guide() : [];
                    return list.filter(entry => entry && !HIDDEN_GUIDE_KINDS.has(entry.kind));
                  },
                  subscribe: (listener) => sidebarRightTabs.subscribe(listener),
                },
                guideActions: {
                  getSnapshot: () => pluginCtx.slots.entriesOfSlot('sidebar.right.tab.guide.actions').length > 0,
                  subscribe: (listener) => pluginCtx.slots.subscribe('sidebar.right.tab.guide.actions', listener),
                },
                shortcuts: shortcuts.catalog,
              },
            }),
          }, IdeToolsEntry)), 'dsh-ide: rightbar tools menu');
        });

        for (const target of ['session', 'sessionHeader']) {
          pluginCtx.effect(() => pluginCtx.contextMenus.register({
            id: 'dsh-ide.editor',
            target,
            order: 500,
            observe: () => [pluginCtx.locale, pluginCtx.sessions.list, workspacesList, launchStore]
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
          observe: () => [pluginCtx.locale, launchStore],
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
