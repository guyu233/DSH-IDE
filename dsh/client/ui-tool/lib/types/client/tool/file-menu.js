import { listedWorkingDirectory, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
/**
 * Bind a toolview's path reader to its originating Session.
 * @param ctx - Tool plugin context.
 * @returns Existing Slot registration's inject callback.
 */
export function toolFileInject(ctx) {
    return sessionId => ({
        resolveFilePath: path => resolveWorkspacePath(listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId), path),
    });
}
//# sourceMappingURL=file-menu.js.map