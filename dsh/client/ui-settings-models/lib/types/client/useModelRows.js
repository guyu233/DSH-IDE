/** Local model-row identities, disclosures, capacity text, drag ordering, and the fields a refused save marked. */
import { useRef, useState } from 'react';
const UNMARKED = new Set();
/**
 * The failures a row shows: those the last refused save marked that still fail.
 * @param marked - the parts that save found failing in the row.
 * @param failing - the row's current failures, each with its message key.
 * @returns the marked failures that still hold.
 */
export function shownFailures(marked, failing) {
    return new Map([...failing].filter(([field]) => marked.has(field)));
}
/** One editor-local identity; editing a model ID never replaces its controls. */
function createRow(key, expanded = false) {
    return { key, expanded, editing: new Map(), marked: UNMARKED };
}
/** Whether a draft row has no model ID yet, which only its unfolded fields can supply. */
function unnamed(model) {
    const id = model['id'];
    return typeof id !== 'string' || id.length === 0;
}
/**
 * Keep row state with its model through draft moves and removals. A row that
 * joins the draft without a model ID starts unfolded; every other row starts folded.
 * Each refused save marks the parts that fail on their rows, unfolds those rows
 * and the list, and clears the marks of the rows that pass; a mark stays with
 * its row until the next refused save.
 * @param models - current draft array, owned by the provider card.
 * @param onChange - replaces only that card's draft array.
 * @param disabled - prevents reordering while the card cannot be edited.
 * @param check - the card's refused-save count and the parts that currently fail.
 * @returns row state and local editing and ordering actions.
 */
export function useModelRows(models, onChange, disabled, check) {
    const nextKey = useRef(0);
    const [stored, setRows] = useState(() => models.map(() => createRow(nextKey.current++)));
    const [dragged, setDragged] = useState();
    const [target, setTarget] = useState();
    const entries = models.map((model, index) => ({ model, state: stored[index] ?? createRow(nextKey.current++, unnamed(model)) }));
    const rows = entries.map(entry => entry.state);
    const [listOpen, setListOpen] = useState(true);
    const [attempt, setAttempt] = useState(check.attempt);
    if (attempt !== check.attempt) {
        setAttempt(check.attempt);
        setRows(rows.map((row, index) => {
            const marked = check.failing[index];
            return marked.size === 0 ? { ...row, marked: UNMARKED } : { ...row, marked, expanded: true };
        }));
        if (check.failing.some(marked => marked.size > 0))
            setListOpen(true);
    }
    else if (stored.length !== models.length)
        setRows(rows);
    const endDrag = () => { setDragged(undefined); setTarget(undefined); };
    const move = (from, to) => {
        if (disabled || from === to || from < 0)
            return;
        const order = [...entries];
        const moved = order.splice(from, 1);
        order.splice(to, 0, ...moved);
        setRows(order.map(entry => entry.state));
        onChange(order.map(entry => entry.model));
    };
    return {
        rows: entries.map(({ model, state }, index) => ({
            ...state,
            model,
            order: {
                dragging: dragged === state.key,
                target: target?.key === state.key ? target.half : undefined,
                canDrop: !disabled && dragged !== undefined,
                onStart: () => { setDragged(state.key); },
                onEnd: endDrag,
                onOver: (half) => {
                    setTarget(current => current?.key === state.key && current.half === half ? current : { key: state.key, half });
                },
                onLeave: () => { setTarget(current => current?.key === state.key ? undefined : current); },
                onDrop: (half) => {
                    const from = rows.findIndex(row => row.key === dragged);
                    const insertion = index + (half === 'after' ? 1 : 0);
                    move(from, insertion > from ? insertion - 1 : insertion);
                    endDrag();
                },
            },
        })),
        listOpen,
        setListOpen,
        toggle: (index) => {
            setRows(rows.map((row, at) => at === index ? { ...row, expanded: !row.expanded } : row));
        },
        edit: (index, field, text) => {
            setRows(rows.map((row, at) => {
                if (at !== index)
                    return row;
                const editing = new Map(row.editing);
                if (text === undefined)
                    editing.delete(field);
                else
                    editing.set(field, text);
                return { ...row, editing };
            }));
        },
        forget: (removed) => {
            setRows(rows.filter((_row, index) => !removed.has(index)));
            endDrag();
        },
        reset: () => { setRows(models.map(() => createRow(nextKey.current++))); endDrag(); },
    };
}
//# sourceMappingURL=useModelRows.js.map