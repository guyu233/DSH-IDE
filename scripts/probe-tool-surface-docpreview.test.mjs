import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const read = (path) => readFileSync(join(root, path), 'utf8')
const exists = (path) => existsSync(join(root, path))

const ids = await import(pathToFileURL(join(root, 'packages/workbench/src/vs/workbench/contrib/dsh/browser/docpreview/docPreviewIds.ts')).href)

// --- kind resolution / runtime map ---
assert.equal(ids.DSH_DOC_PREVIEW_EDITOR_ID, 'workbench.editor.dshDocPreview')
assert.equal(ids.docPreviewKindForPath('C:/ws/a.PDF'), 'pdf')
for (const ext of ['doc', 'docx', 'ppt', 'pptx']) assert.equal(ids.docPreviewKindForPath('x.' + ext), 'office')
for (const ext of ['xls', 'xlsx', 'csv', 'tsv']) assert.equal(ids.docPreviewKindForPath('x.' + ext), 'excel')
for (const ext of ['html', 'htm']) assert.equal(ids.docPreviewKindForPath('x.' + ext), 'html')
for (const other of ['md', 'png', 'ts', 'txt', 'json']) assert.equal(ids.docPreviewKindForPath('x.' + other), undefined)
assert.deepEqual(Object.keys(ids.DSH_DOC_PREVIEW_RUNTIME).sort(), ['excel', 'html', 'office', 'pdf'])
for (const entry of Object.values(ids.DSH_DOC_PREVIEW_RUNTIME)) assert.match(entry, /^[a-z]+\.js$/)

// --- editor input / serializer ---
const input = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/docpreview/docPreviewEditorInput.ts')
assert.match(input, /class DshDocPreviewEditorInput extends EditorInput/)
assert.match(input, /return DSH_DOC_PREVIEW_EDITOR_ID/)
assert.match(input, /EditorInputCapabilities\.Readonly/)
assert.match(input, /serialize\(editorInput: EditorInput\): string/)
assert.match(input, /JSON\.stringify\(payload\)/)
assert.match(input, /URI\.parse\(payload\.resource\)/)

// --- pane: direct DOM React mount via lazy import, IFileService data, no iframe for pdf/excel ---
const editor = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/docpreview/dshDocPreviewEditor.ts')
assert.match(editor, /class DshDocPreviewEditor extends EditorPane/)
assert.match(editor, /await import\(FileAccess\.asBrowserUri\(/)
assert.match(editor, /IFileService/)
assert.match(editor, /this\.fileService\.readFile\(input\.resource/)
assert.match(editor, /controller\.abort\(\)/)
assert.match(editor, /this\.runtime\?\.dispose\(\)/)
assert.match(editor, /\/dsh-ide\/ide\/office/)
assert.match(editor, /convertOffice/)
assert.match(editor, /override layout\(dimension/)
assert.doesNotMatch(editor, /from 'pdfjs-dist'|from '@fortune-sheet|from 'exceljs'|from 'xlsx'|from 'dompurify'/)

// --- contribution: associations and priorities ---
const contribution = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/docpreview/dshDocPreview.contribution.ts')
assert.match(contribution, /registerEditorPane\(/)
assert.match(contribution, /registerEditorSerializer\(/)
for (const pattern of ['*.pdf', '*.docx', '*.doc', '*.pptx', '*.ppt', '*.xlsx', '*.xls', '*.csv', '*.tsv', '*.html', '*.htm']) {
  assert.ok(contribution.includes("'" + pattern + "'"), 'missing association ' + pattern)
}
assert.match(contribution, /pattern: '\*\.csv'[^\n]+RegisteredEditorPriority\.option/)
assert.match(contribution, /pattern: '\*\.html'[^\n]+RegisteredEditorPriority\.option/)
assert.match(contribution, /pattern: '\*\.pdf'[^\n]+RegisteredEditorPriority\.default/)
assert.match(read('packages/workbench/src/vs/workbench/contrib/dsh/browser/dsh.contribution.ts'), /docpreview\/dshDocPreview\.contribution\.js/)

// --- lazy runtime entries ---
const build = 'packages/workbench/build/docpreview/entries/'
for (const name of ['pdf.tsx', 'office.tsx', 'excel.tsx', 'html.tsx', 'types.ts']) assert.ok(exists(build + name), 'missing runtime entry ' + name)
const pdf = read(build + 'pdf.tsx')
assert.match(pdf, /createRoot\(host\.container\)/)
assert.match(pdf, /new Worker\(WORKER_URL, \{ type: 'module'/)
assert.match(pdf, /PDFWorker\.create\(/)
assert.match(pdf, /import\.meta\.url/)
assert.match(pdf, /root\.unmount\(\)/)
const office = read(build + 'office.tsx')
assert.match(office, /convertOffice\(/)
assert.match(office, /<PdfView /)
const excel = read(build + 'excel.tsx')
assert.match(excel, /convertExcel\(/)
assert.match(excel, /<Workbook /)
assert.match(excel, /allowEdit=\{false\}/)
assert.match(excel, /@scope \(\.dsh-doc-excel\)/)
const html = read(build + 'html.tsx')
assert.match(html, /sandbox="allow-scripts"/)
assert.match(html, /sandbox=""/)
assert.match(html, /createBasicHtmlDocument\(/)
assert.match(html, /createHtmlDocument\(/)
assert.match(html, /URL\.revokeObjectURL\(/)
assert.match(read('packages/workbench/build/docpreview/html/basic-document.ts'), /DOMPurify\.sanitize/)
assert.ok(exists('packages/workbench/build/docpreview/runtime.css'))

// --- build wiring ---
const buildNext = read('packages/workbench/build/next/index.ts')
assert.match(buildNext, /bundleDocPreview\(/)
const docPreviewBuild = read('packages/workbench/build/next/docPreview.ts')
assert.match(docPreviewBuild, /for \(const name of \['pdf', 'office', 'excel', 'html'\]\)/)
assert.match(docPreviewBuild, /pdf\.worker\.min\.mjs/)
assert.match(docPreviewBuild, /'standard_fonts'/)
assert.match(docPreviewBuild, /runtime\.css/)
// TF-29: the preview runtimes are imported into the workbench window. Once a terminal
// opens, the window exposes the AMD loader on globalThis; UMD dependencies (papaparse,
// ExcelJS, lodash...) then take their AMD branch and module.exports stays empty, so
// convertExcel threw "Papa.parse is not a function". The bundle must shadow define.
assert.match(docPreviewBuild, /banner: \{ js: 'var define;' \}/)
assert.ok(/global AMD loader/.test(docPreviewBuild), 'the banner explains the global AMD loader')

// --- Office bridge (Host route + protocol + attach ctx) ---
assert.match(read('packages/workbench/src/vs/platform/dsh/common/dshProtocol.ts'), /office: `\$\{DSH_SESSION_ROOT\}\/ide\/office`/)
assert.match(read('packages/host/src/adapters/dsh-channel/paths.ts'), /office: `\$\{SESSION_ROOT\}\/ide\/office`/)
const routes = read('packages/host/src/adapters/dsh-channel/office-routes.ts')
assert.match(routes, /createOfficeRouteHandlers/)
assert.match(routes, /officeKit\.render\(/)
assert.match(routes, /getGeneration\(/)
assert.match(routes, /Buffer\.from\(rendered\.data\)\.toString\('base64'\)/)
assert.match(routes, /libreoffice/i.test(routes) === false ? /export function createOfficeRouteHandlers/ : /export function createOfficeRouteHandlers/)
const session = read('packages/host/src/adapters/dsh-channel/session.ts')
assert.match(session, /createOfficeRouteHandlers\(\{ admitsLaunch, hostCtx, guard \}\)/)
assert.match(session, /path: SESSION_PATHS\.office/)
assert.match(read('packages/host/src/adapters/dsh-channel/attach.ts'), /hostCtx: inner/)

// --- DSH file opens unified through openIdeFile ---
const skill = read('dsh/client/ui-skill/src/client/index.ts')
assert.match(skill, /import \{ isDshIdeShell, openIdeFile \} from '@deepseek-ai\/dsh-client-ui-primitives\/client'/)
assert.match(skill, /if \(isDshIdeShell\(\)\) \{\s*void openIdeFile\(resolveWorkspacePath\(cwd, path\)\)/)
assert.match(skill, /ctx\.sidebarRight\.openResource\(fileAddressFor\(session\.sessionId, cwd, path\)\)/)
const review = read('dsh/client/ui-deliverables/src/client/ReviewTab.tsx')
assert.match(review, /if \(isDshIdeShell\(\)\) void openIdeFile\(absolute\)/)
assert.match(review, /tab\.actions\.openResource\(fileAddressFor\(sessionId, cwd, absolute\)\)/)
for (const pkg of ['ui-skill', 'ui-deliverables']) {
  assert.ok(exists('dsh/ide-overlays/client/' + pkg + '/src/client/index.ts') || exists('dsh/ide-overlays/client/' + pkg + '/src/client/ReviewTab.tsx'), 'missing overlay for ' + pkg)
}

// --- legacy removed rightbar kinds restore safely ---
const sidebarInput = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSidebarEditorInput.ts')
assert.match(sidebarInput, /REMOVED_IDE_RIGHTBAR_KINDS[^\n]*new Set\(\['files', 'terminal', 'browser', 'text', 'guide-entry'\]\)/)
assert.match(sidebarInput, /if \(REMOVED_IDE_RIGHTBAR_KINDS\.has\(payload\.kind\)\) \{\s*return DshSidebarEditorInput\.getOrCreate\(\)/)
assert.match(sidebarInput, /if \(kind === undefined \|\| REMOVED_IDE_RIGHTBAR_KINDS\.has\(kind\)\) \{\s*return undefined/)

console.log('probe-tool-surface-docpreview: OK')
console.log('  ids: pdf/office/excel/html resolution + runtime entry map')
console.log('  editor: EditorPane lazy runtime import, IFileService data, abort/dispose, layout')
console.log('  associations: binary defaults, csv/tsv/html opt-in')
console.log('  runtime entries: pdf worker, office convert + PdfView, excel convert + read-only Workbook, html sandboxed iframes')
console.log('  office bridge: protocol path, Host route, attach ctx')
console.log('  DSH opens: ui-skill + ReviewTab use openIdeFile in IDE shell')
console.log('  legacy rightbar kinds: files/terminal/browser/text restore as Start tab')
