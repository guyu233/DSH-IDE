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
/** True when running inside DSH-IDE (theme bridge installed). */
export declare function isDshIdeShell(): boolean;
/**
 * Element that should parent React portals for floating chrome.
 * @returns IDE floating theme host when present; otherwise `document.body`.
 */
export declare function getFloatingPortalRoot(): HTMLElement;
//# sourceMappingURL=floatingPortalRoot.d.ts.map