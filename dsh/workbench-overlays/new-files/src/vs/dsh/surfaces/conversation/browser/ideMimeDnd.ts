/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * IDE MIME DnD adapter (G17 / IDE-DEF-10/22/23), wave-3 canonical home.
 *
 * Migrated from `packages/host/catalog/src/50-face-dnd.ts` (M5 ownership audit:
 * pure browser IDE MIME decode + capture-phase drop adapter belongs to the
 * Workbench conversation surface, beside the IDE MIME producers in
 * `vs/platform/dnd`). Zero imports: this file is also embedded at build time
 * into the Desktop catalog bundle (`packages/host/scripts/build-catalog-client.mjs`)
 * so Desktop and IDE share ONE implementation.
 *
 * The adapter receives the bridge-shaped object (`addFileReference`,
 * `getAttachBlocker`, `queueAttach`, `request`) — the same C4 DTO shape the
 * Host catalog passes to its own copy. It never reads `__DSH_IDE__` directly
 * while a bridge was passed in.
 */

export const IDE_DND_MIME = {
	EDITORS: 'CodeEditors',
	RESOURCES: 'ResourceURLs',
	INTERNAL_URI_LIST: 'application/vnd.code.uri-list',
	CODE_FILES: 'CodeFiles',
	URI_LIST: 'text/uri-list',
	RESOURCE_KINDS: 'application/vnd.dsh-ide.resource-kinds',
}

export interface IDshDndBridge {
	addFileReference?(request: { path: string; kind: 'file' | 'folder'; lineStart?: number; lineEnd?: number }): boolean
	getAttachBlocker?(): string | null
	queueAttach?(request: { path: string; kind: 'file' | 'folder'; lineStart?: number; lineEnd?: number; text: string }): boolean
	request?(method: string, payload?: unknown, options?: { timeoutMs?: number }): Promise<unknown>
}

export interface IDshDropReference {
	path: string
	kind: 'file' | 'folder'
	lineStart?: number
	lineEnd?: number
}

/** Bridge used by the installed adapter (set by installIdeMimeDropAdapter). */
let activeBridge: IDshDndBridge | undefined

function normalizeDropPath(path: unknown): string {
	return String(path).replace(/\\/g, '/').replace(/\/+$/u, '')
}

function transferHasType(dataTransfer: any, type: string): boolean {
	const types = dataTransfer?.types
	if (!types) return false
	if (typeof types.contains === 'function') return types.contains(type)
	return Array.from(types).includes(type)
}

export function transferHasIdeResourceMime(dataTransfer: any): boolean {
	if (!dataTransfer) return false
	// Do not claim bare OS `Files` — Desktop ui-attachment owns those.
	return transferHasType(dataTransfer, IDE_DND_MIME.EDITORS)
		|| transferHasType(dataTransfer, IDE_DND_MIME.RESOURCES)
		|| transferHasType(dataTransfer, IDE_DND_MIME.INTERNAL_URI_LIST)
		|| transferHasType(dataTransfer, IDE_DND_MIME.CODE_FILES)
		|| transferHasType(dataTransfer, IDE_DND_MIME.RESOURCE_KINDS)
}

export function isComposerDropTarget(target: any): boolean {
	const el = target instanceof Element ? target : target?.parentElement
	if (!el || typeof el.closest !== 'function') return false
	return el.closest(
		'[data-conversation-content], [data-conversation-region], [data-composer-card], [data-composer-seat], [data-composer-input], [data-composer-dock]',
	) !== null
}

export function parseUriList(text: unknown): string[] {
	if (typeof text !== 'string' || text.length === 0) return []
	const out: string[] = []
	for (const line of text.split(/\r?\n/u)) {
		const trimmed = line.trim()
		if (!trimmed || trimmed.startsWith('#')) continue
		out.push(trimmed)
	}
	return out
}

export function extractSelectionFromFragment(fragment: unknown): { lineStart?: number; lineEnd?: number } {
	if (typeof fragment !== 'string' || fragment.length === 0) return {}
	const lineForm = /^L?(\d+)(?:-L?(\d+))?$/i.exec(fragment)
	if (lineForm) {
		const lineStart = Math.max(1, Number(lineForm[1]))
		const lineEnd = lineForm[2] !== undefined ? Math.max(1, Number(lineForm[2])) : lineStart
		return { lineStart, lineEnd }
	}
	const cellForm = /^(\d+)(?:,\d+)?(?:-(\d+)(?:,\d+)?)?$/.exec(fragment)
	if (cellForm) {
		const lineStart = Math.max(1, Number(cellForm[1]))
		const lineEnd = cellForm[2] !== undefined ? Math.max(1, Number(cellForm[2])) : lineStart
		return { lineStart, lineEnd }
	}
	return {}
}

export function fileUrlToPath(href: string): string | undefined {
	try {
		const url = new URL(href)
		if (url.protocol !== 'file:') return undefined
		let path = decodeURIComponent(url.pathname)
		if (/^\/[A-Za-z]:/u.test(path)) path = path.slice(1)
		if (url.host) path = `//${url.host}${path.startsWith('/') ? path : `/${path}`}`
		return path.replace(/\\/g, '/')
	} catch {
		return undefined
	}
}

/**
 * Filesystem kind for one dropped path (IDE-DEF-23).
 *
 * Ask the workbench for the real stat first; keep the slash as the fallback
 * when the command is unavailable or the path is gone.
 */
export async function kindForPath(path: string): Promise<'file' | 'folder'> {
	const normalized = String(path).replace(/\\/g, '/')
	const slashSaysFolder = normalized.endsWith('/')
	try {
		const api = activeBridge
		if (api !== undefined && typeof api.request === 'function') {
			// W3: the stat probe is a bus request (dsh.ide.statPath handler is async).
			const result = await api.request('dsh.ide.statPath', { args: [{ path: normalized }] }) as { ok?: boolean; value?: { kind?: string } } | null
			if (result !== null && typeof result === 'object' && result.ok === true) {
				const kind = result.value && result.value.kind
				if (kind === 'folder' || kind === 'file') return kind
			}
		}
	} catch {
		/* fall through to the slash hint */
	}
	return slashSaysFolder ? 'folder' : 'file'
}

/** Decode one IDE drop entry (file URI, path, or URI-with-#L) into a Chip request. */
export async function decodeIdeResourceRef(raw: unknown): Promise<IDshDropReference | undefined> {
	if (typeof raw !== 'string' || raw.trim().length === 0) return undefined
	const trimmed = raw.trim()
	const looksLikeUri = /^[a-zA-Z][a-zA-Z0-9+.-]*:/u.test(trimmed)
	if (!looksLikeUri) {
		const path = trimmed.replace(/\\/g, '/')
		const kind = await kindForPath(path)
		return { path: normalizeDropPath(path) || path, kind }
	}
	let href = trimmed
	let fragment = ''
	const hash = trimmed.indexOf('#')
	if (hash >= 0) {
		href = trimmed.slice(0, hash)
		fragment = trimmed.slice(hash + 1)
	}
	const path = fileUrlToPath(href)
	if (!path) return undefined
	const kind = await kindForPath(path)
	return {
		path: normalizeDropPath(path) || path,
		kind,
		...extractSelectionFromFragment(fragment),
	}
}

/**
 * Revive VS Code marshalling `CodeEditors` payload without importing workbench.
 * URI components use `$mid` / `scheme`+`path`; selection may sit on `options`.
 */
export async function parseCodeEditorsPayload(raw: string): Promise<IDshDropReference[]> {
	try {
		const data = JSON.parse(raw)
		if (!Array.isArray(data)) return []
		const out: IDshDropReference[] = []
		for (const editor of data) {
			const resource = editor?.resource
			if (resource === undefined || resource === null) continue
			if (typeof resource === 'string') {
				const ref = await decodeIdeResourceRef(resource)
				if (!ref) continue
				const sel = editor?.options?.selection
				if (sel && Number.isFinite(sel.startLineNumber)) {
					ref.lineStart = Math.max(1, Math.floor(sel.startLineNumber))
					ref.lineEnd = Math.max(ref.lineStart, Math.floor(sel.endLineNumber ?? sel.startLineNumber))
				}
				out.push(ref)
				continue
			}
			if (resource.scheme !== 'file' && resource.$mid !== 1) continue
			let path
			if (typeof resource.path === 'string') {
				path = resource.path
				if (resource.authority) path = `//${resource.authority}${path.startsWith('/') ? path : `/${path}`}`
				else if (/^\/[A-Za-z]:/u.test(path)) path = path.slice(1)
			}
			if (!path && typeof resource.external === 'string') {
				const ref = await decodeIdeResourceRef(resource.external)
				if (ref) out.push(ref)
				continue
			}
			if (!path) continue
			const ref: IDshDropReference = {
				path: normalizeDropPath(String(path).replace(/\\/g, '/')) || String(path),
				kind: 'file',
			}
			const sel = editor?.options?.selection
			if (sel && Number.isFinite(sel.startLineNumber)) {
				ref.lineStart = Math.max(1, Math.floor(sel.startLineNumber))
				ref.lineEnd = Math.max(ref.lineStart, Math.floor(sel.endLineNumber ?? sel.startLineNumber))
			}
			if (typeof resource.fragment === 'string' && resource.fragment.length > 0) {
				Object.assign(ref, extractSelectionFromFragment(resource.fragment))
			}
			out.push(ref)
		}
		return out
	} catch {
		return []
	}
}

export async function extractIdeDropReferences(dataTransfer: any): Promise<IDshDropReference[]> {
	const seen = new Set<string>()
	const refs: IDshDropReference[] = []
	/**
	 * De-duplicate by path alone (IDE-DEF-22).
	 *
	 * VS Code's `extractEditorsDropData` treats `CodeEditors` and `ResourceURLs`
	 * as alternatives and then de-duplicates by URI. Keying on
	 * `path|lineStart|lineEnd|kind` let one Explorer drag arrive twice — once from
	 * `CodeEditors` (with a selection range) and once from `ResourceURLs` (without)
	 * — and paint two identical chips. A second reference to the same path with a
	 * range is the same attachment; the first (richest) one wins.
	 */
	// IDE-DEF-23: the Explorer publishes the real kind of each dragged entry next
	// to the bare `CodeFiles` path list, because a `file:` URI has no trailing slash
	// for `kindForPath` to read. Later sources use this map before guessing.
	const resourceKinds = new Map<string, 'file' | 'folder'>()
	const kindsRaw = dataTransfer.getData(IDE_DND_MIME.RESOURCE_KINDS)
	if (kindsRaw) {
		try {
			const rows = JSON.parse(kindsRaw)
			if (Array.isArray(rows)) {
				for (const row of rows) {
					if (row && typeof row.path === 'string') {
						resourceKinds.set(row.path.replace(/\\/g, '/'), row.kind === 'folder' ? 'folder' : 'file')
					}
				}
			}
		} catch { /* ignore invalid transfer */ }
	}

	const add = (ref: IDshDropReference | undefined) => {
		if (!ref?.path) return
		if (seen.has(ref.path)) return
		seen.add(ref.path)
		// A published kind outranks any guess the individual decoder made.
		const published = resourceKinds.get(String(ref.path).replace(/\\/g, '/'))
		refs.push(published === undefined ? ref : { ...ref, kind: published })
	}

	// Mutual exclusion, mirroring VS Code: editors win when present; only an
	// editors-free drag is read from the resource lists.
	const editorsRaw = dataTransfer.getData(IDE_DND_MIME.EDITORS)
	const editorRefs = editorsRaw ? await parseCodeEditorsPayload(editorsRaw) : []
	if (editorRefs.length > 0) {
		for (const ref of editorRefs) add(ref)
	} else {
		const resourcesRaw = dataTransfer.getData(IDE_DND_MIME.RESOURCES)
		if (resourcesRaw) {
			try {
				const arr = JSON.parse(resourcesRaw)
				if (Array.isArray(arr)) {
					for (const item of arr) add(await decodeIdeResourceRef(String(item)))
				}
			} catch { /* ignore invalid transfer */ }
		}
	}

	const internal = dataTransfer.getData(IDE_DND_MIME.INTERNAL_URI_LIST)
	if (internal) {
		for (const line of parseUriList(internal)) add(await decodeIdeResourceRef(line))
	}

	const uriList = dataTransfer.getData(IDE_DND_MIME.URI_LIST)
	if (uriList) {
		for (const line of parseUriList(uriList)) add(await decodeIdeResourceRef(line))
	}

	const codeFiles = dataTransfer.getData(IDE_DND_MIME.CODE_FILES)
	if (codeFiles) {
		try {
			const arr = JSON.parse(codeFiles)
			if (Array.isArray(arr)) {
				for (const path of arr) {
					const normalized = String(path).replace(/\\/g, '/')
					// IDE-DEF-23: prefer the kind the Explorer published alongside the
					// path list; a bare path list cannot express "directory".
					add({ path: normalized, kind: resourceKinds.get(normalized) ?? await kindForPath(normalized) })
				}
			}
		} catch { /* ignore invalid transfer */ }
	}

	return refs
}

/**
 * Capture-phase listeners so Lexical never sees text/plain path paste for IDE drags.
 * @param {{ addFileReference?: Function, queueAttach?: Function, getAttachBlocker?: Function }} api
 */
export function installIdeMimeDropAdapter(api: IDshDndBridge): () => void {
	activeBridge = api
	const onDragOver = (event: DragEvent) => {
		if (!transferHasIdeResourceMime(event.dataTransfer)) return
		if (!isComposerDropTarget(event.target)) return
		event.preventDefault()
		try {
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
		} catch { /* ignore */ }
	}
	const onDrop = async (event: DragEvent) => {
		if (!transferHasIdeResourceMime(event.dataTransfer)) return
		if (!isComposerDropTarget(event.target)) return
		event.preventDefault()
		event.stopPropagation()
		const refs = await extractIdeDropReferences(event.dataTransfer)
		if (refs.length === 0) return
		for (const ref of refs) {
			const request = {
				path: ref.path,
				kind: ref.kind === 'folder' || (ref.kind as string) === 'directory' ? 'folder' as const : 'file' as const,
				lineStart: ref.lineStart,
				lineEnd: ref.lineEnd,
			}
			const ok = typeof api.addFileReference === 'function' && api.addFileReference(request)
			if (ok) continue
			const blocker = typeof api.getAttachBlocker === 'function' ? api.getAttachBlocker() : undefined
			if ((blocker === 'busy' || blocker === 'claimed') && typeof api.queueAttach === 'function') {
				api.queueAttach({
					path: request.path,
					kind: 'file',
					lineStart: request.lineStart,
					lineEnd: request.lineEnd,
					text: '',
				})
			}
		}
	}
	document.addEventListener('dragover', onDragOver as unknown as EventListener, true)
	document.addEventListener('drop', onDrop as unknown as EventListener, true)
	return () => {
		document.removeEventListener('dragover', onDragOver as unknown as EventListener, true)
		document.removeEventListener('drop', onDrop as unknown as EventListener, true)
		if (activeBridge === api) activeBridge = undefined
	}
}
