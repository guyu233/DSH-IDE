/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Bundle the lazy document-preview runtime (React + pdf.js + FortuneSheet + exceljs/xlsx + DOMPurify)
 * outside the first-screen workbench bundle. Each format is its own ESM entry loaded with a dynamic
 * import from the native document preview editor.
 */
import * as esbuild from 'esbuild';
import * as fs from 'fs';
import * as path from 'path';
import { rewriteSourceMappingURL } from './source-map-url.ts';

// Deliberately outside `vs/workbench/`: the DSH shell fetch bridge rewrites any
// `vscode-file://…/workbench/…` URL through the Host origin, which would 404 the
// pdf.js worker and asset fetches. `out/docpreview/runtime/` is served directly.
export const docPreviewOutDir = 'docpreview/runtime';
const repoRoot = path.dirname(path.dirname(path.dirname(path.dirname(import.meta.dirname))));
const entryDir = path.join(repoRoot, 'packages/workbench/build/docpreview/entries');

export async function bundleDocPreview(options: { outDir: string; minify?: boolean; sourceMapBaseUrl?: string }): Promise<void> {
	const outDir = path.resolve(repoRoot, options.outDir);
	await fs.promises.mkdir(outDir, { recursive: true });
	for (const name of ['pdf', 'office', 'excel', 'html']) {
		const result = await esbuild.build({
			entryPoints: [path.join(entryDir, `${name}.tsx`)],
			outfile: path.join(outDir, `${name}.js`),
			bundle: true,
			format: 'esm',
			platform: 'browser',
			target: ['es2024'],
			jsx: 'automatic',
			minify: options.minify,
			sourcemap: 'linked',
			write: false,
			loader: { '.css': 'text', '.ttf': 'file', '.woff': 'file', '.woff2': 'file', '.svg': 'file', '.png': 'file', '.jpg': 'file', '.gif': 'file' },
			assetNames: 'assets/[name]-[hash]',
			logLevel: 'warning',
			// TF-29: these ESM runtimes are lazily imported into the workbench window, whose
			// global AMD loader appears once the terminal loads its extension host. UMD
			// dependencies (papaparse, ExcelJS, lodash, numeral, dayjs...) would then
			// register with `define` instead of assigning module.exports (convertExcel threw
			// "Papa.parse is not a function" after a terminal opened). A module-scoped
			// `define` shadows the global loader so UMD always takes its CommonJS branch.
			banner: { js: 'var define;' },
		});
		for (const output of result.outputFiles) {
			await fs.promises.mkdir(path.dirname(output.path), { recursive: true });
			await fs.promises.writeFile(output.path, output.path.endsWith('.js')
				? rewriteSourceMappingURL(output.text, path.relative(outDir, output.path), options.sourceMapBaseUrl)
				: output.contents);
		}
	}
	// pdf.js worker and same-version resources; decoded locally, no network fallback.
	const pdfjs = path.join(repoRoot, 'node_modules/pdfjs-dist');
	await fs.promises.copyFile(path.join(pdfjs, 'build/pdf.worker.min.mjs'), path.join(outDir, 'pdf.worker.min.mjs'));
	for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
		await fs.promises.cp(path.join(pdfjs, dir), path.join(outDir, 'pdfjs', dir), { recursive: true, force: true });
	}
	await fs.promises.copyFile(path.join(repoRoot, 'packages/workbench/build/docpreview/runtime.css'), path.join(outDir, 'runtime.css'));
}
