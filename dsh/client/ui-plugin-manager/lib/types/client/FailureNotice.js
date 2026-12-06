import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Button, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PluginManagerPage.module.css';
/**
 * Show a failure with the action that retries it.
 * @param props - the failure sentence, the retry's label, state and handler, and optional rows shown under
 * the sentence; `data-*` attributes go to the notice's root element.
 * @returns the notice.
 */
export function FailureNotice({ message, retryLabel, retryDisabled, onRetry, children, ...root }) {
    return (_jsxs("div", { className: css.failure, ...root, children: [_jsx(IconWarningOutlineRegular, { className: css.failureIcon }), _jsxs("div", { className: css.failureBody, children: [_jsxs("div", { className: css.failureHead, children: [_jsx("p", { className: css.failureText, role: "alert", children: message }), _jsx(Button, { variant: "outline", size: "sm", className: css.failureRetry, disabled: retryDisabled, onClick: onRetry, children: retryLabel })] }), children] })] }));
}
//# sourceMappingURL=FailureNotice.js.map