import { sessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories';
import { resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
/**
 * Bind a toolview's path reader to its originating Session.
 * @param ctx - Tool plugin context.
 * @returns Existing Slot registration's inject callback.
 */
export function toolFileInject(ctx) {
    return sessionId => ({
        resolveFilePath: path => resolveWorkspacePath(sessionDirectory(ctx.sessions, sessionId), path),
    });
}
//# sourceMappingURL=file-menu.js.map