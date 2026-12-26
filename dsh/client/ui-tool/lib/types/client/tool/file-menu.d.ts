/** Tool-owned path and host resolution supplied by the existing toolview registration. */
import type { Context } from '@deepseek-ai/cordis';
import type { ContextMenuTarget } from '@deepseek-ai/dsh-client-ui-context-menu/client';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
/** File paths are resolved when a gesture begins, not when the Slot is mounted. */
export interface ToolFileInjected {
    /** Resolve an argument from the live Session directory. @param path - Recorded path. @returns Host path. */
    resolveFilePath: (path: string) => string;
    /** Read the active non-local execution host id at gesture time. */
    resolveFileHost?: () => string | undefined;
}
/**
 * Bind a toolview's path and host reader to its originating Session.
 * @param ctx - Tool plugin context.
 * @returns Existing Slot registration's inject callback.
 */
export declare function toolFileInject(ctx: Context): (sessionId: SessionId) => ToolFileInjected;
/**
 * Build the file target when a tool row's menu opens.
 * @param sessionId - Session that owns the tool call.
 * @param path - Recorded tool path.
 * @param resolveFilePath - Resolve against the active directory.
 * @param resolveFileHost - Read the active execution host, absent for local files.
 * @param line - Line the row shows, when it names one.
 * @returns The menu target with an absolute path.
 */
export declare function toolFileTarget(sessionId: SessionId, path: string, resolveFilePath: ToolFileInjected['resolveFilePath'], resolveFileHost: ToolFileInjected['resolveFileHost'], line?: number): ContextMenuTarget;
//# sourceMappingURL=file-menu.d.ts.map