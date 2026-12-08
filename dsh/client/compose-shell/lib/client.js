window.__ModuleLoader__.load({id:`@deepseek-ai/dsh-client-ui-layout`,factory:require=>{var module={exports:{}};var exports=module.exports;var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// dsh/client/compose-shell/src/client/index.ts
var index_exports = {};
__export(index_exports, {
  ComposeShell: () => ComposeShell,
  LayoutController: () => LayoutController,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// dsh/client/ui-layout/src/client/stores.ts
var import_dsh_client_store = require("@deepseek-ai/dsh-client-store");

// dsh/client/ui-layout/src/client/columns.ts
var SIDEBAR_MIN = 264;
var SIDEBAR_MAX = 420;
var SIDEBAR_DEFAULT = 280;
var SIDEBAR_DRAWER_BREAKPOINT = 768;
var SIDEBAR_AUTO_COLLAPSE = 1024;
var RIGHTBAR_MIN = 300;
var RIGHTBAR_MAX_RATIO = 0.7;
var RIGHTBAR_DEFAULT_RATIO = 0.45;
function clampWidth(px, min, max) {
  return Math.min(max, Math.max(min, Math.round(px)));
}

// dsh/client/ui-layout/src/client/stores.ts
function createLayoutStore() {
  const handle = (0, import_dsh_client_store.defineStore)({
    init: () => ({
      panelInfo: { activePanelId: null },
      layoutInfo: {
        sidebar: SIDEBAR_DEFAULT,
        viewportWidth: window.innerWidth,
        narrowExpanded: false,
        rightbar: null,
        rightbarShown: false,
        rightbarTrack: false,
        rightbarFullscreen: false,
        rightbarInstant: false
      }
    }),
    actions: {
      selectPanel: (d, panelId) => {
        d.panelInfo.activePanelId = panelId;
        if (d.layoutInfo.viewportWidth < SIDEBAR_DRAWER_BREAKPOINT) d.layoutInfo.narrowExpanded = false;
      },
      retainMainPanels: (d, panelIds) => {
        if (d.panelInfo.activePanelId !== null && !panelIds.includes(d.panelInfo.activePanelId)) {
          d.panelInfo.activePanelId = null;
        }
      },
      setSidebar: (d, px) => {
        d.layoutInfo.rightbarInstant = false;
        d.layoutInfo.sidebar = clampWidth(px, SIDEBAR_MIN, SIDEBAR_MAX);
      },
      // Narrow toggles flip only the override: the width preference survives
      // untouched, so re-widening restores the pre-squeeze layout.
      toggleSidebar: (d) => {
        d.layoutInfo.rightbarInstant = false;
        if (d.layoutInfo.viewportWidth < SIDEBAR_AUTO_COLLAPSE) d.layoutInfo.narrowExpanded = !d.layoutInfo.narrowExpanded;
        else d.layoutInfo.sidebar = d.layoutInfo.sidebar === 0 ? SIDEBAR_DEFAULT : 0;
      },
      // Crossing the breakpoint in either direction drops the override: the
      // narrow default is auto-collapsed, the wide state is the preference.
      setViewportWidth: (d, width) => {
        if (d.layoutInfo.viewportWidth === width) return;
        d.layoutInfo.rightbarInstant = false;
        if (d.layoutInfo.viewportWidth < SIDEBAR_AUTO_COLLAPSE !== width < SIDEBAR_AUTO_COLLAPSE || d.layoutInfo.viewportWidth < SIDEBAR_DRAWER_BREAKPOINT !== width < SIDEBAR_DRAWER_BREAKPOINT) {
          d.layoutInfo.narrowExpanded = false;
        }
        d.layoutInfo.viewportWidth = width;
      },
      setRightbar: (d, px) => {
        d.layoutInfo.rightbarInstant = false;
        d.layoutInfo.rightbar = clampWidth(px, RIGHTBAR_MIN, Math.max(RIGHTBAR_MIN, d.layoutInfo.viewportWidth * RIGHTBAR_MAX_RATIO));
      },
      openRightbar: (d, track, fullscreen) => {
        if (!d.layoutInfo.rightbarShown || d.layoutInfo.rightbarTrack !== track || d.layoutInfo.rightbarFullscreen !== fullscreen) {
          d.layoutInfo.rightbarInstant = d.layoutInfo.rightbarFullscreen && !fullscreen;
        }
        if (!d.layoutInfo.rightbarShown && d.layoutInfo.viewportWidth < SIDEBAR_AUTO_COLLAPSE) d.layoutInfo.narrowExpanded = false;
        d.layoutInfo.rightbar ??= Math.max(RIGHTBAR_MIN, Math.round(d.layoutInfo.viewportWidth * RIGHTBAR_DEFAULT_RATIO));
        d.layoutInfo.rightbarShown = true;
        d.layoutInfo.rightbarTrack = track;
        d.layoutInfo.rightbarFullscreen = fullscreen;
      },
      closeRightbar: (d) => {
        if (d.layoutInfo.rightbarShown) d.layoutInfo.rightbarInstant = d.layoutInfo.rightbarFullscreen;
        d.layoutInfo.rightbarShown = false;
        d.layoutInfo.rightbarTrack = false;
        d.layoutInfo.rightbarFullscreen = false;
      }
    }
  });
  return handle;
}

// dsh/client/ui-layout/src/client/service.ts
var LayoutController = class {
  /**
   * @param panels - actions of the instance shared with the root entry.
   * @param hasMainPanel - checks the live main-slot registry for a panel id.
   * @param panelInfo - root store's shared central-panel selection source.
   */
  constructor(panels, hasMainPanel, panelInfo) {
    this.panels = panels;
    this.hasMainPanel = hasMainPanel;
    this.panelInfo = panelInfo;
  }
  navigation = new AbortController();
  /** Select a global panel or return to the Conversation. */
  selectPanel(panelId) {
    if (panelId !== null && !this.hasMainPanel(panelId)) {
      throw new Error(`layout.selectPanel: main panel "${panelId}" is not registered`);
    }
    this.navigation.abort();
    this.panels.selectPanel(panelId);
  }
  /** @returns the new pending navigation's cancellation signal. */
  beginNavigation() {
    this.navigation.abort();
    this.navigation = new AbortController();
    return this.navigation.signal;
  }
  /** Invalidate pending navigations when the layout owner is unloaded. */
  dispose() {
    this.navigation.abort();
  }
  /** Toggle the sidebar panel (closed ⟷ contract default width). */
  toggleSidebar() {
    this.panels.toggleSidebar();
  }
  /** Report the right panel's track and fullscreen presentation. */
  openRightbar(track, fullscreen) {
    this.panels.openRightbar(track, fullscreen);
  }
  /** Report the right panel as hidden: no track, no handle. */
  closeRightbar() {
    this.panels.closeRightbar();
  }
};

// dsh/client/ui-layout/src/client/theme-presenter.ts
var DARK_ATTRIBUTE = "data-ds-dark-theme";
var THEME_SOURCE_ATTRIBUTE = "data-ds-theme-source";
var CONTENT_FONT_SIZE_VARIABLE = "--dsh-content-font-size";
var FONT_SIZE_VARIABLES = {
  text: CONTENT_FONT_SIZE_VARIABLE,
  code: "--dsh-code-font-size",
  terminal: "--dsh-terminal-font-size"
};
var FONT_FAMILY_VARIABLES = {
  text: "--dsh-font-family-text",
  code: "--dsh-font-family-code",
  terminal: "--dsh-font-family-terminal"
};
function ideThemeBridge() {
  try {
    const bridge = globalThis.__DSH_IDE_THEME__;
    if (!bridge || typeof bridge.getRoots !== "function") return void 0;
    return bridge;
  } catch {
    return void 0;
  }
}
function ideThemeRoots() {
  const roots = ideThemeBridge()?.getRoots?.();
  if (!Array.isArray(roots) || roots.length === 0) return void 0;
  return roots.filter((node) => node instanceof HTMLElement);
}
function resolvePaletteScheme(snapshot, ideMode) {
  if (ideMode && snapshot.preference === "system") {
    const scheme = ideThemeBridge()?.getColorScheme?.();
    if (scheme === "light" || scheme === "dark") return scheme;
  }
  return snapshot.active.colorScheme;
}
var ThemePresenter = class {
  /** Token names this presenter wrote in the last apply (its retraction set). */
  appliedTokens = [];
  /** Hosts that received the last apply (IDE roots or `[document.body]`). */
  appliedHosts = [];
  /** Whether the last apply used IDE theme roots (no body/html palette writes). */
  appliedIdeMode = false;
  /** The single metadata node this presenter inserts and removes. */
  themeColorMeta;
  styleObserver;
  /** Create the presenter-owned metadata node before the first snapshot arrives. */
  constructor() {
    this.themeColorMeta = document.createElement("meta");
    this.themeColorMeta.name = "theme-color";
  }
  /** Observe stylesheet installation and replacement after theme initialization. */
  start() {
    if (this.styleObserver !== void 0) return;
    this.styleObserver = new MutationObserver((changes) => {
      const isStyle = (node) => node.nodeName === "STYLE";
      if (changes.some((change) => isStyle(change.target) || change.target.parentNode?.nodeName === "STYLE" || [...change.addedNodes, ...change.removedNodes].some(isStyle))) this.refreshThemeColor();
    });
    this.styleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
  }
  /**
   * Project a snapshot onto palette hosts. IDE bridge present → theme roots only.
   * Otherwise Desktop: `documentElement` + `document.body`.
   */
  apply(snapshot) {
    const ideRoots = ideThemeRoots();
    const ideMode = ideRoots !== void 0 && ideRoots.length > 0;
    const scheme = resolvePaletteScheme(snapshot, ideMode);
    const source = snapshot.preference === "system" ? "system" : scheme;
    const hosts = ideMode ? ideRoots : [document.body];
    this.retractPalette();
    if (!ideMode) {
      document.documentElement.style.colorScheme = scheme;
      document.documentElement.setAttribute(THEME_SOURCE_ATTRIBUTE, source);
    }
    for (const host of hosts) {
      host.style.colorScheme = scheme;
      host.setAttribute(THEME_SOURCE_ATTRIBUTE, source);
      if (scheme === "dark") host.setAttribute(DARK_ATTRIBUTE, "");
      else host.removeAttribute(DARK_ATTRIBUTE);
      for (const [role, name] of Object.entries(FONT_SIZE_VARIABLES)) {
        host.style.setProperty(name, `${snapshot.fontSizes[role]}px`);
      }
      for (const [kind, name] of Object.entries(FONT_FAMILY_VARIABLES)) {
        const list = snapshot.fontFamilies[kind];
        if (list === "") host.style.removeProperty(name);
        else host.style.setProperty(name, list);
      }
      for (const [name, value] of Object.entries(snapshot.active.tokens)) {
        host.style.setProperty(name, value);
      }
    }
    this.appliedTokens = Object.keys(snapshot.active.tokens);
    this.appliedHosts = hosts;
    this.appliedIdeMode = ideMode;
    this.refreshThemeColor();
  }
  refreshThemeColor() {
    const sample = this.appliedHosts[0] ?? document.body;
    this.themeColorMeta.content = getComputedStyle(sample).backgroundColor;
    if (!this.themeColorMeta.isConnected) document.head.append(this.themeColorMeta);
  }
  retractPalette() {
    for (const host of this.appliedHosts) {
      host.style.removeProperty("color-scheme");
      host.removeAttribute(THEME_SOURCE_ATTRIBUTE);
      host.removeAttribute(DARK_ATTRIBUTE);
      for (const name of Object.values(FONT_SIZE_VARIABLES)) host.style.removeProperty(name);
      for (const name of Object.values(FONT_FAMILY_VARIABLES)) host.style.removeProperty(name);
      for (const name of this.appliedTokens) host.style.removeProperty(name);
    }
    this.appliedTokens = [];
    this.appliedHosts = [];
  }
  /**
   * Retract palette writes and the owned metadata node.
   */
  dispose() {
    this.styleObserver?.disconnect();
    this.styleObserver = void 0;
    const wasIde = this.appliedIdeMode;
    this.retractPalette();
    if (!wasIde) {
      document.documentElement.style.removeProperty("color-scheme");
      document.documentElement.removeAttribute(THEME_SOURCE_ATTRIBUTE);
      document.body.removeAttribute(DARK_ATTRIBUTE);
      for (const name of Object.values(FONT_SIZE_VARIABLES)) document.body.style.removeProperty(name);
      for (const name of Object.values(FONT_FAMILY_VARIABLES)) document.body.style.removeProperty(name);
    }
    this.appliedIdeMode = false;
    this.themeColorMeta.remove();
  }
};

// dsh/client/ui-layout/src/client/shortcut-locales.ts
var zh = { toggle: "\u5C55\u5F00\uFF0F\u6536\u8D77\u5DE6\u4FA7\u680F" };
var en = { toggle: "Toggle left sidebar" };
var ja = {
  "toggle": "\u5DE6\u30B5\u30A4\u30C9\u30D0\u30FC\u3092\u5207\u308A\u66FF\u3048"
};
var es = { toggle: "Alternar barra lateral izquierda" };
var fr = { toggle: "Basculer la barre lat\xE9rale gauche" };
var de = { toggle: "Linke Seitenleiste umschalten" };
var ru = { toggle: "\u041F\u0435\u0440\u0435\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u043B\u0435\u0432\u0443\u044E \u0431\u043E\u043A\u043E\u0432\u0443\u044E \u043F\u0430\u043D\u0435\u043B\u044C" };
var pt = { toggle: "Alternar barra lateral esquerda" };

// dsh/client/compose-shell/src/client/ComposeShell.tsx
var import_react = require("react");
var import_react_dom = require("react-dom");
var import_jsx_runtime = require("react/jsx-runtime");
var DSH_CANVAS_GLOBAL = "__DSH_IDE_CANVAS__";
var DSH_BLOCKS_GLOBAL = "__DSH_IDE_BLOCKS__";
function publishBlocks(scopes) {
  const bridge = globalThis[DSH_BLOCKS_GLOBAL];
  if (!bridge || typeof bridge.setNames !== "function") {
    return;
  }
  const names = /* @__PURE__ */ new Set();
  for (const scope of scopes) {
    if (!scope) {
      continue;
    }
    for (const element of scope.querySelectorAll("[data-slot]")) {
      const slot = element.getAttribute("data-slot");
      if (slot) {
        names.add(slot);
      }
    }
  }
  bridge.setNames([...names]);
}
function getBridge() {
  const value = globalThis[DSH_CANVAS_GLOBAL];
  if (value && typeof value === "object" && "subscribe" in value) {
    return value;
  }
  return void 0;
}
function whenCanvasBridge(onReady) {
  const existing = getBridge();
  if (existing) {
    onReady(existing);
    return () => {
    };
  }
  const g = globalThis;
  let current = g[DSH_CANVAS_GLOBAL];
  let disposed = false;
  const descriptor = Object.getOwnPropertyDescriptor(g, DSH_CANVAS_GLOBAL);
  const restore = () => {
    try {
      if (descriptor) {
        Object.defineProperty(g, DSH_CANVAS_GLOBAL, descriptor);
      } else {
        delete g[DSH_CANVAS_GLOBAL];
        if (current !== void 0) {
          g[DSH_CANVAS_GLOBAL] = current;
        }
      }
    } catch {
    }
  };
  const notify = () => {
    if (disposed) {
      return;
    }
    const bridge = getBridge();
    if (!bridge) {
      return;
    }
    disposed = true;
    restore();
    onReady(bridge);
  };
  try {
    Object.defineProperty(g, DSH_CANVAS_GLOBAL, {
      configurable: true,
      enumerable: true,
      get: () => current,
      set: (value) => {
        current = value;
        notify();
      }
    });
  } catch {
    return () => {
    };
  }
  return () => {
    disposed = true;
    restore();
  };
}
function useIdeCanvas(kind) {
  const [target, setTarget] = (0, import_react.useState)(() => getBridge()?.[kind] ?? null);
  (0, import_react.useEffect)(() => {
    let unsubscribe;
    let stopWatch;
    const attach = (bridge) => {
      setTarget(bridge[kind] ?? null);
      if (unsubscribe === void 0) {
        unsubscribe = bridge.subscribe(() => setTarget(bridge[kind] ?? null));
      }
    };
    stopWatch = whenCanvasBridge(attach);
    return () => {
      stopWatch?.();
      unsubscribe?.();
    };
  }, [kind]);
  return target;
}
function useCanvasWidth(el, fallback) {
  const [width, setWidth] = (0, import_react.useState)(fallback);
  const lastWidth = (0, import_react.useRef)(0);
  (0, import_react.useLayoutEffect)(() => {
    if (!el) {
      lastWidth.current = fallback;
      setWidth(fallback);
      return;
    }
    const publish = (next) => {
      lastWidth.current = next;
      setWidth(next);
    };
    let timer;
    const schedule = (next) => {
      if (next <= 0) {
        if (timer !== void 0) {
          window.clearTimeout(timer);
          timer = void 0;
        }
        lastWidth.current = 0;
        setWidth(0);
        return;
      }
      if (Math.abs(next - lastWidth.current) < 1 && timer === void 0) {
        return;
      }
      if (timer !== void 0) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = void 0;
        publish(next);
      }, 80);
    };
    const initial = el.clientWidth;
    if (initial > 0) {
      lastWidth.current = initial;
      setWidth(initial);
    } else {
      lastWidth.current = 0;
      setWidth(0);
    }
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(-1);
      if (entry !== void 0) {
        schedule(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => {
      if (timer !== void 0) {
        window.clearTimeout(timer);
      }
      observer.disconnect();
    };
  }, [el, fallback]);
  return width;
}
var canvasFillStyle = {
  width: "100%",
  height: "100%",
  minWidth: 0,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "stretch",
  overflow: "hidden",
  boxSizing: "border-box"
};
function MainPanel(props) {
  const panelId = props.usePanelInfo((info) => info.activePanelId);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dsh-compose-main": "", style: canvasFillStyle, children: props.renderSlot("main", {}, { entryKey: panelId ?? "conversation" }) });
}
function ComposeShell(props) {
  const { renderSlot, usePanelInfo, actions } = props;
  const sidebarTarget = useIdeCanvas("sidebar");
  const mainTarget = useIdeCanvas("main");
  const rightbarTarget = useIdeCanvas("rightbar");
  const mainWidth = useCanvasWidth(mainTarget, 0);
  const measuredSidebarWidth = useCanvasWidth(sidebarTarget, -1);
  const rightbarWidth = useCanvasWidth(rightbarTarget, 0);
  const sidebarWidth = measuredSidebarWidth > 0 ? measuredSidebarWidth : 280;
  const viewportWidth = Math.max(mainWidth > 0 ? mainWidth : 320, 320);
  const published = (0, import_react.useRef)({ viewport: -1, sidebar: -1 });
  (0, import_react.useEffect)(() => {
    if (published.current.viewport !== viewportWidth) {
      published.current.viewport = viewportWidth;
      actions.setViewportWidth(viewportWidth);
    }
    if (published.current.sidebar !== sidebarWidth) {
      published.current.sidebar = sidebarWidth;
      actions.setSidebar(Math.max(sidebarWidth, 200));
    }
  }, [actions, sidebarWidth, viewportWidth]);
  const sidebarOwner = (0, import_react.useMemo)(
    () => ({ collapsed: false, width: void 0, drawer: false, animating: false }),
    []
  );
  const rightbarOwner = (0, import_react.useMemo)(
    () => ({
      width: rightbarTarget ? Math.max(rightbarWidth, 320) : 0,
      viewportWidth: Math.max(viewportWidth, 1200),
      canShow: !!rightbarTarget
    }),
    [rightbarTarget, rightbarWidth, viewportWidth]
  );
  const sidebar = (0, import_react.useMemo)(
    () => renderSlot("sidebar", sidebarOwner),
    [renderSlot, sidebarOwner]
  );
  const main = (0, import_react.useMemo)(
    () => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MainPanel, { usePanelInfo, renderSlot }),
    [usePanelInfo, renderSlot]
  );
  const rightbar = (0, import_react.useMemo)(
    () => renderSlot("rightbar", rightbarOwner),
    [renderSlot, rightbarOwner]
  );
  const leading = (0, import_react.useMemo)(() => renderSlot("shell.leading", {}), [renderSlot]);
  const bottom = (0, import_react.useMemo)(() => renderSlot("shell.bottom", {}), [renderSlot]);
  const overlays = (0, import_react.useMemo)(() => renderSlot("shell.overlay", {}), [renderSlot]);
  const mainSlotStyle = (0, import_react.useMemo)(() => ({ ...canvasFillStyle, position: "relative" }), []);
  const parkStyle = {
    position: "fixed",
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    overflow: "hidden",
    visibility: "hidden",
    pointerEvents: "none",
    zIndex: -1
  };
  const parkRef = (0, import_react.useRef)(null);
  (0, import_react.useLayoutEffect)(() => {
    const scopes = [sidebarTarget, mainTarget, rightbarTarget, parkRef.current];
    const publish = () => {
      publishBlocks(scopes);
    };
    publish();
    if (typeof MutationObserver === "undefined") {
      return;
    }
    const observer = new MutationObserver(publish);
    for (const scope of scopes) {
      if (scope) {
        observer.observe(scope, { childList: true, subtree: true });
      }
    }
    return () => {
      observer.disconnect();
    };
  }, [sidebarTarget, mainTarget, rightbarTarget]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    sidebarTarget ? (0, import_react_dom.createPortal)(
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dsh-canvas-slot": "sidebar", "data-slot": "sidebar", style: canvasFillStyle, children: sidebar }),
      sidebarTarget
    ) : null,
    mainTarget ? (0, import_react_dom.createPortal)(
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "div",
        {
          "data-dsh-canvas-slot": "main",
          "data-slot": "main",
          style: mainSlotStyle,
          onPointerOverCapture: (event) => {
            const trigger = event.target?.closest("[data-sidebar-right-expand]");
            if (trigger === null || trigger === void 0) {
              return;
            }
            const label = "Open conversation sidebar";
            if (trigger.getAttribute("aria-label") !== label) {
              trigger.setAttribute("aria-label", label);
              trigger.setAttribute("title", label);
            }
          },
          onClickCapture: (event) => {
            const trigger = event.target?.closest("[data-sidebar-right-expand]");
            if (trigger === null || trigger === void 0) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            window.dispatchEvent(new CustomEvent("dsh-ide:toggle-sidebar-panel"));
          },
          children: main
        }
      ),
      mainTarget
    ) : null,
    rightbarTarget ? (0, import_react_dom.createPortal)(
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dsh-canvas-slot": "rightbar", "data-slot": "rightbar", style: canvasFillStyle, children: rightbar }),
      rightbarTarget
    ) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { ref: parkRef, "data-dsh-compose-shell": "", "data-dsh-compose-park": "", style: parkStyle, children: [
      !sidebarTarget ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dsh-canvas-slot": "sidebar-park", children: sidebar }) : null,
      !mainTarget ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dsh-canvas-slot": "main-park", children: main }) : null,
      !rightbarTarget ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-dsh-canvas-slot": "rightbar-park", children: rightbar }) : null,
      leading,
      bottom,
      overlays
    ] })
  ] });
}

// dsh/client/compose-shell/src/client/index.ts
var inject = ["slots", "theme", "locale", "shortcuts"];
function apply(ctx) {
  ctx.effect(() => ctx.locale.register("shortcuts.layout", { zh, en, ja, es, fr, de, ru, pt }), "compose-shell: command labels");
  const t = ctx.locale.bind("shortcuts.layout");
  ctx.effect(() => {
    const query = typeof matchMedia === "function" ? matchMedia("(device-posture: folded) and (orientation: landscape)") : void 0;
    const foldedLandscape = {
      getSnapshot: () => query?.matches ?? false,
      subscribe: (listener) => {
        query?.addEventListener("change", listener);
        return () => {
          query?.removeEventListener("change", listener);
        };
      }
    };
    const handle = createLayoutStore();
    const instance = handle.create();
    const store = { ...handle, create: () => instance };
    const retainMainPanels = () => {
      instance.actions.retainMainPanels(ctx.slots.entries("main").flatMap((entry) => entry.options.key === void 0 ? [] : [entry.options.key]));
    };
    const panelInfo = {
      getSnapshot: () => instance.getSnapshot().panelInfo,
      subscribe: (listener) => instance.subscribe(listener)
    };
    const layout = new LayoutController(
      instance.actions,
      (id) => ctx.slots.entries("main").some((entry) => entry.options.key === id),
      panelInfo
    );
    const disposePanelInfo = ctx.slots.provideRoot({ hooks: { panelInfo: layout.panelInfo } });
    const disposeService = ctx.reflect.provide("layout", layout);
    const disposeRegistration = ctx.slots.register({
      name: "root",
      locale: "common",
      children: {
        "sidebar": { kind: "single", scope: "root" },
        "main": { kind: "keyed", scope: "root" },
        "rightbar": { kind: "single", scope: "root" },
        "shell.bottom": { kind: "single", scope: "root" },
        "shell.overlay": { kind: "list", scope: "root" },
        "shell.leading": { kind: "single", scope: "root" }
      },
      store,
      inject: () => ({ hooks: { foldedLandscape } })
    }, ComposeShell);
    const disposeShortcut = ctx.shortcuts.register({
      id: "sidebar.left.toggle",
      label: () => t("toggle"),
      aliases: ["sidebar", "toggle left sidebar"],
      defaults: {
        "desktop:macos": { code: "KeyB", modifiers: ["primary"] },
        "desktop:windows": { code: "KeyB", modifiers: ["primary"] },
        "desktop:linux": { code: "KeyB", modifiers: ["primary"] },
        "web:macos": { code: "KeyB", modifiers: ["primary", "alt"] },
        "web:windows": { code: "KeyB", modifiers: ["primary", "alt"] }
      },
      regions: ["page", "editable"],
      modals: ["sidebar"],
      resolve: ({ modal }) => modal !== null && modal !== "sidebar" ? { status: "pass" } : { status: "handled", run: () => {
        layout.toggleSidebar();
      } }
    });
    const disposePanels = ctx.slots.subscribe("main", retainMainPanels);
    retainMainPanels();
    return () => {
      disposeShortcut();
      layout.dispose();
      disposePanels();
      disposeRegistration();
      disposePanelInfo();
      void disposeService();
    };
  }, "compose-shell: service + root registration");
  ctx.effect(() => {
    const presenter = new ThemePresenter();
    presenter.start();
    const paint = (snapshot = ctx.theme.getTheme()) => {
      presenter.apply(snapshot);
      const preference = snapshot.preference === "light" || snapshot.preference === "dark" || snapshot.preference === "system" ? snapshot.preference : snapshot.active.colorScheme;
      try {
        globalThis.__DSH_IDE_THEME__?.applyHostPreference?.(preference);
      } catch {
      }
    };
    paint();
    const offTheme = ctx.on("theme/change", paint);
    const bridge = globalThis.__DSH_IDE_THEME__;
    const offRoots = bridge?.subscribe?.(() => {
      paint();
    });
    return () => {
      offTheme();
      offRoots?.();
      presenter.dispose();
    };
  }, "compose-shell: theme presenter");
}
if(module.exports.apply===undefined&&typeof exports.apply==="function"){module.exports=exports}return module.exports},meta:()=>({stylesheets:{}})});