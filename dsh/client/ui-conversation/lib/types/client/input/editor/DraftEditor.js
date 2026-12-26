import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Text-area presentation over the InputBar's borrowed editor. */
import { useId } from 'react';
import clsx from 'clsx';
import { HoverCardGroup } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ComposerContentEditable } from './ComposerContentEditable.js';
import { DecoratorPortals } from './DecoratorPortals.js';
/**
 * Render the existing scrollport, editable surface, placeholder, and chip portals.
 * @param props - borrowed editor, presentation values and placeholder slot renderer.
 * @returns the existing text-area DOM without an additional wrapper.
 */
export function DraftEditor({ classNames: css, editor, scrollRef, editable, editorDisabled, phase, placeholderText, ariaLabel, workspaceTrigger, workspacePickerOpen, onWorkspaceKeyDown, hint, showPlaceholder, placeholderSessionId, renderSlot, renderSlotChain, }) {
    const placeholderId = useId();
    return (_jsx("div", { ref: scrollRef, className: css.scroll, "data-input-scroll": true, children: _jsxs(HoverCardGroup, { className: css.grow, children: [_jsx(ComposerContentEditable, { editor: workspaceTrigger ? null : editor, editable: editable, className: clsx(css.input, editorDisabled && css.inputDisabled), "data-phase": phase, "aria-disabled": editorDisabled || undefined, "data-placeholder": placeholderText, "aria-label": ariaLabel, "aria-labelledby": showPlaceholder && placeholderSessionId !== undefined ? placeholderId : undefined, "aria-haspopup": workspaceTrigger ? 'menu' : undefined, "aria-expanded": workspaceTrigger ? workspacePickerOpen : undefined, tabIndex: workspaceTrigger ? 0 : undefined, onKeyDown: workspaceTrigger ? onWorkspaceKeyDown : undefined, style: hint === null ? undefined : { '--dsh-composer-hint': JSON.stringify(hint) } }), showPlaceholder && (_jsx("div", { id: placeholderId, "aria-hidden": true, className: css.placeholder, "data-composer-placeholder": true, children: placeholderSessionId === undefined
                        ? placeholderText
                        : renderSlotChain('conversation.input.placeholder', { sessionId: placeholderSessionId }, { fallback: placeholderText }) })), _jsx(DecoratorPortals, { editor: workspaceTrigger ? null : editor, renderSlot: renderSlot })] }) }));
}
//# sourceMappingURL=DraftEditor.js.map