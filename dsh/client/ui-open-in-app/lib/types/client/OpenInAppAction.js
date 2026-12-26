import { jsx as _jsx } from "react/jsx-runtime";
import { useCallback } from 'react';
import { APP_LABEL_KEY } from './applications.js';
import { OpenTargetButton } from './OpenTargetButton.js';
/**
 * Adapt the installed directory catalog to the shared opening control.
 * @param props - displayed directory, optional execution host, installed catalog, launch operations, and the announcement seat.
 * @returns the shared control, or null for a non-local host or without an eligible application.
 */
export function OpenInAppAction(props) {
    const { absolutePath, hostId, useOpenInAppApps, useOpenInAppChoice, t, launch, choose } = props;
    const available = useOpenInAppApps(apps => apps);
    const choice = useOpenInAppChoice(id => id);
    const operation = props.useOpenInAppLaunch(value => value);
    const shortcut = props.useShortcuts(rows => rows.find(row => row.id === 'workspace.openLocal'));
    const apps = (available ?? []).flatMap((id) => {
        const key = APP_LABEL_KEY[id];
        return key === undefined ? [] : [{ id, name: t(key), icon: props.iconUrl(id) }];
    });
    const preferred = apps.find(app => app.id === choice) ?? apps[0];
    const execute = useCallback(async (gesture) => {
        /* v8 ignore next -- the control renders only when an application can open the directory */
        if (preferred === undefined)
            return { kind: 'skipped' };
        const id = gesture.kind === 'application' ? gesture.id : preferred.id;
        const outcome = await launch(id, absolutePath);
        if (outcome.kind === 'opened' && gesture.kind === 'application')
            choose(id);
        return outcome;
    }, [absolutePath, choose, launch, preferred]);
    if (hostId !== undefined || preferred === undefined)
        return null;
    return (_jsx(OpenTargetButton, { kind: "directory", applications: apps, defaultId: preferred.id, failed: false, t: t, busy: operation.phase === 'busy', shortcut: shortcut, report: props.report, execute: execute }, absolutePath));
}
//# sourceMappingURL=OpenInAppAction.js.map