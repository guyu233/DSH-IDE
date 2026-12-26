/**
 * Bind the workspace search to one Remote face.
 * @param remote - the Client Remote face carrying the `workspaceFiles` namespace.
 * @returns the search the tree's face performs.
 */
export function createSearch(remote) {
    return (sessionId, location, request, signal) => remote.workspaceFiles.search(sessionId, location, request, signal);
}
//# sourceMappingURL=search-workspace.js.map