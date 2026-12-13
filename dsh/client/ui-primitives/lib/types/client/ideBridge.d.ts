/** Human-UI: open a file in the IDE editor. */
export declare const DSH_IDE_OPEN_FILE = "dsh.ide.openFile";
/** Human-UI: open a diff in the IDE DiffEditor. */
export declare const DSH_IDE_SHOW_DIFF = "dsh.ide.showDiff";
/** Human-UI: create a stock Terminal. */
export declare const DSH_IDE_NEW_TERMINAL = "dsh.ide.newTerminal";
/** Outcome of one awaited command dispatch. */
export interface IdeCommandResult {
    /** True when the IDE registered the command and it ran without throwing. */
    readonly ok: boolean;
    /** Failure text when `ok` is false. */
    readonly error?: string;
}
/**
 * Dispatch a workbench command into the IDE shell.
 * @returns whether the bridge accepted the call (IDE present).
 */
export declare function runIdeCommand(id: string, ...args: unknown[]): boolean;
/**
 * Dispatch a workbench command and wait for the IDE's receipt.
 *
 * {@link runIdeCommand} reports only that the bridge accepted the call, so a
 * missing or throwing workbench command looked identical to a success. This
 * variant resolves with the real outcome (IDE-DEF-33). It resolves `{ ok: false }`
 * on timeout or when no IDE bridge is present, so callers can always surface a
 * failure instead of silently doing nothing.
 *
 * @param id - workbench command id.
 * @param timeoutMs - receipt budget; the IDE answers after the command settles.
 * @param args - command arguments.
 * @returns the command outcome.
 */
export declare function runIdeCommandAwaitAck(id: string, timeoutMs?: number, ...args: unknown[]): Promise<IdeCommandResult>;
/**
 * Open a workspace path in the IDE editor (with optional line / end line).
 * @returns whether the IDE bridge handled the open.
 */
export declare function openIdeFile(path: string, options?: {
    line?: number;
    endLine?: number;
    column?: number;
}): boolean;
/**
 * Open a text diff in the IDE DiffEditor.
 * @returns whether the IDE bridge handled the open.
 */
export declare function showIdeDiff(args: {
    path: string;
    modified: string;
    original?: string;
    title?: string;
}): boolean;
/**
 * Create a new IDE terminal, optionally with cwd.
 * @returns whether the IDE bridge handled the open.
 */
export declare function openIdeTerminal(cwd?: string): boolean;
//# sourceMappingURL=ideBridge.d.ts.map