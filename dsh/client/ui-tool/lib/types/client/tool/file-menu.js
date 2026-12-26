import { listedWorkingDirectory, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
// Tool results record no host of their own, so file menus use the Session's current execution host.
// TODO: Read the host from block.meta once tool results record it.
function activeExecutionHost(ctx, sessionId) {
    return ctx.sessions.binding(sessionId)?.session.projections.faceOf('workingDirectoryHost').getSnapshot() ?? undefined;
}
/**
 * Bind a toolview's path and host reader to its originating Session.
 * @param ctx - Tool plugin context.
 * @returns Existing Slot registration's inject callback.
 */
export function toolFileInject(ctx) {
    return sessionId => ({
        resolveFilePath: (path) => {
            const host = activeExecutionHost(ctx, sessionId);
            const cwd = host?.cwd ?? listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId);
            return resolveWorkspacePath(cwd, path);
        },
        resolveFileHost: () => activeExecutionHost(ctx, sessionId)?.id,
    });
}
/**
 * Build the file target when a tool row's menu opens.
 * @param sessionId - Session that owns the tool call.
 * @param path - Recorded tool path.
 * @param resolveFilePath - Resolve against the active directory.
 * @param resolveFileHost - Read the active execution host, absent for local files.
 * @param line - Line the row shows, when it names one.
 * @returns The menu target with an absolute path.
 */
export function toolFileTarget(sessionId, path, resolveFilePath, resolveFileHost, line) {
    const hostId = resolveFileHost?.();
    return {
        kind: 'file',
        value: {
            sessionId, path: resolveFilePath(path), ...hostId === undefined ? {} : { hostId }, ...line === undefined ? {} : { line },
        },
    };
}
//# sourceMappingURL=file-menu.js.map