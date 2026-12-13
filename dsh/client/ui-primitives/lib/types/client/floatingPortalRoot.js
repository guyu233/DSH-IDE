/**
 * Portal mount for floating UI (menus, modals, tooltips, toasts).
 *
 * Desktop: `document.body` carries ThemePresenter tokens.
 * DSH-IDE: ThemePresenter paints only `__DSH_IDE_THEME__` roots — never body —
 * so portaling to body yields transparent frosted surfaces. The IDE installs a
 * dedicated floating theme host and exposes it here.
 *
 * Overlay enter/dismiss opacity + backdrop-filter animations also ghost under
 * the IDE workbench compositor (`contain:strict` drops animationend; frosted
 * fades leave residual blur). Prefer instant open/close when {@link isDshIdeShell}.
 */
function ideThemeBridge() {
    try {
        const bridge = globalThis.__DSH_IDE_THEME__;
        return bridge && typeof bridge === 'object' ? bridge : undefined;
    }
    catch {
        return undefined;
    }
}
function ideFloatingPortalRoot() {
    const root = ideThemeBridge()?.getFloatingPortalRoot?.();
    return root instanceof HTMLElement ? root : undefined;
}
/** True when running inside DSH-IDE (theme bridge installed). */
export function isDshIdeShell() {
    return ideThemeBridge() !== undefined;
}
/**
 * Element that should parent React portals for floating chrome.
 * @returns IDE floating theme host when present; otherwise `document.body`.
 */
export function getFloatingPortalRoot() {
    return ideFloatingPortalRoot() ?? document.body;
}
//# sourceMappingURL=floatingPortalRoot.js.map