import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Reasoning-level declarations for a model on a pi-ai route. */
import { useCallback, useState } from 'react';
import { IconPlusOutlineRegular, IconTrashOutlineRegular, Switch, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { modelDrafts } from "./DeepSeekModelsEditor.js";
import styles from './ModelsSection.module.css';
/**
 * Levels a model offers when the switch is turned on, where the schema lists
 * them: the common OpenAI-compatible trio. Off is left for the user to add:
 * declaring it states that the model can turn reasoning off, and pi-ai then
 * sends the protocol's off instruction, where the protocol has one, for every
 * request that names no effort. A model that always reasons rejects it.
 */
const INITIAL_LEVELS = ['low', 'medium', 'high'];
/** The wire value a level sends unless its row says otherwise; `null` is the Off entry, which names no value. */
function defaultValue(level) {
    return level === 'off' ? null : level;
}
/**
 * Whether pi-ai accepts a stored value: a non-empty string, or nothing for Off.
 * @param level - the declared level.
 * @param wire - the value stored for it.
 * @returns whether the adapter would resolve the entry.
 */
function acceptedValue(level, wire) {
    return typeof wire === 'string' ? wire.length > 0 : wire === null && level === 'off';
}
/**
 * Read the declared levels from a row in their stored order, including a key
 * the offered levels do not name, so an edit never drops it.
 * @param model - model row as drafted.
 * @returns the entries; empty for a valueless field, which pi-ai refuses, and
 * `undefined` when the field is absent or `false`.
 */
function readEfforts(model) {
    const value = model['reasoningEfforts'];
    if (value === null)
        return [];
    if (typeof value !== 'object' || Array.isArray(value))
        return undefined;
    return Object.entries(value);
}
/**
 * Replace a row's declared levels, preserving every other field.
 * @param model - model row as drafted.
 * @param entries - the levels to write in row order, or `undefined` to remove the field.
 * @returns the replacement row.
 */
function withEfforts(model, entries) {
    const next = { ...model };
    if (entries === undefined) {
        // Absent keeps the installed catalog's levels; a model the catalog does not describe then does not reason.
        Reflect.deleteProperty(next, 'reasoningEfforts');
        return next;
    }
    next['reasoningEfforts'] = Object.fromEntries(entries);
    return next;
}
/**
 * Whether an entry breaks a protocol that accepts only its offered levels,
 * each sent under its own name.
 * @param only - the accepted levels.
 * @param level - the declared level.
 * @param wire - the value stored for it.
 * @returns whether the entry is outside the accepted levels.
 */
function outsideLevels(only, level, wire) {
    return !only.includes(level) || wire !== level;
}
/**
 * Mirror the pi-ai refusals of a model's `reasoningEfforts`, so a card
 * names the row instead of failing at the write.
 * @param value - drafted `models` value, or `undefined` while inherited.
 * @param only - the levels the route's protocol accepts, each sent under its
 * own name, or `undefined` when the protocol accepts any declared value.
 * @returns the first refused row, or `undefined` when the adapter will accept every row.
 */
export function validateReasoningEfforts(value, only) {
    for (const [index, model] of modelDrafts(value).entries()) {
        const entries = readEfforts(model);
        if (entries === undefined)
            continue;
        if (only !== undefined && entries.some(([level, wire]) => outsideLevels(only, level, wire))) {
            return { index, key: 'modelReasoningLevelsOnly' };
        }
        if (entries.some(([level, wire]) => !acceptedValue(level, wire)))
            return { index, key: 'modelReasoningValueRequired' };
        if (!entries.some(([level]) => level !== 'off'))
            return { index, key: 'modelReasoningNeedsLevel' };
    }
    return undefined;
}
/**
 * Edit the `reasoningEfforts` a pi-ai model offers: a switch,
 * then one row per level pairing the level with the value sent for it. Every
 * row is read from the model, so a reused instance shows its new model.
 * @param props - model declaration and row replacement action.
 * @returns the reasoning-level group.
 */
export function ModelReasoningEfforts(props) {
    const { model, levels, levelsOnly, position, disabled, t, onChange } = props;
    const entries = readEfforts(model);
    // Only the focused field keeps its own text, so a field cleared while typing
    // stays empty although its level's name is stored. Leaving the field drops
    // it, and deleting a model, resetting the list, or folding these options all
    // move focus first, so no text outlives the field it was typed into.
    const [typing, setTyping] = useState(undefined);
    const label = `${t('modelReasoning')} ${String(position)}`;
    const used = entries?.map(([level]) => level) ?? [];
    const write = useCallback((next) => { onChange(withEfforts(model, next)); }, [model, onChange]);
    const replaceAt = (current, index, entry) => current.map((existing, at) => at === index ? entry : existing);
    const changeLevel = (current, index, from, wire, to) => {
        // Only a custom spelling between two thinking levels carries over; a value
        // still spelled as its old level, or one crossing to or from Off, resets.
        // A protocol accepting only its offered levels sends each under its own name, so nothing carries.
        const carried = !levelsOnly && typeof wire === 'string' && wire.length > 0 && wire !== from && from !== 'off' && to !== 'off';
        write(replaceAt(current, index, [to, carried ? wire : defaultValue(to)]));
    };
    const addLevel = (current) => {
        const highest = Math.max(-1, ...used.map(level => levels.indexOf(level)));
        const level = levels.find((candidate, index) => index > highest && !used.includes(candidate))
            ?? levels.find(candidate => !used.includes(candidate));
        /* v8 ignore next -- the add button is disabled once every level has a row */
        if (level === undefined)
            return;
        write([...current, [level, defaultValue(level)]]);
    };
    const editValue = (current, index, level, text) => {
        setTyping({ level, text });
        const trimmed = text.trim();
        write(replaceAt(current, index, [level, trimmed.length === 0 ? defaultValue(level) : trimmed]));
    };
    const leaveValue = (current, index, level, wire) => {
        setTyping(undefined);
        // Leaving a field whose stored value the adapter refuses repairs it with the level name.
        if (!acceptedValue(level, wire))
            write(replaceAt(current, index, [level, defaultValue(level)]));
    };
    // A stored key the offered levels do not name stays selectable in its own row.
    const choicesFor = (level) => [
        ...levels.includes(level) ? [] : [level],
        ...levels.filter(choice => choice === level || !used.includes(choice)),
    ];
    const initialEntries = INITIAL_LEVELS.filter(level => levels.includes(level)).map(level => [level, defaultValue(level)]);
    const onReasoningChange = useCallback((on) => { write(on ? initialEntries : undefined); }, [initialEntries, write]);
    const refused = entries?.some(([level, wire]) => !acceptedValue(level, wire)) === true;
    const missingLevel = entries !== undefined && !used.some(level => level !== 'off');
    const outside = levelsOnly && entries?.some(([level, wire]) => outsideLevels(levels, level, wire)) === true;
    return (_jsxs("div", { className: styles['modelReasoning'], role: "group", "aria-label": label, children: [_jsxs("div", { className: styles['modelReasoningHead'], children: [_jsxs("span", { className: `${styles['modelFieldLabel']} ${styles['modelReasoningLabel']}`, children: [t('modelReasoning'), _jsx(Tooltip, { label: t('modelReasoningHelpText'), side: "right", delayMs: 0, focusDelayMs: 0, portal: true, openOnClick: true, children: _jsx("button", { type: "button", className: styles['helpButton'], "aria-label": t('modelReasoningHelp'), children: "?" }) })] }), _jsx(Switch, { checked: entries !== undefined, label: label, disabled: disabled, onChange: onReasoningChange })] }), entries === undefined
                ? null
                : (_jsxs(_Fragment, { children: [entries.length > 0
                            ? (_jsxs("div", { className: styles['modelReasoningRow'], "aria-hidden": "true", children: [_jsx("span", { className: styles['modelFieldLabel'], children: t('modelReasoningLevel') }), _jsx("span", { className: styles['modelFieldLabel'], children: t('modelReasoningValue') })] }))
                            : null, entries.map(([level, wire], index) => (_jsxs("div", { className: styles['modelReasoningRow'], children: [_jsx("select", { className: `${styles['input']} ${styles['selectInput']}`, value: level, "aria-label": `${t('modelReasoningLevel')} ${String(index + 1)}`, disabled: disabled, onChange: (event) => { changeLevel(entries, index, level, wire, event.target.value); }, children: choicesFor(level).map(choice => (_jsx("option", { value: choice, children: choice }, choice))) }), _jsx("input", { className: `${styles['input']} ${styles['modelReasoningValueInput']}`, type: "text", value: typing?.level === level ? typing.text : typeof wire === 'string' ? wire : '', placeholder: level === 'off' ? t('modelReasoningOffValuePlaceholder') : level, "aria-label": `${level} ${t('modelReasoningValue')}`, "aria-invalid": !acceptedValue(level, wire), 
                                    // Off only turns reasoning off; a value stored in cordis.patch.yml is shown and kept.
                                    // A protocol accepting only its offered levels sends each under its own name.
                                    disabled: disabled || level === 'off' || levelsOnly, onChange: (event) => { editValue(entries, index, level, event.target.value); }, onBlur: () => { leaveValue(entries, index, level, wire); } }), _jsx("button", { type: "button", className: `${styles['iconButton']} ${styles['iconButtonDanger']}`, "aria-label": `${t('modelReasoningRemove')} ${level}`, title: t('modelReasoningRemove'), disabled: disabled, onClick: () => { write(entries.filter((_entry, at) => at !== index)); }, children: _jsx(IconTrashOutlineRegular, { size: 14 }) })] }, index))), outside
                            ? _jsx("p", { className: styles['error'], children: t('modelReasoningLevelsOnly') })
                            : refused
                                ? _jsx("p", { className: styles['error'], children: t('modelReasoningValueRequired') })
                                : missingLevel ? _jsx("p", { className: styles['error'], children: t('modelReasoningNeedsLevel') }) : null, _jsxs("button", { type: "button", className: styles['addModelButton'], disabled: disabled || levels.every(level => used.includes(level)), onClick: () => { addLevel(entries); }, children: [_jsx(IconPlusOutlineRegular, { size: 14 }), t('modelReasoningAdd')] })] }))] }));
}
//# sourceMappingURL=ModelReasoningEfforts.js.map