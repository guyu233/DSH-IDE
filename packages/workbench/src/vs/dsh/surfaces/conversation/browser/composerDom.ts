/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * Pure composer DOM helpers (wave-3 canonical home).
 *
 * Migrated from `packages/host/catalog/src/40-composer.ts` (M5 ownership audit:
 * pure browser/DOM helpers belong to the Workbench conversation surface).
 * Zero imports so the same file is the build-time source for the Desktop
 * catalog bundle (`packages/host/scripts/build-catalog-client.mjs` strips
 * `export` keywords when concatenating).
 *
 * DOM contract = DSH ui-conversation ComposerContentEditable:
 * `data-composer-input` + contenteditable.
 */

export const DSH_COMPOSER_SELECTOR = '[data-composer-input][contenteditable="true"]'

/** Visible composer element, or null when absent / not laid out. */
export function visibleComposer(): HTMLElement | null {
	const node = document.querySelector(DSH_COMPOSER_SELECTOR)
	if (!node) return null
	const element = node as HTMLElement
	if (element.offsetParent === null && element.getClientRects().length === 0) return null
	return element
}

/** Insert literal text into a contenteditable composer; false when not editable. */
export function writeComposer(element: HTMLElement, text: string): boolean {
	if (!(element instanceof HTMLElement) || !element.isContentEditable) return false
	element.focus()
	document.execCommand('insertText', false, text)
	element.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
	return true
}

/**
 * Append Markdown-compatible `#L12` / `#L12-L18` to an `@mention` (inside quotes when quoted).
 * Open-back parsers strip this fragment from the filesystem path.
 * Mention spelling matches `@deepseek-ai/dsh-file-reference/grammar` `formatFileMention`
 * (the catalog bundle cannot require that package).
 */
export function withMentionLineFragment(mention: string, start: number | undefined, end: number | undefined): string {
	if (start === undefined) return mention
	const frag = end !== undefined && end !== start ? `#L${start}-L${end}` : `#L${start}`
	if (mention.startsWith('@"') && mention.endsWith('"')) {
		return `${mention.slice(0, -1)}${frag}"`
	}
	return `${mention}${frag}`
}

/** Format one path as an `@mention`; directories keep the trailing slash. */
export function formatFileMention(path: string, kind: 'file' | 'folder' | 'directory' | string | undefined): string | undefined {
	if (typeof path !== 'string' || path.length === 0) return undefined
	const normalized = path.replace(/\\/g, '/')
	if (/[\u0000-\u001f\u007f-\u009f"]/u.test(normalized)) return undefined
	const value = kind === 'directory' || kind === 'folder'
		? (normalized.endsWith('/') ? normalized : `${normalized}/`)
		: normalized
	if (/\s/u.test(value)) {
		return kind === 'directory' || kind === 'folder' ? `@"${value}` : `@"${value}"`
	}
	return `@${value}`
}

export function pathBasename(path: string): string {
	const parts = String(path).replace(/\\/g, '/').split('/').filter(Boolean)
	return parts.at(-1) ?? String(path)
}

export function normalizeFsPath(path: string): string {
	return String(path).replace(/\\/g, '/').replace(/\/+$/u, '')
}

/**
 * Prefer absolute paths (Desktop ui-reference style). Relative paths join
 * the IDE workspace root when known.
 */
export function resolveMentionPath(path: string, workspaceRoot: string | null | undefined): string {
	const trimmed = String(path).trim().replace(/\\/g, '/')
	if (trimmed.length === 0) return trimmed
	if (/^[a-zA-Z]:\//u.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('//')) {
		return trimmed
	}
	if (typeof workspaceRoot === 'string' && workspaceRoot.length > 0) {
		const root = normalizeFsPath(workspaceRoot)
		return `${root}/${trimmed.replace(/^\.\//u, '')}`
	}
	return trimmed
}
