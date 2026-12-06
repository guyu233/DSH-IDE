import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * One model of either adapter catalog editor. A folded row is a line of text
 * that names the model and is the drag source for reordering, marked by six
 * dots at its start while the pointer is on it; unfolding it replaces the
 * text with the fields, and an unfolded row is not dragged. A field the card's
 * last save refused is marked invalid with the reason under it.
 */
import { useId } from 'react';
import { IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, IconDragDotsFillRegular, IconTrashOutlineRegular, useRowDragPreview, } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ModelInputTypes } from "./ModelInputTypes.js";
import { ModelReasoningEfforts } from "./ModelReasoningEfforts.js";
import styles from './ModelsSection.module.css';
function rowHalf(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}
/** A row's text field, or the empty string while unset or not a string. */
function textOf(model, field) {
    const value = model[field];
    return typeof value === 'string' ? value : '';
}
/**
 * Render one model row, folded or unfolded.
 * @param props - drafted fields and their owning editor's actions.
 * @returns one expandable model entry.
 */
export function ModelRow(props) {
    const { model, position, t, disabled, failures } = props;
    const preview = useRowDragPreview(styles['modelDragPreview']);
    const rowId = useId();
    /** The invalid state of one field's input, and the reason shown under it. */
    const refusal = (field) => {
        const key = failures.get(field);
        if (key === undefined)
            return { input: {}, reason: null };
        const id = `${rowId}-${field}`;
        return { input: { 'aria-invalid': true, 'aria-describedby': id }, reason: _jsx("span", { id: id, className: styles['error'], children: t(key) }) };
    };
    // Only a folded row moves: its text carries no caret or selection for a drag to interrupt.
    const draggable = !props.expanded && !disabled;
    const modelField = (field) => (_jsxs("label", { className: `${styles['modelField']} ${field === 'name' ? styles['modelName'] : ''}`, children: [field === 'name'
                ? _jsx("span", { className: `${styles['modelFieldLabel']} ${styles['modelNameLabel']}`, children: t('modelName') })
                : null, _jsx("input", { className: styles['input'], type: "text", value: textOf(model, field), placeholder: t(field === 'id' ? 'modelId' : 'modelName'), "aria-label": `${t(field === 'id' ? 'modelId' : 'modelName')} ${String(position)}`, disabled: disabled, ...refusal(field).input, onChange: (event) => {
                    const value = event.target.value;
                    props.onFieldChange(field, field === 'name' && value === '' ? undefined : value);
                }, onBlur: field === 'id' ? event => props.onIdBlur?.(event.target.value) : undefined }), refusal(field).reason] }));
    const id = textOf(model, 'id');
    const name = textOf(model, 'name');
    return (_jsxs("div", { className: styles['modelEntry'], "data-row-key": props.rowKey, "data-invalid": failures.size > 0 || undefined, "data-dragging": props.order.dragging || undefined, "data-drop-target": props.order.dragging ? undefined : props.order.target, draggable: draggable || undefined, onDragStart: draggable
            ? (event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('application/x-dsh-model-order', String(position));
                props.order.onStart();
                preview.start(event);
            }
            : undefined, onDragEnd: () => { if (preview.clear())
            props.order.onEnd(); }, onDragOver: (event) => {
            if (!props.order.canDrop)
                return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            props.order.onOver(rowHalf(event));
        }, onDragLeave: (event) => {
            if (event.currentTarget.contains(event.relatedTarget))
                return;
            props.order.onLeave();
        }, onDrop: (event) => {
            if (!props.order.canDrop)
                return;
            event.preventDefault();
            props.order.onDrop(rowHalf(event));
        }, children: [draggable
                ? _jsx("span", { className: styles['modelGrip'], "aria-hidden": "true", children: _jsx(IconDragDotsFillRegular, {}) })
                : null, _jsxs("div", { className: styles['modelRow'], "data-expanded": props.expanded || undefined, children: [props.expanded
                        ? (_jsxs(_Fragment, { children: [modelField('id'), modelField('name')] }))
                        : (_jsxs("div", { className: styles['modelSummary'], onClick: props.onToggle, children: [_jsx("span", { className: styles['modelSummaryId'], "data-unnamed": id.length === 0 || undefined, children: id.length === 0 ? t('modelId') : id }), name.length === 0 ? null : _jsxs(_Fragment, { children: [' ', _jsx("span", { className: styles['modelSummaryName'], children: name })] })] })), _jsx("button", { type: "button", className: styles['iconButton'], "aria-label": `${t('modelAdvanced')} ${String(position)}`, "aria-expanded": props.expanded, title: t('modelAdvanced'), onClick: (event) => { event.currentTarget.focus(); props.onToggle(); }, children: props.expanded ? _jsx(IconChevronDownOutlineRegular, {}) : _jsx(IconChevronRightOutlineRegular, {}) }), _jsx("button", { type: "button", className: `${styles['iconButton']} ${styles['iconButtonDanger']}`, "aria-label": `${t('removeModel')} ${String(position)}`, title: t('removeModel'), disabled: disabled, onClick: props.onRemove, children: _jsx(IconTrashOutlineRegular, { size: 14 }) }), props.expanded
                        ? (_jsxs("div", { className: styles['modelAdvanced'], children: [['contextWindow', 'maxTokens'].map(field => (_jsxs("label", { className: styles['modelField'], children: [_jsx("span", { className: styles['modelFieldLabel'], children: t(field) }), _jsx("input", { className: styles['input'], type: "text", inputMode: "numeric", value: props[field].value, placeholder: props[field].placeholder, "aria-label": `${t(field)} ${String(position)}`, disabled: disabled, ...refusal(field).input, onChange: (event) => { props[field].onChange(event.target.value); }, onBlur: props[field].onBlur }), refusal(field).reason] }, field))), _jsx(ModelInputTypes, { model: model, field: props.inputField, position: position, fallback: props.inputFallback, disabled: disabled || props.inputLoading === true, t: t, onChange: props.onChange }), props.reasoningLevels !== undefined && props.reasoningLevels.length > 0
                                    ? (_jsx(ModelReasoningEfforts, { model: model, levels: props.reasoningLevels, levelsOnly: props.reasoningLevelsOnly === true, position: position, disabled: disabled, t: t, onChange: props.onChange }))
                                    : null] }))
                        : null] })] }));
}
//# sourceMappingURL=ModelRow.js.map