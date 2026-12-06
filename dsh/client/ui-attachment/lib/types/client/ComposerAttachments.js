import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconCloseFillRegular, IconRefreshOutlineRegular, IconWarningOutlineRegular, Tooltip, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { AttachmentRail } from "../AttachmentRail.js";
import { DropOverlay } from "../DropOverlay.js";
import { FileCard } from "../FileCard.js";
import { ImageLightbox } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { attachmentRailLabels, dropOverlayLabels, fileCardLabels, lightboxLabels } from "./labels.js";
import { installDocumentDropEvents } from "./drop-events.js";
import css from './ComposerAttachments.module.css';
/** One rail item: the pending-file card, or the image thumbnail with its progress and removal. */
function ComposerRailCard({ attachment, uploads, t, uploadFailureText, onRemove, onRetry, onOpenPreview }) {
    const remove = useCallback(() => { onRemove(attachment.id); }, [attachment.id, onRemove]);
    const retry = useCallback(() => { onRetry(attachment.id); }, [attachment.id, onRetry]);
    const upload = uploads[attachment.id];
    if (attachment.kind === 'file') {
        return (_jsx(FileCard, { name: attachment.file.name || t('file.label'), bytes: attachment.file.size, state: upload === undefined || upload.status === 'uploading'
                ? 'uploading'
                : upload.status === 'ready' ? 'ready' : 'error', ...upload?.status === 'uploading' && upload.total !== undefined && upload.total > 0
                ? { progress: upload.loaded / upload.total }
                : {}, labels: fileCardLabels(t, attachment.file.name), onRemove: remove, onRetry: retry }));
    }
    // An uploading image shows its progress; a failed upload turns the thumbnail into its retry
    // control, except one the Host refused, which explains why and leaves removal as the way out.
    // The refusal is the only explanation of its warning, so a tap or click also pins it.
    const name = attachment.file.name || t('image.pending');
    const refusal = upload?.status === 'error' && upload.reason !== undefined
        ? uploadFailureText(upload.reason)
        : undefined;
    return (_jsxs("div", { className: css.imageItem, children: [refusal !== undefined
                ? (_jsx(Tooltip, { label: refusal, side: "top", delayMs: 300, portal: true, openOnClick: true, children: _jsxs("button", { type: "button", className: `${css.thumbnail} ${css.thumbnailFailed} ${css.thumbnailRefused}`, "aria-label": refusal, children: [_jsx("img", { src: attachment.previewUrl, alt: "" }), _jsx("span", { className: css.failureGlyph, "aria-hidden": true, children: _jsx(IconWarningOutlineRegular, { size: 16 }) })] }) }))
                : upload?.status === 'error'
                    ? (_jsx(Tooltip, { label: t('file.uploadFailed'), side: "top", delayMs: 300, portal: true, children: _jsxs("button", { type: "button", className: `${css.thumbnail} ${css.thumbnailFailed}`, "aria-label": t('file.retry', { name }), onClick: () => { onRetry(attachment.id); }, children: [_jsx("img", { src: attachment.previewUrl, alt: "" }), _jsx("span", { className: css.failureGlyph, "aria-hidden": true, children: _jsx(IconRefreshOutlineRegular, { size: 16 }) })] }) }))
                    : (_jsx("button", { type: "button", className: css.thumbnail, title: t('image.openOriginal'), "aria-busy": upload?.status === 'uploading', onClick: () => { onOpenPreview(attachment); }, children: _jsx("img", { src: attachment.previewUrl, alt: name }) })), upload?.status === 'uploading' && (_jsx("span", { className: css.progressTrack, "aria-hidden": true, children: _jsx("span", { className: css.progressBar, style: upload.total === undefined || upload.total <= 0
                        ? undefined
                        : { width: `${String(Math.min(1, upload.loaded / upload.total) * 100)}%` } }) })), _jsx("button", { type: "button", className: css.remove, "aria-label": t('image.remove', { name }), onClick: () => { onRemove(attachment.id); }, children: _jsx(IconCloseFillRegular, { size: 12 }) })] }));
}
/** Draft image previews, pending-file cards, drop target, and original-image preview. */
export function ComposerAttachments({ attachments, canAcceptDrop, onAddFiles, onRemoveAttachment, uploads, onRetryFile, uploadFailureText, dropLimits, t, readFileDrag, useDocumentPortal, }) {
    const Portal = useDocumentPortal();
    const [preview, setPreview] = useState(null);
    const [dragActive, setDragActive] = useState(false);
    const dragDepth = useRef(0);
    const closePreview = useCallback(() => { setPreview(null); }, []);
    useEffect(() => {
        if (preview !== null && !attachments.some(attachment => attachment.id === preview.id))
            setPreview(null);
    }, [attachments, preview]);
    useEffect(() => {
        return installDocumentDropEvents(canAcceptDrop, onAddFiles, dragDepth, setDragActive, readFileDrag);
    }, [canAcceptDrop, onAddFiles, readFileDrag]);
    const railItems = useMemo(() => attachments.map(attachment => ({
        id: attachment.id,
        attachment,
    })), [attachments]);
    const renderRailItem = useCallback((item) => (_jsx(ComposerRailCard, { attachment: item.attachment, uploads: uploads, t: t, uploadFailureText: uploadFailureText, onRemove: onRemoveAttachment, onRetry: onRetryFile, onOpenPreview: setPreview })), [onRemoveAttachment, onRetryFile, setPreview, t, uploadFailureText, uploads]);
    return (_jsxs(_Fragment, { children: [dragActive && (_jsx(DropOverlay, { Portal: Portal, disabled: !canAcceptDrop, labels: dropOverlayLabels(t, canAcceptDrop, dropLimits) })), railItems.length > 0 && (_jsx("div", { className: css.rail, children: _jsx(AttachmentRail, { items: railItems, labels: attachmentRailLabels(t), renderItem: renderRailItem }) })), preview !== null && (_jsx(ImageLightbox, { src: preview.previewUrl, alt: preview.file.name || t('image.original'), labels: lightboxLabels(t), onClose: closePreview }))] }));
}
//# sourceMappingURL=ComposerAttachments.js.map