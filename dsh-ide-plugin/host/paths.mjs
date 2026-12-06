/**
 * Stable door URL table (single source of truth for Host + IDE `DSH_DOOR`).
 * Tickets never travel in query strings — only Authorization.
 */
export const DOOR_ROOT = '/dsh-ide'

export const DOOR_PATHS = Object.freeze({
	hello: `${DOOR_ROOT}/hello`,
	render: `${DOOR_ROOT}/render`,
	asset: `${DOOR_ROOT}/asset`,
	api: `${DOOR_ROOT}/api`,
	web: `${DOOR_ROOT}/web`,
	routes: `${DOOR_ROOT}/routes`,
	ws: `${DOOR_ROOT}/ws`,
	/** Open-in-app shaped availability (always this plugin's IDE when Host is ready). */
	apps: `${DOOR_ROOT}/apps`,
	/**
	 * Open-in-app shaped launch: POST `{ "app": "dsh-ide", "path": "<abs dir>" }`.
	 * Same role as official `/open-in-app/open`, targeting this plugin's IDE.
	 */
	launch: `${DOOR_ROOT}/launch`,
	/** IDE long-poll: take one Host→IDE capability job (or null on timeout). */
	inbox: `${DOOR_ROOT}/ide/inbox`,
	/** IDE posts the result of a capability job. */
	result: `${DOOR_ROOT}/ide/result`,
})

export function isDoorPath(path) {
	for (const doorPath of Object.values(DOOR_PATHS)) {
		if (path === doorPath || path.startsWith(`${doorPath}/`)) return true
	}
	return false
}
