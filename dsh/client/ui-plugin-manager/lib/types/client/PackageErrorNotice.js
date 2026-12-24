import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { IconChevronDownOutlineRegular, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { managementText } from "./presentation.js";
import css from './PluginManagerPage.module.css';
const SUMMARY_KEYS = new Map([
    ['incompatible-version', 'packageErrorVersion'],
    ['operation-error', 'packageErrorRead'],
]);
/**
 * Show bundle and platform restrictions directly; keep other diagnostics in a native disclosure.
 * @param props - the package's inventory error and localized copy.
 * @returns The category notice with initially collapsed details when available.
 */
export function PackageErrorNotice({ error, t, canUninstall = true }) {
    const key = SUMMARY_KEYS.get(error.code);
    const diagnostic = managementText(error, t, canUninstall);
    const shortReason = error.code === 'not-bundle' ? t('packageErrorBundle') : diagnostic;
    const summary = key === undefined ? diagnostic : t(key);
    return (_jsxs("div", { className: `${css.failure} ${css.packageError}`, "data-package-error": error.code, children: [_jsx(IconWarningOutlineRegular, { className: css.failureIcon, "aria-hidden": "true" }), error.code === 'not-bundle' || error.code === 'unsupported-platform' ? (_jsx("p", { className: css.failureText, role: "status", children: shortReason })) : (_jsxs("details", { className: css.packageErrorDetails, children: [_jsxs("summary", { className: css.packageErrorSummary, children: [_jsx("span", { className: css.failureText, role: "status", children: summary }), _jsxs("span", { className: css.detailsToggle, children: [_jsx("span", { className: css.packageErrorShow, children: t('packageErrorShow') }), _jsx("span", { className: css.packageErrorHide, children: t('packageErrorHide') }), _jsx(IconChevronDownOutlineRegular, { className: css.detailsChevron, "aria-hidden": "true" })] })] }), _jsx("div", { className: css.packageErrorBody, children: _jsx("p", { className: css.packageErrorDiagnostic, children: diagnostic }) })] }))] }));
}
//# sourceMappingURL=PackageErrorNotice.js.map