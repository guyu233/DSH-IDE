import { resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
import { sessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories';
/**
 * Bind path resolution to the originating Session without capturing its current directory.
 * @param ctx - Chat plugin context.
 * @param sessionId - Original Session identity.
 * @returns Resolver using the live working directory, falling back to the workspace root.
 */
export function sessionFilePath(ctx, sessionId) {
    return path => resolveWorkspacePath(sessionDirectory(ctx.sessions, sessionId), path);
}
//# sourceMappingURL=file-path.js.map