/**
 * Remote access policy for the EditorPeer principal.
 *
 * The Host's `remoteAccess` service decides every non-owner Remote call. An
 * editor is a first-class local surface (main-process credential, no renderer
 * exposure), so it receives the same Remote surface as the owner. The policy
 * enumerates the live Remote endpoints and resource identities instead of
 * hard-coding a method list that would drift with DSH.
 */
export function installEditorAccessPolicy(ctx, trace) {
	ctx.inject(['remoteAccess', 'typert', 'sessions', 'workspaceRegistry'], (scope) => {
		const { remoteAccess, typert, sessions, workspaceRegistry } = scope
		/**
		 * Recomputed per bindings() call: the contract is "live Remote endpoints",
		 * and a sibling plugin loaded after this one must not stay invisible to the
		 * editor principal for the rest of the process lifetime.
		 */
		const actionsOf = () => {
			const endpoints = new Set()
			const descriptors = [
				...(typert.local?.list?.() ?? []),
				...(typert.remotes?.list?.() ?? []),
			]
			for (const descriptor of descriptors) {
				if (typeof descriptor?.namespace === 'string' && typeof descriptor?.method === 'string') {
					endpoints.add(`${descriptor.namespace}/${descriptor.method}`)
				}
			}
			for (const record of typert.listPackages?.({ face: 'host' }) ?? []) {
				for (const event of record?.model?.events ?? []) {
					if (typeof event?.name === 'string') endpoints.add(`event:${event.name}`)
				}
			}
			return [...endpoints]
		}

		const policy = {
			bindings() {
				const all = actionsOf()
				const bindings: any[] = [{ role: { name: 'editor-global', resource: 'global', actions: all }, resource: { kind: 'global' } }]
				for (const session of sessions.list?.() ?? []) {
					if (typeof session?.id === 'string') {
						bindings.push({ role: { name: 'editor-session', resource: 'session', actions: all }, resource: { kind: 'session', id: session.id } })
					}
				}
				for (const workspace of workspaceRegistry.list?.() ?? []) {
					if (typeof workspace?.id === 'string') {
						bindings.push({ role: { name: 'editor-workspace', resource: 'workspace', actions: all }, resource: { kind: 'workspace', id: workspace.id } })
					}
				}
				return bindings
			},
			explain(request) {
				return `dsh-ide editor access: ${request.action}`
			},
		}

		// Scoped to the inject context: a remoteAccess/typert flap re-runs this
		// callback, and only an inject-scoped effect is disposed before the next
		// policy registration.
		scope.effect(() => remoteAccess.registerPolicy('editor', policy), 'dsh-ide: editor remote access')
		trace(`editor remote access policy registered (${actionsOf().length} actions)`)
	})
}
