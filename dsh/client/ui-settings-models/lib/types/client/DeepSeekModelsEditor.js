import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Curated editor for the direct DeepSeek adapter's advisory model catalog.
 * The settings layer replaces `models` as one array, so the parent supplies
 * the effective inherited rows until the first edit materializes a user
 * override; reset removes that override instead of copying defaults into it.
 */
import { useCallback } from 'react';
import { AnimatedRows, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { FoldSection } from "./FoldSection.js";
import { ModelRow } from "./ModelRow.js";
import { shownFailures, useModelRows } from "./useModelRows.js";
import styles from './ModelsSection.module.css';
/** Accepted capacity spellings: a decimal count with an optional K/M suffix. */
const CAPACITY_PATTERN = /^(\d+(?:\.\d+)?)([km])?$/i;
/** Decimal suffix scales — `1M` is 1000K, matching how model capacities are quoted. */
const CAPACITY_SCALE = { k: 1_000, m: 1_000_000 };
/**
 * Read a typed capacity, so a user can write `256K` or `1M` instead of counting
 * zeroes. The stored value stays a plain token count.
 * @param text - raw field text.
 * @returns the count; `undefined` when blank (inherit), `NaN` when unreadable
 * (rejected by {@link validateDeepSeekModels} before any write).
 */
export function parseCapacity(text) {
    const trimmed = text.trim();
    if (trimmed.length === 0)
        return undefined;
    const match = CAPACITY_PATTERN.exec(trimmed);
    if (match === null)
        return Number.NaN;
    const suffix = match[2]?.toLowerCase();
    const scale = suffix === 'k' || suffix === 'm' ? CAPACITY_SCALE[suffix] : 1;
    const scaled = Number(match[1]) * scale;
    // A decimal multiple is exact in intent but not in binary floating point
    // (2.3 * 1e6 lands a few ULPs high), so an integral intent snaps back.
    const rounded = Math.round(scaled);
    return Math.abs(scaled - rounded) < 1e-6 ? rounded : scaled;
}
/**
 * Spell a stored count back in the shortest form that survives a round trip
 * through {@link parseCapacity}; a count that is not a whole number of
 * thousands stays written out.
 * @param value - stored capacity.
 * @returns the field text.
 */
export function formatCapacity(value) {
    if (!Number.isInteger(value) || value <= 0)
        return String(value);
    if (value % CAPACITY_SCALE.m === 0)
        return `${String(value / CAPACITY_SCALE.m)}M`;
    if (value % CAPACITY_SCALE.k === 0)
        return `${String(value / CAPACITY_SCALE.k)}K`;
    return String(value);
}
/** A capacity field's placeholder: the inherited count spelled short, else the prompt for the field's own unit. */
function capacityPlaceholder(field, fallback, t) {
    if (fallback !== undefined)
        return formatCapacity(fallback);
    if (field === 'contextWindow')
        return t('contextWindowPlaceholder');
    return t('maxTokensPlaceholder');
}
/** Convert a schema-validated catalog value into records without dropping hidden fields. */
export function modelDrafts(value) {
    if (!Array.isArray(value))
        return [];
    return value.map(entry => typeof entry === 'object' && entry !== null && !Array.isArray(entry)
        ? entry
        : {});
}
/**
 * Check every row against the adapter constraints that the serialized schema
 * cannot express, so a card can mark each refused field where it is.
 * @param value - `models` value as drafted.
 * @returns one entry per row, empty for a row the adapter will accept.
 */
export function modelRowFailures(value) {
    const seen = new Set();
    return modelDrafts(value).map((model) => {
        const failures = new Map();
        // Compared trimmed: surrounding whitespace is a paste artifact the adapter
        // would never match, and an untrimmed compare lets `model ` slip past the
        // duplicate check against its own twin.
        const id = model['id'];
        const trimmed = typeof id === 'string' ? id.trim() : '';
        if (trimmed.length === 0)
            failures.set('id', 'modelIdRequired');
        else if (seen.has(trimmed))
            failures.set('id', 'modelIdDuplicate');
        else
            seen.add(trimmed);
        const name = model['name'];
        if (name !== undefined && (typeof name !== 'string' || name.length === 0))
            failures.set('name', 'modelNameInvalid');
        const contextWindow = model['contextWindow'];
        if (contextWindow !== undefined
            && (typeof contextWindow !== 'number' || !Number.isInteger(contextWindow) || contextWindow <= 0)) {
            failures.set('contextWindow', 'modelContextInvalid');
        }
        const maxTokens = model['maxTokens'];
        if (maxTokens !== undefined
            && (typeof maxTokens !== 'number' || !Number.isInteger(maxTokens) || maxTokens <= 0)) {
            failures.set('maxTokens', 'modelMaxTokensInvalid');
        }
        return failures;
    });
}
/**
 * Validate adapter constraints that the serialized schema cannot express.
 * @param value - user-owned `models` value, or undefined while inherited.
 * @returns the first invalid row, or undefined when the adapter will accept it.
 */
export function validateDeepSeekModels(value) {
    if (value === undefined)
        return undefined;
    for (const [index, failures] of modelRowFailures(value).entries()) {
        for (const key of failures.values())
            return { index, key };
    }
    return undefined;
}
/** One catalog row, with its edits bound to that row's position. */
function CatalogRow({ index, model, rowKey, order, expanded, failures, disabled, t, defaultContextWindow, defaultMaxTokens, models, update, onChange, rowState, }) {
    /** The field's text: its live keystrokes, else the stored count spelled short. */
    const capacityText = (field) => {
        const typed = rowState.rows[index]?.editing.get(field);
        if (typed !== undefined)
            return typed;
        const value = model[field];
        return typeof value === 'number' ? formatCapacity(value) : '';
    };
    const settleCapacity = (field) => {
        const typed = rowState.rows[index]?.editing.get(field);
        if (typed === undefined)
            return;
        // Unreadable text stays on screen: the save-time rejection names a row the
        // user can still see and correct.
        const parsed = parseCapacity(typed);
        if (parsed !== undefined && Number.isNaN(parsed))
            return;
        rowState.edit(index, field, undefined);
    };
    const capacity = (field, fallback) => ({
        value: capacityText(field),
        placeholder: capacityPlaceholder(field, fallback, t),
        onChange: (text) => {
            rowState.edit(index, field, text);
            update(index, field, parseCapacity(text));
        },
        onBlur: () => { settleCapacity(field); },
    });
    const changeField = useCallback((field, value) => {
        update(index, field, value);
    }, [index, update]);
    const idBlur = useCallback((value) => {
        const trimmed = value.trim();
        if (trimmed !== value)
            update(index, 'id', trimmed);
    }, [index, update]);
    const changeModel = useCallback((next) => {
        onChange(models.map((row, at) => at === index ? next : row));
    }, [index, models, onChange]);
    const toggleRow = useCallback(() => { rowState.toggle(index); }, [index, rowState]);
    const removeRow = useCallback(() => {
        rowState.forget(new Set([index]));
        onChange(models.filter((_model, at) => at !== index).map(entry => ({ ...entry })));
    }, [index, models, onChange, rowState]);
    return (_jsx(ModelRow, { rowKey: rowKey, order: order, model: model, position: index + 1, inputField: "inputModalities", expanded: expanded, failures: failures, disabled: disabled, t: t, contextWindow: capacity('contextWindow', defaultContextWindow), maxTokens: capacity('maxTokens', defaultMaxTokens), onFieldChange: changeField, onIdBlur: idBlur, onChange: changeModel, onToggle: toggleRow, onRemove: removeRow }));
}
/**
 * Render the direct DeepSeek adapter's model catalog: id and display name on
 * each row, capacities and input types behind the row's own disclosure.
 * @param props - effective rows plus the array-level override actions.
 * @returns the catalog editor.
 */
export function DeepSeekModelsEditor(props) {
    const failures = modelRowFailures(props.models);
    const rowState = useModelRows(props.models, props.onChange, props.disabled, {
        attempt: props.attempt, failing: failures.map(row => new Set(row.keys())),
    });
    const update = useCallback((index, key, value) => {
        const next = props.models.map((model, at) => {
            const copy = { ...model };
            if (at !== index)
                return copy;
            if (value === undefined)
                Reflect.deleteProperty(copy, key);
            else
                copy[key] = value;
            return copy;
        });
        props.onChange(next);
    }, [props.models, props.onChange]);
    const reset = () => {
        rowState.reset();
        props.onReset();
    };
    return (_jsxs(FoldSection, { title: props.t('models'), open: rowState.listOpen, onToggle: rowState.setListOpen, status: props.overridden
            ? (_jsxs(_Fragment, { children: [_jsx("span", { className: styles['foldMeta'], children: props.t('modelsCustomized') }), _jsx("button", { type: "button", className: styles['textAction'], disabled: props.disabled, onClick: reset, children: props.t('resetModels') })] }))
            : undefined, children: [_jsxs(AnimatedRows, { className: styles['modelList'], rowKeys: rowState.rows.map(row => String(row.key)), ready: true, resetKey: "", children: [props.models.length === 0 ? _jsx("p", { className: styles['modelEmpty'], children: props.t('modelsEmpty') }) : null, rowState.rows.map(({ model, key, expanded, order, marked }, index) => (_jsx(CatalogRow, { index: index, model: model, rowKey: key, order: order, expanded: expanded, failures: shownFailures(marked, failures[index]), disabled: props.disabled, t: props.t, defaultContextWindow: props.defaultContextWindow, defaultMaxTokens: props.defaultMaxTokens, models: props.models, update: update, onChange: props.onChange, rowState: rowState }, key)))] }), _jsxs("button", { type: "button", className: styles['addModelButton'], disabled: props.disabled, 
                // An added row selects image input so the new model can read images without
                // expanding its options; an omitted `inputModalities` reads as text-only.
                onClick: () => { props.onChange([...props.models.map(model => ({ ...model })), { id: '', inputModalities: ['text', 'image'] }]); }, children: [_jsx(IconPlusOutlineRegular, { size: 14 }), props.t('addModel')] })] }));
}
//# sourceMappingURL=DeepSeekModelsEditor.js.map