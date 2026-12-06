import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** User controls for the default subagent route and model-selectable delegation in every session. */
import { useCallback, useId, useState } from 'react';
import { IconChevronDownOutlineRegular, Menu, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './SubagentModelSelectionFields.module.css';
import fieldCss from './SubagentDefaultModelField.module.css';
/** Candidates split into advertised provider groups and stored routes no adapter advertises. */
function groupCandidates(candidates) {
    const groups = new Map();
    const unavailable = [];
    for (const candidate of candidates) {
        if (!candidate.available) {
            unavailable.push(candidate);
            continue;
        }
        const group = groups.get(candidate.provider);
        if (group === undefined) {
            groups.set(candidate.provider, {
                providerName: candidate.providerName,
                candidates: [candidate],
            });
        }
        else {
            group.candidates.push(candidate);
        }
    }
    return { groups, unavailable };
}
/**
 * Render the default route, the default-off preference, and its exact adapter-route choices.
 * @param props - locale copy, the card snapshot, and its actions.
 * @returns the default model, model permission, and route choices inside the shared card.
 */
export function SubagentModelSelectionFields(props) {
    const { t, state, selectDefault } = props;
    const defaultId = useId();
    const [open, setOpen] = useState(false);
    const disabled = !state.writable || state.saving;
    if (open && disabled)
        setOpen(false);
    const { groups: availableGroups, unavailable } = groupCandidates(state.candidates);
    const defaults = groupCandidates(state.defaultCandidates);
    const inherit = t('subagentDefaultModelInherit');
    const defaultKey = state.defaultKey ?? '';
    const items = [{ id: '', label: inherit }];
    let defaultLabel = inherit;
    for (const [provider, group] of defaults.groups) {
        items.push({ type: 'label', id: `provider:${provider}`, text: group.providerName });
        for (const model of group.candidates) {
            const fullName = `${model.modelName} · ${group.providerName}`;
            items.push({ id: model.key, label: (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", title: model.modelName, children: model.modelName }), _jsx("span", { className: fieldCss.srOnly, children: fullName })] })) });
            if (model.key === defaultKey)
                defaultLabel = fullName;
        }
    }
    if (defaults.unavailable.length > 0) {
        items.push({ type: 'label', id: 'unavailable', text: t('subagentModelSelectionUnavailableGroup') });
        for (const model of defaults.unavailable) {
            const label = `${model.provider}/${model.model}`;
            items.push({ id: model.key, label });
            if (model.key === defaultKey)
                defaultLabel = label;
        }
    }
    const renderCandidate = (candidate) => (_jsxs("label", { className: css.model, children: [_jsx("input", { type: "checkbox", checked: candidate.selected, disabled: !state.writable || state.saving, onChange: () => { props.toggleModel(candidate.key); } }), _jsxs("span", { children: [_jsx("span", { className: css.modelName, children: candidate.modelName }), _jsx("span", { className: css.route, children: `${candidate.providerName} · ${candidate.provider}/${candidate.model}` })] }), !candidate.available
                ? _jsx("span", { className: css.unavailable, children: t('subagentModelSelectionUnavailable') })
                : null] }, candidate.key));
    const catalogFeedback = (_jsxs(_Fragment, { children: [state.catalogStatus === 'loading'
                ? _jsx("p", { className: css.notice, role: "status", children: t('subagentModelSelectionLoading') })
                : null, state.catalogStatus === 'error'
                ? (_jsxs("div", { className: css.catalogError, role: "alert", children: [_jsx("span", { children: t('subagentModelSelectionLoadFailed') }), _jsx("button", { type: "button", disabled: state.saving, onClick: props.retryCatalog, children: t('subagentModelSelectionRetry') })] }))
                : null, state.catalogPartial
                ? _jsx("p", { className: css.notice, children: t('subagentModelSelectionPartial') })
                : null] }));
    const closeMenu = useCallback(() => { setOpen(false); }, []);
    const selectDefaultRoute = useCallback((key) => {
        setOpen(false);
        if (key !== defaultKey)
            selectDefault(key === '' ? undefined : key);
    }, [defaultKey, selectDefault]);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: css.toggleRow, children: [_jsxs("div", { className: css.permission, children: [_jsx("label", { id: `${defaultId}-label`, htmlFor: defaultId, children: t('subagentDefaultModel') }), _jsx("p", { className: css.hint, id: `${defaultId}-hint`, children: t('subagentDefaultModelHint') })] }), _jsx(Menu, { className: fieldCss.anchor, portal: true, align: "end", autoFocus: true, minWidthFromAnchor: true, open: open, onClose: closeMenu, items: items, selectedId: defaultKey, onSelect: selectDefaultRoute, anchor: (_jsxs("button", { type: "button", id: defaultId, className: fieldCss.select, disabled: disabled, "aria-haspopup": "menu", "aria-expanded": open, "aria-labelledby": `${defaultId}-label ${defaultId}-value`, "aria-describedby": `${defaultId}-hint`, onClick: () => { setOpen(!open); }, children: [_jsx("span", { id: `${defaultId}-value`, className: fieldCss.value, children: defaultLabel }), _jsx(IconChevronDownOutlineRegular, { size: 12, className: fieldCss.chevron })] })) })] }), !state.enabled && catalogFeedback, _jsxs("div", { className: css.permission, children: [_jsxs("div", { className: css.toggleRow, children: [_jsx("span", { className: css.toggleLabel, children: t('subagentModelSelectionToggle') }), _jsx(Switch, { checked: state.enabled, label: t('subagentModelSelectionToggle'), disabled: !state.writable || state.saving, onChange: props.toggleEnabled })] }), _jsx("p", { className: css.hint, children: t(state.enabled ? 'subagentModelSelectionChoose' : 'subagentModelSelectionOff') })] }), state.enabled
                ? (_jsxs("div", { className: css.selection, children: [catalogFeedback, state.candidates.length > 0
                            ? (_jsxs("fieldset", { className: css.models, children: [_jsx("legend", { children: t('subagentModelSelectionAllowed') }), [...availableGroups].map(([provider, group]) => (_jsxs("div", { className: css.modelGroup, children: [_jsx("div", { className: css.providerName, children: group.providerName }), group.candidates.map(renderCandidate)] }, provider))), unavailable.length > 0
                                        ? (_jsxs("div", { className: css.modelGroup, children: [_jsx("div", { className: css.providerName, children: t('subagentModelSelectionUnavailableGroup') }), unavailable.map(renderCandidate)] }))
                                        : null] }))
                            : state.catalogStatus === 'ready'
                                ? _jsx("p", { className: css.notice, children: t('subagentModelSelectionEmpty') })
                                : null, state.invalid ? _jsx("p", { className: css.invalid, children: t('subagentModelSelectionRequired') }) : null] }))
                : null, state.conflicted
                ? _jsx("p", { className: css.conflict, role: "status", children: t('subagentModelSelectionConflict') })
                : null] }));
}
//# sourceMappingURL=SubagentModelSelectionFields.js.map