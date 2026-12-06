/**
 * Bundle dsh/client/compose-shell into ModuleLoader client.js that registers
 * as `@deepseek-ai/dsh-client-ui-layout` (compose replaces AppFrame).
 *
 * Usage: node scripts/build-compose-shell.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
// Single toolchain: reuse build/ esbuild (no second root install path).
const require = createRequire(join(root, 'build', 'package.json'));
const esbuild = require('esbuild');
const pkg = join(root, 'dsh', 'client', 'compose-shell');
const entry = join(pkg, 'src', 'client', 'index.ts');
const outDir = join(pkg, 'lib');
const rawOut = join(outDir, 'client.raw.cjs');
const finalOut = join(outDir, 'client.js');

mkdirSync(outDir, { recursive: true });

const externals = [
	'react',
	'react/jsx-runtime',
	'react-dom',
	'react-dom/client',
	'@deepseek-ai/cordis',
	'@deepseek-ai/dsh-client-store',
	'@deepseek-ai/dsh-client-ui-slots/client',
	'@deepseek-ai/dsh-client-ui-theme/client',
	'@deepseek-ai/dsh-client-locale/client',
	'@deepseek-ai/dsh-client-shortcuts/client',
	'@deepseek-ai/dsh-brand',
];

await esbuild.build({
	entryPoints: [entry],
	bundle: true,
	format: 'cjs',
	platform: 'browser',
	target: ['es2022'],
	jsx: 'automatic',
	outfile: rawOut,
	external: externals,
	logLevel: 'warning',
	logOverride: {
		'tsconfig.json': 'silent',
	},
});

const body = readFileSync(rawOut, 'utf8')
	// Strip CJS interop helpers that fight ModuleLoader's bare require.
	.replace(/^"use strict";\s*/u, '')
	.replace(/Object\.defineProperty\(exports,\s*"__esModule"[\s\S]*?;\n?/u, '');

const wrapped = [
	'window.__ModuleLoader__.load({id:`@deepseek-ai/dsh-client-ui-layout`,factory:require=>{',
	'var module={exports:{}};var exports=module.exports;',
	body,
	'if(module.exports.apply===undefined&&typeof exports.apply==="function"){module.exports=exports}',
	'return module.exports',
	'},meta:()=>({stylesheets:{}})});',
	'',
].join('');

writeFileSync(finalOut, wrapped, 'utf8');
try {
	const { unlinkSync } = await import('node:fs');
	unlinkSync(rawOut);
} catch {
	// ignore
}
console.log(`wrote ${finalOut} (${(wrapped.length / 1024).toFixed(1)}KB)`);
