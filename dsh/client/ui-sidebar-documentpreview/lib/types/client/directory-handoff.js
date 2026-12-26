import { relativeDirectoryUnder, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path';
/** The `files` page's kind. Spelled here, not imported: that page ships in a plugin this one loads without. */
export const FILES_PAGE_KIND = 'files';
/**
 * Whether the file browser of one panel can reveal a directory address.
 * @param file - the session and workspace path the tab's address names.
 * @param sessionId - the Session the panel shows.
 * @param directory - that Session's workspace root, when known.
 * @param hostId - Active execution host ID, omitted for a local tree.
 * @returns whether the address names a directory the panel's workspace tree can expand to.
 */
export function revealableDirectory(file, sessionId, directory, hostId) {
    if (file.sessionId !== sessionId || file.hostId !== hostId || directory === undefined)
        return false;
    return relativeDirectoryUnder(directory, resolveWorkspacePath(directory, file.path)) !== undefined;
}
//# sourceMappingURL=directory-handoff.js.map