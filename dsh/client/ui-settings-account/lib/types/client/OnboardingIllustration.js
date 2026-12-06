import { jsx as _jsx } from "react/jsx-runtime";
/** Artwork variant matching the active theme's palette. */
import css from './DesktopOnboarding.module.css';
/**
 * @param props - light and dark artwork URLs, the active palette, and feature-owned geometry.
 * @returns the decorative artwork for that palette.
 */
export function OnboardingIllustration({ className = '', src, darkSrc, colorScheme }) {
    return _jsx("div", { className: `${css.illustration} ${className}`, "aria-hidden": "true", children: _jsx("img", { src: colorScheme === 'dark' ? darkSrc : src, alt: "" }) });
}
//# sourceMappingURL=OnboardingIllustration.js.map