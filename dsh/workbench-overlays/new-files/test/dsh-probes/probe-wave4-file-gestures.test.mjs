#!/usr/bin/env node
/**
 * Wave-4 (W4-5 / IDE-DEF-25/31) three-gesture file intake + upload-hook lifecycle probe.
 *
 * Static assertions over the real sources (and the built DSH client lib that the
 * IDE actually loads) that all three gestures share ONE path-resolution funnel:
 *   + → file picker   (`onPickFiles` → `intakeFiles` → `addFiles`)
 *   OS drop           (`registerFileIntake` → `intakeFiles` → `addFiles`)
 *   粘贴文件          (`createComposerFileIntake` paste → `intakeFiles` → `addFiles`)
 * and that `addFiles` resolves a host path via `__DSH_HOST_PATHS__` before
 * deciding upload-vs-reference. Also pins the upload hook (`__DSH_FILE_UPLOAD__`)
 * install + restore semantics in dshNativeShell and the preload's path bridge.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..', '..')
const read = (rel) => readFileSync(join(repo, rel), 'utf8')

// ---- 1. Gesture wiring in ui-conversation ------------------------------------
const inputBar = read('dsh/client/ui-conversation/src/client/skeleton/InputBar.tsx')
const fileIntake = read('dsh/client/ui-conversation/src/client/input/file-intake.ts')
const apply = read('dsh/client/ui-conversation/src/client/apply.ts')
const picker = read('dsh/client/ui-conversation/src/client/input/editor/view-binding.ts')

// + → file picker
assert.match(inputBar, /const onPickFiles = \(e: ChangeEvent<HTMLInputElement>\)/, '+ button picker handler exists')
assert.match(inputBar, /if \(picked\.length > 0\) intakeFiles\(picked\)/, 'picker feeds intakeFiles')
assert.match(picker, /open: \(\) => \{ fileInputRef\.current\?\.click\(\) \}/, 'keyboard file picker opens the native input')

// OS drop / paste → registerFileIntake → intakeFiles
assert.match(inputBar, /registerFileIntake\(\{[\s\S]*?card: cardRef\.current[\s\S]*?add: \(files, directories\) => \{ gate\.current\.intakeFiles\(files, directories\) \}/, 'drop/paste registration feeds the same intakeFiles')
assert.match(fileIntake, /const paste = \(event: ClipboardEvent\): void => \{/, 'paste gesture is handled')
assert.match(fileIntake, /clipboardFiles\(event\.clipboardData\)/, 'paste reads clipboard files')
assert.match(fileIntake, /add\(files, directories\)|target\.add\(/, 'paste forwards to the composer add()')

// all three converge on addFiles
assert.match(inputBar, /return addFiles\(files, directories\)/, 'intakeFiles calls addFiles (single funnel)')
assert.match(apply, /addFiles: \(files, directories = new Set\(\)\) => \{/, 'apply.ts implements addFiles')
assert.match(apply, /const bridge = hostPathBridge\(\)/, 'addFiles reads the host-path bridge')
assert.match(apply, /const path = bridge\?\.pathFor\(file\) \?\? ''/, 'addFiles resolves pathFor(file)')
assert.match(apply, /if \(path === '' \|\| \(!directory && isImageMediaType\(file\.type\)\)\) \{[\s\S]*?uploads\.push\(file\)/, 'missing path (or image) falls back to upload')
assert.match(apply, /const mention = formatFileMention\(\{ path: directory \? `\$\{path\}\/` : path, kind: 'file' \}, false\)/, 'resolved path becomes a file mention reference')
assert.match(apply, /function hostPathBridge\(\): HostPathBridge \| undefined \{[\s\S]*?__DSH_HOST_PATHS__/, 'hostPathBridge reads __DSH_HOST_PATHS__')

// ---- 2. Preload installs __DSH_HOST_PATHS__ ----------------------------------
const preload = read('packages/workbench/src/vs/base/parts/sandbox/electron-browser/preload.ts')
assert.match(preload, /contextBridge\.exposeInMainWorld\('__DSH_HOST_PATHS__'/, 'preload exposes __DSH_HOST_PATHS__')
assert.match(preload, /webUtils\.getPathForFile\(file\)/, 'pathFor uses webUtils.getPathForFile')

// ---- 3. dshNativeShell installs and restores __DSH_FILE_UPLOAD__ -------------
const shell = read('packages/workbench/src/vs/workbench/services/dshShell/electron-browser/dshNativeShell.ts')
assert.match(shell, /const originalFileUpload = Object\.getOwnPropertyDescriptor\(globalThis, DSH_FILE_UPLOAD_GLOBAL\)/, 'shell snapshots the prior upload-hook descriptor')
assert.match(shell, /\.__DSH_FILE_UPLOAD__ = \{/, 'shell installs the bridged upload hook')
assert.match(shell, /const url = typeof input === 'string' \? new URL\(input, base\)\.href : input;/, 'hook resolves document-relative URLs against the Host base')
assert.match(shell, /return globalThis\.fetch\(url, init\)/, 'hook forwards through the bridged fetch')
const restoreBody = shell.slice(shell.indexOf('const restoreFileUpload = (): void => {'))
assert.match(restoreBody.slice(0, 400), /delete \(globalThis as Record<string, unknown>\)\[DSH_FILE_UPLOAD_GLOBAL\]/, 'restore deletes when originally absent')
assert.match(restoreBody.slice(0, 400), /Object\.defineProperty\(globalThis, DSH_FILE_UPLOAD_GLOBAL, originalFileUpload\)/, 'restore reinstates an existing descriptor')
assert.match(shell, /disposeFailedScripts\(\);\s*\n\s*restoreFileUpload\(\);/, 'boot-failure path restores the upload hook')
assert.match(shell, /chrome\.dispose\(\);\s*\n\s*restoreFetch\(\);\s*\n\s*restoreFileUpload\(\);/, 'dispose path restores the upload hook')

// ---- 4. The shipped DSH client lib carries the same gesture funnel ----------
const libPath = join(repo, 'dsh/client/ui-conversation/lib/client.js')
if (existsSync(libPath)) {
	const lib = readFileSync(libPath, 'utf8')
	assert.ok(lib.includes('__DSH_HOST_PATHS__'), 'shipped ui-conversation lib reads __DSH_HOST_PATHS__')
	const uploadLib = readFileSync(join(repo, 'dsh/client/file-upload/lib/client.js'), 'utf8')
	assert.ok(uploadLib.includes('__DSH_FILE_UPLOAD__'), 'shipped file-upload lib consumes the upload hook')
	assert.ok(lib.includes('registerFileIntake') || lib.includes('clipboardData'), 'shipped lib carries the file-intake gesture code')
}

// ---- 5. Host file-upload fallback path is not the only lane ------------------
const uploadRefs = read('dsh/client/ui-conversation/src/client/apply.ts')
assert.match(uploadRefs, /__DSH_HOST_PATHS__|hostPathBridge/, 'ui-conversation apply.ts uses host-path bridge')

console.log('OK wave4 gestures: +→file / OS drop / paste share intakeFiles→addFiles→__DSH_HOST_PATHS__; upload hook installed + restored on failure and dispose')
