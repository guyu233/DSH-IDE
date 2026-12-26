import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Code body: delegates read-only code rendering to the `code.viewer` Component Factory, falling back to the plain-text
 * body when the factory is absent or reports a load or mount failure.
 */
import { useCallback, useLayoutEffect, useState } from 'react';
import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path';
import { TextBody } from '../text/TextBody.js';
/** One file's code viewer occurrence; switches to plain text for this address if the editor fails to load or mount. */
function CodeFile(props) {
    const { content, wrap, scrollportRef, path, renderFactorySlot } = props;
    const [failed, setFailed] = useState(false);
    const onLoadFailure = useCallback(() => { setFailed(true); }, []);
    // Re-notify the tab scrollport after plain-text rows mount so a pending initial line navigation lands on them.
    useLayoutEffect(() => {
        if (failed)
            scrollportRef(null);
    }, [failed, scrollportRef]);
    if (failed)
        return _jsx(TextBody, { ...props });
    return renderFactorySlot('code.viewer', {
        code: content.text,
        path,
        wrap,
        partial: !content.eof,
        scrollportRef,
        onLoadFailure,
    }, {
        fallback: _jsx(TextBody, { ...props }),
    });
}
/**
 * Render accumulated text pages through the `code.viewer` Factory, falling back to plain text on absence or failure.
 * @param props - accumulated file contents and framework props.
 * @returns code viewer occurrence, plain-text fallback, or nothing for non-text contents.
 */
export function CodeBody(props) {
    if (props.content.kind !== 'text')
        return null;
    const file = parseFileAddress(props.resourceAddress);
    if (file === undefined) {
        throw /* plain-error: the document type only routes file addresses here. */ new Error(`ui-sidebar-documentpreview: not a file address "${props.resourceAddress}"`);
    }
    return _jsx(CodeFile, { ...props, content: props.content, path: file.path }, props.resourceAddress);
}
//# sourceMappingURL=CodeBody.js.map