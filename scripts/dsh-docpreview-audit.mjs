/**
 * Native Workbench document preview CDP audit (TF-9/10/11, 27 §5.1).
 * Opens real fixtures through the DSH file-open bridge and the Workbench openWith command and checks:
 *   .pdf default -> native doc preview editor (EditorPane DOM React root, pdf.js canvas),
 *   .csv/.html default -> text editor (not stolen),
 *   .csv via openWith -> spreadsheet preview (FortuneSheet),
 *   .xlsx default -> spreadsheet preview,
 *   .html via openWith -> sandboxed iframe preview,
 *   .docx via openWith -> office bridge outcome (rendered PDF or a clear user-visible error).
 * Fixtures are generated under .build/opt/cdp/fixtures/docpreview (inside the audit workspace).
 * Usage: node scripts/dsh-docpreview-audit.mjs --port 9229
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connectCdp } from './dsh-cdp-window.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback }
const port = option('port', '9229')
const repoRoot = process.cwd()
const fixtureDir = join(repoRoot, '.build', 'opt', 'cdp', 'fixtures', 'docpreview')
mkdirSync(fixtureDir, { recursive: true })

function makePdf(text) {
	const objects = []
	objects.push('<< /Type /Catalog /Pages 2 0 R >>')
	objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
	objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>')
	const stream = 'BT /F1 18 Tf 30 100 Td (' + text + ') Tj ET'
	objects.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream')
	objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
	let out = '%PDF-1.4\n'
	const offsets = [0]
	for (let i = 0; i < objects.length; i++) { offsets.push(out.length); out += (i + 1) + ' 0 obj\n' + objects[i] + '\nendobj\n' }
	const xref = out.length
	out += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n'
	for (let i = 1; i <= objects.length; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n'
	out += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'
	return Buffer.from(out, 'latin1')
}
writeFileSync(join(fixtureDir, 'sample.pdf'), makePdf('DSH-IDE PDF preview audit fixture'))
writeFileSync(join(fixtureDir, 'sample.csv'), 'name,value\nalpha,1\nbeta,2\ngamma,3\n')
writeFileSync(join(fixtureDir, 'sample.html'), '<!doctype html><html><head><meta charset="utf-8"><title>Fixture</title><link rel="stylesheet" href="sample.css"></head><body><h1 id="heading">DSH-IDE HTML preview</h1><p class="note">sandboxed</p><script>document.getElementById(\'heading\').setAttribute(\'data-script-ran\',\'yes\');</script></body></html>')
writeFileSync(join(fixtureDir, 'sample.css'), '.note { color: rgb(12, 34, 56); }')
try {
	const xlsx = await import('xlsx')
	const wb = xlsx.utils.book_new()
	xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([['Name', 'Value'], ['alpha', 1], ['beta', 2]]), 'Sheet1')
	writeFileSync(join(fixtureDir, 'sample.xlsx'), xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }))
} catch (error) { console.log('warn: xlsx fixture generation failed: ' + (error?.message ?? error)) }
// A minimal OOXML docx (one paragraph) to exercise the office bridge error/success path.
const { zipSync, strToU8 } = await import('fflate')
writeFileSync(join(fixtureDir, 'sample.docx'), zipSync({
	'[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
	'_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
	'word/document.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>DSH-IDE office preview audit</w:t></w:r></w:p></w:body></w:document>'),
}))

const session = await connectCdp(port)
const send = (method, params = {}) => session.page.send(method, params)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const evaluate = async (expression, timeoutMs = 30000) => {
	const result = await Promise.race([
		send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
		new Promise(r => setTimeout(() => r(undefined), timeoutMs)),
	])
	if (result === undefined) throw new Error('renderer evaluation timed out')
	if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text ?? 'evaluation failed')
	return result.result?.result?.value
}
let failures = 0
const rows = []
const fail = (label, why) => { failures++; rows.push({ label, ok: false, why }); console.log('FAIL  ' + label + '  (' + why + ')') }
const ok = label => { rows.push({ label, ok: true }); console.log('ok    ' + label) }
const run = async (id, ...cmdArgs) => evaluate('window.__DSH_IDE__.runCommand(' + JSON.stringify(id) + ', ...' + JSON.stringify(cmdArgs) + ')')
const waitFor = async (fn, ms = 25000, step = 300) => { const start = Date.now(); while (Date.now() - start < ms) { const v = await fn(); if (v) return v; await sleep(step) } return undefined }
const state = () => evaluate("(() => ({ preview: document.querySelectorAll('.dsh-docpreview-editor').length, text: document.querySelectorAll('.monaco-editor').length, runtime: document.querySelectorAll('.dsh-docpreview-runtime').length, status: [...document.querySelectorAll('.dsh-docpreview-status')].map(n => ({ role: n.getAttribute('role'), text: (n.textContent || '').trim() })).filter(s => s.text) }))()")
const closeAll = async () => { await run('workbench.action.closeAllEditors'); await sleep(700) }
const openFile = async (name) => { await run('dsh.ide.openFile', { path: join(fixtureDir, name) }) }
const openWith = async (name) => evaluate('window.__DSH_IDE__.runCommand("_workbench.openWith", { scheme: "file", path: ' + JSON.stringify(join(fixtureDir, name).replace(/\\/g, '/')) + ' }, "workbench.editor.dshDocPreview")')

try {
	await closeAll()
	// 1. PDF is the default for *.pdf -> native editor pane with pdf.js canvas
	await openFile('sample.pdf')
	const pdfReady = await waitFor(async () => { const s = await state(); return s.preview === 1 && s.runtime === 1 ? s : undefined }, 30000)
	if (!pdfReady) fail('pdf opens native preview', JSON.stringify(await state()))
	else ok('*.pdf opens the native document preview editor')
	const pdfInfo = await waitFor(async () => { const v = await evaluate("(() => { const root = document.querySelector('.dsh-docpreview-editor'); if (!root) return null; const canvas = root.querySelector('canvas'); const count = root.querySelector('.dsh-doc-count'); return { canvas: !!canvas, w: canvas ? canvas.width : 0, h: canvas ? canvas.height : 0, count: count ? count.textContent : '', iframes: root.querySelectorAll('iframe').length, alert: root.querySelector('[role=alert]')?.textContent || '' } })()"); return v && v.canvas && v.w > 0 ? v : undefined }, 30000)
	if (!pdfInfo) fail('pdf canvas renders', JSON.stringify(await evaluate("(() => { const root = document.querySelector('.dsh-docpreview-editor'); return root ? { html: root.innerHTML.slice(0, 600) } : null })()")))
	else {
		ok('pdf.js renders page 1 into a canvas (' + pdfInfo.w + 'x' + pdfInfo.h + ')')
		if (pdfInfo.iframes !== 0) fail('pdf is not an iframe', 'iframe count=' + pdfInfo.iframes); else ok('pdf pane hosts a direct DOM React root (no iframe)')
		if (!/1\s*\/\s*1/.test(pdfInfo.count)) fail('pdf page count', pdfInfo.count); else ok('pdf toolbar shows page 1 / 1')
	}
	// 2. CSV default stays the text editor
	await closeAll()
	await openFile('sample.csv')
	const csvText = await waitFor(async () => { const s = await state(); return s.text >= 1 && s.preview === 0 ? s : undefined }, 20000)
	if (!csvText) fail('csv default is text', JSON.stringify(await state())); else ok('*.csv default stays the text editor (not stolen)')
	// 3. CSV via Open With -> spreadsheet preview
	await openWith('sample.csv')
	const csvPreview = await waitFor(async () => { const s = await state(); if (s.preview !== 1) return undefined; const v = await evaluate("(() => { const root = document.querySelector('.dsh-docpreview-editor'); return root ? { fortune: root.querySelectorAll('.fortune-sheet-container, .fortune-sheet, .fortune-container').length, iframes: root.querySelectorAll('iframe').length, alert: root.querySelector('[role=alert]')?.textContent || '' } : null })()"); return v && v.fortune > 0 ? v : undefined }, 30000)
	if (!csvPreview) fail('csv openWith spreadsheet preview', JSON.stringify(await state()) + ' ' + JSON.stringify(await evaluate("(() => { const r = document.querySelector('.dsh-docpreview-editor'); return r ? r.innerHTML.slice(0, 400) : '' })()")))
	else ok('Open With on *.csv shows the spreadsheet preview (FortuneSheet)')
	// 4. XLSX default -> spreadsheet preview
	await closeAll()
	await openFile('sample.xlsx')
	const xlsxPreview = await waitFor(async () => { const s = await state(); if (s.preview !== 1) return undefined; const v = await evaluate("(() => { const root = document.querySelector('.dsh-docpreview-editor'); return root ? { fortune: root.querySelectorAll('.fortune-sheet-container, .fortune-sheet, .fortune-container').length, iframes: root.querySelectorAll('iframe').length, alert: root.querySelector('[role=alert]')?.textContent || '' } : null })()"); return v && v.fortune > 0 ? v : undefined }, 30000)
	if (!xlsxPreview) fail('xlsx default spreadsheet preview', JSON.stringify(await state()) + ' ' + JSON.stringify(await evaluate("(() => { const r = document.querySelector('.dsh-docpreview-editor'); return r ? r.innerHTML.slice(0, 400) : '' })()")))
	else ok('*.xlsx opens the spreadsheet preview by default')
	// 5. HTML default stays the text editor
	await closeAll()
	await openFile('sample.html')
	const htmlText = await waitFor(async () => { const s = await state(); return s.text >= 1 && s.preview === 0 ? s : undefined }, 20000)
	if (!htmlText) fail('html default is text', JSON.stringify(await state())); else ok('*.html default stays the text editor (not stolen)')
	// 6. HTML via Open With -> sandboxed iframe preview
	await openWith('sample.html')
	const htmlPreview = await waitFor(async () => { const s = await state(); if (s.preview !== 1) return undefined; const v = await evaluate("(() => { const root = document.querySelector('.dsh-docpreview-editor'); const frame = root && root.querySelector('iframe'); return frame ? { sandbox: frame.getAttribute('sandbox'), src: frame.getAttribute('src') || '', srcdoc: !!frame.getAttribute('srcdoc'), alert: root.querySelector('[role=alert]')?.textContent || '' } : null })()"); return v && v.sandbox !== null ? v : undefined }, 30000)
	if (!htmlPreview) fail('html openWith preview', JSON.stringify(await state()))
	else {
		if (htmlPreview.sandbox !== 'allow-scripts') fail('html iframe sandbox', JSON.stringify(htmlPreview.sandbox)); else ok('HTML preview uses a sandbox="allow-scripts" iframe')
		if (!htmlPreview.src.startsWith('blob:')) fail('html preview blob url', htmlPreview.src.slice(0, 80)); else ok('HTML preview loads a blob document built from packaged relative assets')
	}
	// 7. DOCX via Open With -> office bridge outcome
	await closeAll()
	await openWith('sample.docx')
	const officeOutcome = await waitFor(async () => { const s = await state(); if (s.preview !== 1) return undefined; const v = await evaluate("(() => { const root = document.querySelector('.dsh-docpreview-editor'); if (!root) return null; const alert = root.querySelector('[role=alert]'); const canvas = root.querySelector('canvas'); return { alert: alert ? alert.textContent : '', canvas: canvas ? canvas.width : 0, status: [...root.querySelectorAll('.dsh-docpreview-status')].map(n => n.textContent).join(' | ') } })()"); return v && (v.canvas > 0 || v.alert) ? v : undefined }, 60000)
	if (!officeOutcome) fail('docx office outcome', JSON.stringify(await state()))
	else if (officeOutcome.canvas > 0) ok('*.docx converted through the DSH Host officeKit and rendered as PDF')
	else ok('*.docx shows a clear user-visible office bridge error: ' + String(officeOutcome.alert).slice(0, 120))
	await closeAll()
} catch (error) {
	fail('audit exception', error instanceof Error ? error.message : String(error))
}
console.log(failures === 0 ? '\nall document preview checks clean' : '\n' + failures + ' failures')
await session.close()
const exitCode = failures === 0 ? 0 : 1
if (process.env.AUDIT_JSON_OUT) {
	try { (await import('node:fs')).writeFileSync(process.env.AUDIT_JSON_OUT, JSON.stringify({ port, platform: process.platform, fixtureDir, rows, failures, exitCode }, null, 2) + '\n') } catch (error) { console.error('json out failed: ' + error.message) }
}
process.exit(exitCode)
