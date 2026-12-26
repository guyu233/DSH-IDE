import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Auxiliary model and reasoning choices for the active tasks in Settings. */
import { useCallback, useId, useState } from 'react';
import { IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './ModelsSection.module.css';
/**
 * Use the same revision checks for the shared default and plugin overrides.
 * @param controller - Models page and shared settings mirror.
 * @param operations - Host configuration writer.
 * @returns Settings schema operations, localized labels and the save action.
 */
export function auxiliaryActions(controller, operations) {
    return {
        schema: controller.schema,
        slotLabel: label => controller.slotLabel(label),
        pickerGroups: groups => controller.pickerGroups(groups),
        save: async (namespace, edits) => {
            const outcome = await operations.writeSettings(namespace.ns, edits, namespace.revision);
            if (outcome.kind === 'written')
                controller.acceptWrite(namespace, outcome.view);
            return outcome;
        },
    };
}
function preference(schema, namespace, task) {
    const { value } = namespace;
    const saved = schema.getPath(value, ['model']);
    const effort = schema.getPath(value, ['reasoningEffort']);
    const provider = schema.getPath(saved, ['provider']);
    const model = schema.getPath(saved, ['model']);
    const route = typeof provider === 'string' && typeof model === 'string' ? { provider, model } : undefined;
    const level = typeof effort === 'string' ? { reasoningEffort: effort } : {};
    if (!task)
        return { model: route ?? 'automatic', ...level };
    const policy = saved === 'auxiliary' || saved === 'primary' ? saved : task.defaultModel;
    return { id: task.id, model: route ?? policy, ...level };
}
/** An effort-only edit preserves the model, including an omitted model on a task row. */
function edits(model, effort) {
    const clear = { op: 'unset', path: ['reasoningEffort'] };
    if (effort === undefined)
        return [{ op: 'set', path: ['model'], value: model }, clear];
    if (effort === '')
        return [clear];
    return [{ op: 'set', path: ['reasoningEffort'], value: effort }];
}
function keyOf(model) {
    return typeof model === 'string' ? model : JSON.stringify([model.provider, model.model]);
}
function PreferenceMenu({ label, value, items, busy, disabled, hint, onSelect }) {
    const [open, setOpen] = useState(false);
    const valueId = useId();
    const close = useCallback(() => { setOpen(false); }, []);
    const select = useCallback((key) => {
        close();
        if (key !== value)
            onSelect(key);
    }, [close, value, onSelect]);
    if (open && disabled)
        setOpen(false);
    const selected = items.find(item => item.id === value);
    return _jsx(Menu, { open: open && !disabled, onClose: close, items: hint ? items.map(item => item.id === 'automatic' && !('type' in item)
            ? { ...item, label: _jsxs(_Fragment, { children: [item.label, _jsx("small", { className: css.menuHint, children: hint })] }) }
            : item) : items, selectedId: value, portal: true, autoFocus: true, align: "end", minWidthFromAnchor: true, onSelect: select, anchor: _jsxs("button", { type: "button", className: css.preferenceTrigger, value: value, disabled: disabled, "aria-label": label, "aria-describedby": valueId, "aria-busy": busy, "aria-haspopup": "menu", "aria-expanded": open, onClick: () => { setOpen(!open); }, children: [_jsx("span", { id: valueId, children: selected && !('type' in selected) && selected.label }), _jsx(IconChevronDownOutlineRegular, {})] }) });
}
/** Outside a conversation, the default primary model supplies the preview. */
function preview(catalog, model) {
    if (typeof model !== 'string')
        return model;
    if (model === 'primary')
        return catalog.default;
    const target = catalog.auxiliaryAutomatic;
    if (target === 'primary')
        return catalog.default;
    return target ?? undefined;
}
function PreferenceRow({ label, setting, selection, disabled, defaultEffort, busy: rowBusy, shared, catalog, routes, groups, t, write }) {
    const { id, model, reasoningEffort } = selection;
    const current = keyOf(model);
    const target = model === 'auxiliary' ? shared.model : model;
    const route = preview(catalog, target);
    const reasoning = route && routes.get(keyOf(route))?.model.reasoning;
    const efforts = reasoning?.efforts ?? [];
    const canSelectEffort = efforts.length > 0 || reasoningEffort !== undefined;
    const inherited = defaultEffort === 'inherit' && model === 'auxiliary' ? shared.reasoningEffort : undefined;
    const level = defaultEffort === 'lowest' ? efforts[0] : efforts.find(item => item.id === inherited);
    let defaultLabel = t('auxiliaryDefault');
    if (level !== undefined)
        defaultLabel = t('retryModeDefault').replace('{mode}', () => level.name);
    else if (inherited !== undefined)
        defaultLabel = `${t('auxiliaryUnavailable')} · ${inherited}`;
    const models = id === undefined
        ? [{ id: 'automatic', label: t('auxiliaryAutomatic') }]
        : [{ id: 'auxiliary', label: t('auxiliaryUseDefault') }, { id: 'primary', label: t('auxiliaryPrimary') }];
    if (typeof model === 'object' && !routes.has(current)) {
        models.push({ id: current, disabled: true, label: `${t('auxiliaryUnavailable')} · ${model.provider}/${model.model}` });
    }
    const levels = [
        { type: 'label', id: 'reasoning-levels', text: t('modelReasoning') },
        { id: '', label: defaultLabel },
    ];
    if (reasoningEffort !== undefined && !efforts.some(item => item.id === reasoningEffort)) {
        levels.push({ id: reasoningEffort, disabled: true, label: `${t('auxiliaryUnavailable')} · ${reasoningEffort}` });
    }
    const selectModel = useCallback((key) => {
        if (id === undefined && key === 'automatic')
            void write(setting, { model: key });
        else if (id !== undefined && (key === 'primary' || key === 'auxiliary'))
            void write(setting, { id, model: key });
        else {
            const selected = routes.get(key);
            /* v8 ignore next -- every selectable exact route comes from this catalog */
            if (selected !== undefined)
                void write(setting, { ...selection, model: selected.route });
        }
    }, [id, routes, selection, setting, write]);
    const selectEffort = useCallback((key) => {
        void write(setting, selection, key);
    }, [selection, setting, write]);
    return (_jsxs("div", { className: css.auxiliaryRow, "data-auxiliary-slot": id, children: [_jsx("span", { children: label }), _jsx(PreferenceMenu, { label: label, items: [...models, ...groups], value: current, busy: rowBusy, hint: id === undefined ? t('auxiliaryAutomaticHint') : undefined, disabled: Boolean(disabled), onSelect: selectModel }), _jsx(PreferenceMenu, { label: `${label} · ${t('modelReasoning')}`, value: reasoningEffort ?? '', items: [...levels, ...efforts.map(item => ({ id: item.id, label: item.name }))], disabled: Boolean(disabled) || !canSelectEffort, busy: rowBusy && canSelectEffort, onSelect: selectEffort })] }));
}
/**
 * Edit the shared default or the tasks of a single plugin. A model change clears that row's effort.
 * @param props - Confirmed settings, available models and revision-checked writer.
 * @returns The default and the tasks registered by running plugins.
 */
export function AuxiliaryModels({ tasks, data, readOnly, loading, t, reload, slotLabel, pickerGroups, save, schema }) {
    const [refreshing, setRefreshing] = useState(false);
    const [refreshError, setRefreshError] = useState(null);
    const [writes, setWrites] = useState(() => new Map());
    const refresh = async () => {
        setRefreshing(true);
        setWrites(new Map());
        try {
            setRefreshError(await reload());
        }
        catch {
            setRefreshError(t('auxiliaryUnconfirmed'));
        }
        finally {
            setRefreshing(false);
        }
    };
    const writing = [...writes.values()].some(status => status.kind === 'saving');
    const busy = refreshing || writing;
    const retry = (_jsx("button", { type: "button", className: css.textAction, disabled: busy, onClick: () => { void refresh(); }, children: t('retry') }));
    const heading = tasks ? t('title') : t('auxiliaryModels');
    const write = useCallback(async (setting, selection, effort) => {
        const { ns, revision } = setting;
        const publish = (status) => { setWrites(current => new Map(current).set(ns, status)); };
        publish({ kind: 'saving', revision, pending: { ...selection, reasoningEffort: effort || undefined } });
        try {
            const outcome = await save(setting, edits(selection.model, effort));
            if (outcome.kind === 'written') {
                setWrites((current) => {
                    const next = new Map(current);
                    next.delete(ns);
                    return next;
                });
            }
            else if (outcome.kind === 'refused')
                publish({ kind: 'failed', message: outcome.message, stale: false, revision });
            else
                publish({ kind: 'failed', message: t(outcome.kind === 'conflict' ? 'auxiliaryConflict' : 'auxiliaryUnconfirmed'), stale: true, revision });
        }
        catch {
            publish({ kind: 'failed', message: t('auxiliaryUnconfirmed'), stale: true, revision });
        }
    }, [save, t]);
    if (!data)
        return null;
    if ('error' in data)
        return _jsxs("p", { role: "alert", className: css.error, children: [t('auxiliaryModels'), " \u00B7 ", data.error, " ", retry] });
    const { catalog, namespace } = data;
    const shared = preference(schema, namespace);
    const fields = (setting, task) => {
        const status = writes.get(setting.ns);
        const saving = status?.kind === 'saving';
        const pending = saving && status.revision === setting.revision ? status.pending : undefined;
        let failure;
        if (status?.kind === 'failed' && setting.revision <= status.revision)
            failure = status;
        let label = t('auxiliaryDefaultModel');
        if (task)
            label = task.id === 'session-title' ? t('sessionTitleModel') : slotLabel(task.label);
        return {
            setting, failure, defaultEffort: task?.defaultEffort,
            label,
            selection: pending ?? (task ? preference(schema, setting, task) : shared),
            busy: saving || loading,
            disabled: readOnly || loading || refreshing || refreshError !== null || saving || failure?.stale,
        };
    };
    const rows = tasks?.map(task => fields(task.namespace, task)) ?? [fields(namespace)];
    const routes = new Map();
    const groups = [];
    for (const group of pickerGroups(catalog.groups)) {
        groups.push({ type: 'label', id: `provider:${group.id}`, text: group.name });
        for (const model of group.models) {
            const route = { provider: group.id, model: model.id };
            const key = keyOf(route);
            routes.set(key, { route, model });
            groups.push({ id: key, label: `${model.name} · ${group.name}` });
        }
    }
    return (_jsxs("section", { className: `${css.rowCard} ${css.auxiliary}`, "data-plugin-models": tasks ? true : undefined, "aria-label": heading, "aria-busy": busy || loading, children: [_jsxs("div", { className: css.sectionHeader, children: [_jsx("h3", { className: css.rowName, children: heading }), _jsx("p", { className: css.advancedHint, children: tasks ? t('taskModelHint') : t('auxiliaryHint') })] }), rows.map(row => _jsx(PreferenceRow, { ...row, shared: shared, catalog: catalog, routes: routes, groups: groups, t: t, write: write }, row.setting.ns)), tasks && readOnly && _jsx("p", { className: css.notice, children: t('readOnly') }), writing && _jsx("p", { className: css.advancedHint, role: "status", children: t('applying') }), tasks?.some(task => task.notice === 'history') && _jsx("p", { className: css.advancedHint, children: t('timelinePrivacy') }), tasks?.some(task => task.notice === 'fullAccess') && _jsx("p", { className: css.advancedHint, children: t('reviewPermission') }), tasks?.some(task => task.notice === 'sessionLog') && _jsx("p", { className: css.advancedHint, children: t('titlePrivacy') }), catalog.failures.length > 0 && _jsxs("p", { className: css.notice, children: [t('auxiliaryPartial'), " \u00B7 ", catalog.failures.map(item => item.name).join(', '), " ", retry] }), refreshError !== null && _jsxs("p", { className: css.error, role: "alert", children: [refreshError, " ", retry] }), rows.map(({ setting, failure, label }) => failure && (_jsxs("p", { className: css.error, role: "alert", children: [rows.length > 1 && `${label} · `, failure.message, " ", retry] }, setting.ns)))] }));
}
//# sourceMappingURL=AuxiliaryModels.js.map