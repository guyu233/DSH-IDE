/**
 * The DSH state home both the trace sink and the EditorPeer discovery files use.
 *
 * A plugin must not scatter state into the user home when the Host runs with a
 * custom `DSH_HOME`; one resolver keeps every file under the same root.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

/** `DSH_HOME` when set and non-blank, else `~/.dsh`. */
export function dshHome(env = process.env) {
	const fromEnv = env.DSH_HOME
	if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim()
	return join(homedir(), '.dsh')
}
