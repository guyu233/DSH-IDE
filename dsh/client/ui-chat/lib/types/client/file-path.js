import { listedWorkingDirectory, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
/**
 * Bind path resolution to the originating Session without capturing its current directory.
 * @param ctx - Chat plugin context.
 * @param sessionId - Original Session identity.
 * @returns Resolver that reads the Session's listed working directory at each call.
 */
export function sessionFilePath(ctx, sessionId) {
    return path => resolveWorkspacePath(listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId), path);
}
//# sourceMappingURL=file-path.js.map