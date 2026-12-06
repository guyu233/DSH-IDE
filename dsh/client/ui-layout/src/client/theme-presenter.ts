/**
 * Theme DOM applier: projects the resolved ThemeSnapshot onto palette hosts.
 *
 * Desktop (no IDE bridge): writes `html { color-scheme }`,
 * `body[data-ds-dark-theme]` + token/font CSS variables on `document.body`.
 *
 * DSH-IDE (`globalThis.__DSH_IDE_THEME__` with roots): writes **only** those
 * theme hosts — never `document.body` / workbench chrome. Shell CSS is already
 * rewritten onto `[data-dsh-shell="native"]` / canvas hosts.
 */
import type { FontRole, ThemeSnapshot } from '@deepseek-ai/dsh-client-ui-theme/client'

/** Attribute selecting the dark base palette in the token stylesheets. */
export const DARK_ATTRIBUTE = 'data-ds-dark-theme'

/**
 * Attribute publishing the theme source (`light`, `dark`, or `system`) for
 * host shells that mirror it into the native theme.
 */
export const THEME_SOURCE_ATTRIBUTE = 'data-ds-theme-source'

/** Variable carrying the user's content font size in px. */
export const CONTENT_FONT_SIZE_VARIABLE = '--dsh-content-font-size'

/** Variables carrying the user's font sizes in px by role. */
const FONT_SIZE_VARIABLES = {
  text: CONTENT_FONT_SIZE_VARIABLE,
  code: '--dsh-code-font-size',
  terminal: '--dsh-terminal-font-size',
} as const satisfies Record<FontRole, string>

/** Variables carrying the user's normalized font lists; absent selects the built-in stack. */
const FONT_FAMILY_VARIABLES = {
  text: '--dsh-font-family-text',
  code: '--dsh-font-family-code',
  terminal: '--dsh-font-family-terminal',
} as const satisfies Record<FontRole, string>

type ThemeBridge = {
  getRoots(): readonly HTMLElement[]
  getColorScheme?(): 'light' | 'dark'
}

function ideThemeBridge(): ThemeBridge | undefined {
  try {
    const bridge = (globalThis as { __DSH_IDE_THEME__?: ThemeBridge }).__DSH_IDE_THEME__
    if (!bridge || typeof bridge.getRoots !== 'function') return undefined
    return bridge
  } catch {
    return undefined
  }
}

function ideThemeRoots(): HTMLElement[] | undefined {
  const roots = ideThemeBridge()?.getRoots?.()
  if (!Array.isArray(roots) || roots.length === 0) return undefined
  return roots.filter((node): node is HTMLElement => node instanceof HTMLElement)
}

/**
 * Host `system` must follow the IDE workbench, not OS matchMedia — otherwise
 * light frosted panels paint over a dark AuxBar.
 */
function resolvePaletteScheme(snapshot: ThemeSnapshot, ideMode: boolean): 'light' | 'dark' {
  if (ideMode && snapshot.preference === 'system') {
    const scheme = ideThemeBridge()?.getColorScheme?.()
    if (scheme === 'light' || scheme === 'dark') return scheme
  }
  return snapshot.active.colorScheme
}

/** Applies theme snapshots to palette hosts; one instance per plugin fiber. */
export class ThemePresenter {
  /** Token names this presenter wrote in the last apply (its retraction set). */
  private appliedTokens: string[] = []
  /** Hosts that received the last apply (IDE roots or `[document.body]`). */
  private appliedHosts: HTMLElement[] = []
  /** Whether the last apply used IDE theme roots (no body/html palette writes). */
  private appliedIdeMode = false
  /** The single metadata node this presenter inserts and removes. */
  private readonly themeColorMeta: HTMLMetaElement
  private styleObserver: MutationObserver | undefined

  /** Create the presenter-owned metadata node before the first snapshot arrives. */
  constructor() {
    this.themeColorMeta = document.createElement('meta')
    this.themeColorMeta.name = 'theme-color'
  }

  /** Observe stylesheet installation and replacement after theme initialization. */
  start(): void {
    if (this.styleObserver !== undefined) return
    this.styleObserver = new MutationObserver((changes) => {
      const isStyle = (node: Node): boolean => node.nodeName === 'STYLE'
      if (changes.some(change => isStyle(change.target) || change.target.parentNode?.nodeName === 'STYLE'
        || [...change.addedNodes, ...change.removedNodes].some(isStyle))) this.refreshThemeColor()
    })
    this.styleObserver.observe(document.head, { childList: true, subtree: true, characterData: true })
  }

  /**
   * Project a snapshot onto palette hosts. IDE bridge present → theme roots only.
   * Otherwise Desktop: `documentElement` + `document.body`.
   */
  apply(snapshot: ThemeSnapshot): void {
    const ideRoots = ideThemeRoots()
    const ideMode = ideRoots !== undefined && ideRoots.length > 0
    const scheme = resolvePaletteScheme(snapshot, ideMode)
    const source = snapshot.preference === 'system' ? 'system' : scheme
    const hosts = ideMode ? ideRoots! : [document.body]

    this.retractPalette()

    if (!ideMode) {
      document.documentElement.style.colorScheme = scheme
      document.documentElement.setAttribute(THEME_SOURCE_ATTRIBUTE, source)
    }

    for (const host of hosts) {
      host.style.colorScheme = scheme
      host.setAttribute(THEME_SOURCE_ATTRIBUTE, source)
      if (scheme === 'dark') host.setAttribute(DARK_ATTRIBUTE, '')
      else host.removeAttribute(DARK_ATTRIBUTE)
      for (const [role, name] of Object.entries(FONT_SIZE_VARIABLES)) {
        host.style.setProperty(name, `${snapshot.fontSizes[role as FontRole]}px`)
      }
      for (const [kind, name] of Object.entries(FONT_FAMILY_VARIABLES)) {
        const list = snapshot.fontFamilies[kind as FontRole]
        if (list === '') host.style.removeProperty(name)
        else host.style.setProperty(name, list)
      }
      for (const [name, value] of Object.entries(snapshot.active.tokens)) {
        host.style.setProperty(name, value)
      }
    }

    this.appliedTokens = Object.keys(snapshot.active.tokens)
    this.appliedHosts = hosts
    this.appliedIdeMode = ideMode
    this.refreshThemeColor()
  }

  private refreshThemeColor(): void {
    const sample = this.appliedHosts[0] ?? document.body
    this.themeColorMeta.content = getComputedStyle(sample).backgroundColor
    if (!this.themeColorMeta.isConnected) document.head.append(this.themeColorMeta)
  }

  private retractPalette(): void {
    for (const host of this.appliedHosts) {
      host.style.removeProperty('color-scheme')
      host.removeAttribute(THEME_SOURCE_ATTRIBUTE)
      host.removeAttribute(DARK_ATTRIBUTE)
      for (const name of Object.values(FONT_SIZE_VARIABLES)) host.style.removeProperty(name)
      for (const name of Object.values(FONT_FAMILY_VARIABLES)) host.style.removeProperty(name)
      for (const name of this.appliedTokens) host.style.removeProperty(name)
    }
    this.appliedTokens = []
    this.appliedHosts = []
  }

  /**
   * Retract palette writes and the owned metadata node.
   */
  dispose(): void {
    this.styleObserver?.disconnect()
    this.styleObserver = undefined
    const wasIde = this.appliedIdeMode
    this.retractPalette()
    if (!wasIde) {
      document.documentElement.style.removeProperty('color-scheme')
      document.documentElement.removeAttribute(THEME_SOURCE_ATTRIBUTE)
      document.body.removeAttribute(DARK_ATTRIBUTE)
      for (const name of Object.values(FONT_SIZE_VARIABLES)) document.body.style.removeProperty(name)
      for (const name of Object.values(FONT_FAMILY_VARIABLES)) document.body.style.removeProperty(name)
    }
    this.appliedIdeMode = false
    this.themeColorMeta.remove()
  }
}
