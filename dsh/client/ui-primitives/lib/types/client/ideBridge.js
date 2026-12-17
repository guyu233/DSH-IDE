/**
 * Same-window handoff from DSH client UI to DSH-IDE workbench commands
 * (`window.__DSH_IDE__.request` → `POST /dsh-ide/ide/bus` clientRequestSchema envelope).
 *
 * W3 bridge bus: one request envelope in, one serverResponseSchema envelope out
 * (result = {ok:true,value} | {ok:false,error:{code,message,details}}).
 */
import { isDshIdeShell } from "./floatingPortalRoot.js";
/** Human-UI: open a file in the IDE editor. */
export const DSH_IDE_OPEN_FILE = 'dsh.ide.openFile';
/** Human-UI: open a diff in the IDE DiffEditor. */
export const DSH_IDE_SHOW_DIFF = 'dsh.ide.showDiff';
/** Human-UI: create a stock Terminal. */
export const DSH_IDE_NEW_TERMINAL = 'dsh.ide.newTerminal';
function bridge() {
    return globalThis.__DSH_IDE__;
}
function unavailable() {
    return { ok: false, error: 'IDE bridge is not available', code: 'surface-unavailable' };
}
async function dispatch(id, args, timeoutMs) {
    if (!isDshIdeShell())
        return unavailable();
    const api = bridge();
    if (typeof api?.request !== 'function')
        return unavailable();
    const result = await api.request(id, { args }, timeoutMs === undefined ? undefined : { timeoutMs });
    if (result !== null && typeof result === 'object' && result.ok === true)
        return { ok: true };
    const error = result?.error;
    return {
        ok: false,
        error: typeof error?.message === 'string' ? error.message : 'command failed',
        ...(typeof error?.code === 'string' ? { code: error.code } : {}),
    };
}
/**
 * Dispatch a workbench command over the bridge bus.
 * Resolves with the real outcome: `{ok:true}` means the command ran;
 * a failure carries the server's code/message (never a fake success).
 */
export function runIdeCommand(id, ...args) {
    return dispatch(id, args);
}
/**
 * Back-compat alias for the old IDE-DEF-33 receipt API: the bus response is
 * the receipt now (the ack event is gone). `timeoutMs` is the local budget.
 */
export function runIdeCommandAwaitAck(id, timeoutMs = 5000, ...args) {
    return dispatch(id, args, timeoutMs);
}
/**
 * Open a workspace path in the IDE editor (with optional line / end line).
 */
export function openIdeFile(path, options) {
    const detail = { path };
    if (options?.line !== undefined)
        detail.line = options.line;
    if (options?.endLine !== undefined)
        detail.endLine = options.endLine;
    if (options?.column !== undefined)
        detail.column = options.column;
    return runIdeCommand(DSH_IDE_OPEN_FILE, detail);
}
/**
 * Open a text diff in the IDE DiffEditor.
 */
export function showIdeDiff(args) {
    return runIdeCommand(DSH_IDE_SHOW_DIFF, args);
}
/**
 * Create a new IDE terminal, optionally with cwd.
 */
export function openIdeTerminal(cwd) {
    return cwd !== undefined && cwd.length > 0
        ? runIdeCommand(DSH_IDE_NEW_TERMINAL, { cwd })
        : runIdeCommand(DSH_IDE_NEW_TERMINAL);
}
//# sourceMappingURL=ideBridge.js.map