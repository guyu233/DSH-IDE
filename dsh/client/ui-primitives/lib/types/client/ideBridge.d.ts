/** Human-UI: open a file in the IDE editor. */
export declare const DSH_IDE_OPEN_FILE = "dsh.ide.openFile";
/** Human-UI: open a diff in the IDE DiffEditor. */
export declare const DSH_IDE_SHOW_DIFF = "dsh.ide.showDiff";
/** Human-UI: create a stock Terminal. */
export declare const DSH_IDE_NEW_TERMINAL = "dsh.ide.newTerminal";
/** Human-UI: open a URL in the Workbench native browser editor. */
export declare const DSH_IDE_OPEN_BROWSER = "dsh.ide.openBrowser";
/** Outcome of one bus command dispatch. */
export interface IdeCommandResult {
    /** True when the IDE registered the command and it ran without throwing. */
    readonly ok: boolean;
    /** Failure text when `ok` is false. */
    readonly error?: string;
    /** Frozen top-level error code (08 §3.2) when `ok` is false. */
    readonly code?: string;
}
/**
 * Dispatch a workbench command over the bridge bus.
 * Resolves with the real outcome: `{ok:true}` means the command ran;
 * a failure carries the server's code/message (never a fake success).
 */
export declare function runIdeCommand(id: string, ...args: unknown[]): Promise<IdeCommandResult>;
/**
 * Back-compat alias for the old IDE-DEF-33 receipt API: the bus response is
 * the receipt now (the ack event is gone). `timeoutMs` is the local budget.
 */
export declare function runIdeCommandAwaitAck(id: string, timeoutMs?: number, ...args: unknown[]): Promise<IdeCommandResult>;
/**
 * Open a workspace path in the IDE editor (with optional line / end line).
 */
export declare function openIdeFile(path: string, options?: {
    line?: number;
    endLine?: number;
    column?: number;
}): Promise<IdeCommandResult>;
/**
 * Open a text diff in the IDE DiffEditor.
 */
export declare function showIdeDiff(args: {
    path: string;
    modified: string;
    original?: string;
    title?: string;
}): Promise<IdeCommandResult>;
/**
 * Create a new IDE terminal, optionally with cwd.
 */
export declare function openIdeTerminal(cwd?: string): Promise<IdeCommandResult>;
/** Open a URL in the Workbench browser editor; no URL activates the latest tab. */
export declare function openIdeBrowser(url?: string): Promise<IdeCommandResult>;
//# sourceMappingURL=ideBridge.d.ts.map