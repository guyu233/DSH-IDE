import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** The request to allow the build scripts pnpm blocked, shown by a failed installation or update. */
import { useId } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './PluginManagerPage.module.css';
/** Lists the pending build scripts with the consequence of allowing them, and retries with them allowed. */
export function BuildApproval({ names, t, onApprove }) {
    const titleId = useId();
    return (_jsxs("section", { className: css.approval, role: "group", "aria-labelledby": titleId, "data-install-approval": true, children: [_jsx("h3", { id: titleId, className: css.approvalTitle, children: t('installApprovalTitle') }), _jsx("p", { className: css.approvalText, children: t('installApprovalDescription') }), _jsx("ul", { className: css.approvalList, children: names.map(name => _jsx("li", { children: _jsx("code", { children: name }) }, name)) }), _jsx("p", { className: css.approvalText, children: t('installApprovalConsequence') }), _jsx("p", { className: css.approvalCaution, children: t('installApprovalCaution') }), _jsx(Button, { variant: "primary", className: css.wide, onClick: onApprove, children: t('installApproveAndRetry') })] }));
}
//# sourceMappingURL=BuildApproval.js.map