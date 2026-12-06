import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Input-type declarations shared by the DeepSeek and pi-ai catalog editors. */
import { useCallback } from 'react';
import { Checkbox } from '@deepseek-ai/dsh-client-ui-primitives/client';
import styles from './ModelsSection.module.css';
/**
 * Edit one of the two input types this row can declare.
 * @param props - the modality, the row's current set, and the row replacement action.
 * @returns the checkbox for that modality.
 */
function InputTypeCheckbox({ modality, selected, disabled, model, field, t, onChange }) {
    const isChecked = selected.includes(modality);
    const toggle = useCallback((checked) => {
        const nextSelected = ['text', 'image'].filter(value => value === modality ? checked : selected.includes(value));
        const next = { ...model, [field]: nextSelected };
        // DeepSeek rejects image request limits on a text-only model.
        if (field === 'inputModalities' && !nextSelected.includes('image')) {
            Reflect.deleteProperty(next, 'imagePixelBudget');
            Reflect.deleteProperty(next, 'imageTargetBytes');
        }
        onChange(next);
    }, [field, modality, model, onChange, selected]);
    return (_jsx(Checkbox, { label: t(modality === 'text' ? 'modelInputText' : 'modelInputImage'), checked: isChecked, disabled: disabled || (selected.length === 1 && isChecked), onChange: toggle }));
}
/**
 * Edit a nonempty set of input types, displaying inherited types before an override exists.
 * @param props - model declaration and row replacement action.
 * @returns the labeled text and image checkboxes.
 */
export function ModelInputTypes({ model, field, position, disabled, fallback, t, onChange }) {
    const modalities = model[field];
    const selected = Array.isArray(modalities) && modalities.length > 0 ? modalities : fallback ?? ['text'];
    return (_jsxs("fieldset", { className: styles['modelInputTypes'], "aria-label": `${t('modelInputTypes')} ${String(position)}`, children: [_jsx("legend", { className: styles['modelFieldLabel'], children: t('modelInputTypes') }), _jsx("div", { className: styles['modelInputChoices'], children: ['text', 'image'].map(modality => (_jsx(InputTypeCheckbox, { modality: modality, selected: selected, disabled: disabled, model: model, field: field, t: t, onChange: onChange }, modality))) })] }));
}
//# sourceMappingURL=ModelInputTypes.js.map