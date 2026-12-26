import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** File navigation feedback belongs to the individual inline reference that requested it. */
import { useCallback, useState } from 'react';
import { Button, Modal, ReferenceChip, UserTextRun } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { lineRangeFromChipLabel, lineRangeFromMention } from './user-text-rules.js';
/**
 * Render a file chip once the Host confirms its path exists, and contain synchronous navigation failures without hiding the reference.
 * @param props - JSON node, interaction policy, Session-authorized navigation and presence, and locale seat.
 * @returns the original spelling until confirmation; afterwards an inline chip and, after a navigation failure, its body-portaled dialog.
 */
export function FileReference({ node, raw, interactive, openFile, resolveFilePath, sessionId, useContextMenu, usePathPresence, t, }) {
    const { getTriggerProps } = useContextMenu();
    const [failedPath, setFailedPath] = useState(null);
    const { path, label } = node.data;
    const presence = usePathPresence(path);
    const close = useCallback(() => { setFailedPath(null); }, []);
    const open = useCallback(() => {
        try {
            const range = lineRangeFromMention(raw) ?? lineRangeFromChipLabel(label);
            openFile(path, range);
        }
        catch {
            setFailedPath(path);
            return;
        }
        setFailedPath(null);
    }, [label, openFile, path, raw]);
    if (presence !== 'present')
        return _jsx(UserTextRun, { text: raw });
    return _jsxs(_Fragment, { children: [_jsx(ReferenceChip, { appearance: "file", label: label, title: raw, contextMenuProps: getTriggerProps(interactive ? () => ({ kind: 'file', value: { sessionId, path: resolveFilePath(path) } }) : undefined), ...interactive ? { onActivate: open } : {} }), interactive && failedPath === path && _jsx(Modal, { open: true, onClose: close, closeLabel: t('fileOpen.close'), title: t('fileOpen.title'), description: t('fileOpen.failed', { path }), footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: close, children: t('fileOpen.close') }), _jsx(Button, { variant: "primary", onClick: open, children: t('fileOpen.retry') })] }) })] });
}
/**
 * Render a directory as a label once the Host confirms its path exists, even when the containing text permits file navigation.
 * @param props - directory data, the original reference spelling, and Session-scoped presence.
 * @returns the original spelling until confirmation, then an inline non-interactive chip.
 */
export function FolderReference({ node, raw, usePathPresence }) {
    return usePathPresence(node.data.path) === 'present'
        ? _jsx(ReferenceChip, { appearance: "folder", label: node.data.label, title: raw })
        : _jsx(UserTextRun, { text: raw });
}
//# sourceMappingURL=FileReference.js.map