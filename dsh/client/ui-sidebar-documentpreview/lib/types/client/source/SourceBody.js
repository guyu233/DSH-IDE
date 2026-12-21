import { jsx as _jsx } from "react/jsx-runtime";
/** Lazy source preview keeps the CodeMirror runtime and grammars out of application startup. */
import { lazy, Suspense } from 'react';
import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path';
import { LoadingIndicator } from "../LoadingIndicator.js";
const SourcePreview = lazy(async () => ({ default: (await import("./source-preview.js")).SourcePreview }));
/** @param props - accumulated file contents and framework props. @returns source preview, or nothing for non-text contents. */
export function SourceBody(props) {
    if (props.content.kind !== 'text')
        return null;
    const file = parseFileAddress(props.resourceAddress);
    if (file === undefined) {
        throw /* plain-error: the document type only routes file addresses here. */ new Error(`ui-sidebar-documentpreview: not a file address "${props.resourceAddress}"`);
    }
    return _jsx(Suspense, { fallback: _jsx(LoadingIndicator, { label: props.t('loading') }), children: _jsx(SourcePreview, { ...props, content: props.content, path: file.path }, props.resourceAddress) });
}
//# sourceMappingURL=SourceBody.js.map