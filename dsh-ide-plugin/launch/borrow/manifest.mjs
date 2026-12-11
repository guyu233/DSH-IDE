/**
 * Borrow manifest read (runtime-safe).
 *
 * Reading the last written manifest is a hot-path need (launch overlays the
 * borrow env from it), so it must not drag the install-time materialize
 * machinery — and its catalog/electron/shim dependencies — into the plugin's
 * apply-time module closure.
 */
import { readFileSync } from 'node:fs'
import { borrowManifestPath } from './paths.mjs'

/** Read the last written borrow manifest, if any. */
export function readBorrowManifest(env = process.env) {
	try {
		return JSON.parse(readFileSync(borrowManifestPath(env), 'utf8'))
	} catch {
		return null
	}
}
