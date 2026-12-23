#!/usr/bin/env node
// dsh-orphan-audit.mjs — 弃用/未用源码审计（方案 30 · AR-Q16 / AR-Q11）
//
// 只读扫描 git 跟踪文件，产出四类清单：
//   A 自有零引用死码（packages/host/src + workbench dsh rooms）
//   B 上游未用资产（cli/、未进 EXTENSION_ALLOWLIST 的内置扩展、dsh/client 非 fork 包=保留参照）
//   C 上游 dormant（stock Chat 等已摘除但仍留在树里的 AI 栈）
//   D 工程与测试资产（保留，只做体量汇总）
//
// 用法:
//   node scripts/dsh-orphan-audit.mjs            # 人读摘要
//   node scripts/dsh-orphan-audit.mjs --json     # 完整 JSON
//   node scripts/dsh-orphan-audit.mjs --out <p>  # 写 JSON 到文件（同时打印摘要）
//
// 说明：引用检测是「文件名/路径子串」启发式（零引用=全仓 tracked 文本文件里找不到该文件名），
// 只用于缩小人工复核范围；「可删候选」不等于已批准删除（本轮只列清单，不删文件）。

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const args = process.argv.slice(2);
const wantJson = args.includes('--json');
const outIdx = args.indexOf('--out');
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;

function git(args) {
	return execFileSync('git', args, { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 });
}

const tracked = git(['-c', 'core.quotepath=false', 'ls-files', '-z']).toString('utf8').split('\0').filter(Boolean);

// Overlay migration: packages/workbench is a materialized tree (untracked). Include it in the
// inventory so the audit still measures workbench source, extensions and platform assets.
// Skipped silently when the tree has not been materialized yet.
function walkGeneratedWorkbench(acc = []) {
	const root = 'packages/workbench';
	const stack = [root];
	while (stack.length) {
		const dir = stack.pop();
		let entries;
		try { entries = readdirSync(resolve(ROOT, dir), { withFileTypes: true }); } catch { continue; }
		for (const e of entries) {
			const p = dir + '/' + e.name;
			if (e.isDirectory()) {
				if (e.name === 'node_modules' || e.name === '.git') continue;
				stack.push(p);
			} else if (e.isFile()) {
				if (!tracked.includes(p)) acc.push(p);
			}
		}
	}
	return acc;
}
if (existsSync(resolve(ROOT, 'packages/workbench'))) walkGeneratedWorkbench(tracked);

function sizeOf(p) {
	try {
		return statSync(resolve(ROOT, p)).size;
	} catch {
		return 0;
	}
}

// ---------- 配置读取 ----------
const slim = readFileSync(new URL('./dsh-stage-slim-app.mjs', import.meta.url), 'utf8');
const allowMatch = slim.match(/EXTENSION_ALLOWLIST\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
const allowlist = allowMatch
	? [...allowMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((n) => n !== 'node_modules')
	: [];

const overlays = JSON.parse(readFileSync(new URL('../dsh/ide-overlays/client-overlays.json', import.meta.url), 'utf8'));
const forkPackages = new Set(Object.keys(overlays.packages || {}));

// ---------- 文本语料（引用检测用） ----------
const TEXT_EXT = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs', '.json', '.md', '.yml', '.yaml', '.sh', '.ps1', '.bat', '.css', '.html']);
const corpus = [];
for (const p of tracked) {
	if (p.startsWith('docs/')) continue; // 文档不计引用
	if (p.split('/').includes('node_modules')) continue;
	const ext = extname(p).toLowerCase();
	if (!TEXT_EXT.has(ext)) continue;
	try {
		corpus.push({ path: p, text: readFileSync(resolve(ROOT, p), 'utf8') });
	} catch {
		/* skip binary-ish */
	}
}

// ---------- A 自有零引用死码 ----------
const ownScopes = [
	'packages/host/src/',
	'packages/workbench/src/vs/dsh/',
	'packages/workbench/src/vs/platform/dsh/',
	'packages/workbench/src/vs/workbench/contrib/dsh/',
];
const isOwnScope = (p) => ownScopes.some((s) => p.startsWith(s)) || /^packages\/workbench\/src\/vs\/workbench\/services\/dsh[^/]*\//.test(p);
const ownFiles = tracked.filter((p) => isOwnScope(p) && /\.(ts|tsx|mts|cts)$/.test(p) && !/\.test\.ts$/.test(p) && !/\.d\.ts$/.test(p));

const isTestOrScript = (p) => /(^|\/)(test|tests)\/|\.test\.[a-z]+$|^scripts\/|^packages\/host\/scripts\//.test(p);

const orphans = [];
const ownZero = [];
for (const p of ownFiles) {
	const base = basename(p).replace(/\.(ts|tsx|mts|cts)$/, '');
	// index 文件用「父目录/index」当 needle（相对 import 里总是出现这两段），其余文件用 basename
	const needle = base === 'index' ? `${p.split('/').slice(-2, -1)[0]}/index` : base;
	const refFiles = corpus.filter((f) => f.path !== p && f.text.includes(needle)).map((f) => f.path);
	const runtimeRefs = refFiles.filter((f) => !isTestOrScript(f));
	if (refFiles.length === 0) {
		ownZero.push({ path: p, bytes: sizeOf(p), needle, note: '全仓 tracked 文本零命中' });
	} else if (runtimeRefs.length === 0) {
		orphans.push({ path: p, bytes: sizeOf(p), needle, note: `仅探针/脚本引用（${refFiles.length}：${refFiles.slice(0, 3).join(', ')}）` });
	}
}

// ---------- B 上游未用资产 ----------
const extDirs = [
	...new Set(
		tracked
			.filter((p) => p.startsWith('packages/workbench/extensions/'))
			.map((p) => p.split('/')[3])
			.filter((n) => n && n !== 'node_modules' && !n.startsWith('.') && !n.includes('.') && (() => {
				try {
					return statSync(resolve(ROOT, 'packages/workbench/extensions', n)).isDirectory();
				} catch {
					return false;
				}
			})()),
	),
];
const extNotAllowed = extDirs.filter((n) => !allowlist.includes(n));
const extOnDiskNotAllowed = extNotAllowed.map((name) => {
	const files = tracked.filter((p) => p.startsWith(`packages/workbench/extensions/${name}/`));
	return { name, files: files.length, bytes: files.reduce((a, p) => a + sizeOf(p), 0) };
});
const extAllowedMissing = allowlist.filter((n) => !extDirs.includes(n));

// cli/
const cliFiles = tracked.filter((p) => p.startsWith('cli/'));
const cliStats = { files: cliFiles.length, bytes: cliFiles.reduce((a, p) => a + sizeOf(p), 0) };
const cliRefs = ['scripts/', 'packages/host/', 'packages/workbench/src/'].map((s) => ({
	scope: s,
	hits: corpus.filter((f) => f.path.startsWith(s) && /\bcli\/(src|Cargo|target)/.test(f.text)).length,
}));

// dsh/ 树：fork 包 vs 非 fork 包
const dshFiles = tracked.filter((p) => p.startsWith('dsh/'));
const dshByPkg = new Map();
for (const p of dshFiles) {
	const seg = p.split('/');
	const key = seg[1] === 'client' ? `client/${seg[2]}` : seg[1];
	const cur = dshByPkg.get(key) || { files: 0, bytes: 0 };
	cur.files++;
	cur.bytes += sizeOf(p);
	dshByPkg.set(key, cur);
}
let dshFork = { files: 0, bytes: 0, packages: 0 };
let dshNonFork = { files: 0, bytes: 0, packages: 0 };
let dshOverlays = { files: 0, bytes: 0 };
for (const [k, v] of dshByPkg) {
	if (k === 'ide-overlays') {
		dshOverlays = { files: v.files, bytes: v.bytes };
	} else if (k.startsWith('client/') && forkPackages.has(k.slice('client/'.length))) {
		dshFork.files += v.files;
		dshFork.bytes += v.bytes;
		dshFork.packages++;
	} else {
		dshNonFork.files += v.files;
		dshNonFork.bytes += v.bytes;
		dshNonFork.packages++;
	}
}

// 上游 CI / 非目标平台脚本与资源
const upstreamPlatformAssets = [
	'packages/workbench/build/azure-pipelines/',
	'packages/workbench/build/darwin/',
	'packages/workbench/build/linux/',
	'packages/workbench/resources/darwin/',
	'packages/workbench/resources/linux/',
	'packages/workbench/resources/server/',
].map((prefix) => {
	const files = tracked.filter((p) => p.startsWith(prefix));
	return { prefix, files: files.length, bytes: files.reduce((a, p) => a + sizeOf(p), 0) };
});

// ---------- C 上游 dormant ----------
function dirStats(prefix) {
	const files = tracked.filter((p) => p.startsWith(prefix));
	return {
		prefix,
		files: files.length,
		tsFiles: files.filter((p) => /\.tsx?$/.test(p)).length,
		bytes: files.reduce((a, p) => a + sizeOf(p), 0),
	};
}
const stockChat = dirStats('packages/workbench/src/vs/workbench/contrib/chat/');
const chatImportRe = /(?:from\s+|import\(\s*)['"][^'"]*\/chat\/[^'"]*['"]/g;
const chatConsumers = corpus.filter(
	(f) => f.path.startsWith('packages/workbench/src/') && !f.path.startsWith('packages/workbench/src/vs/workbench/contrib/chat/') && /contrib\/chat\//.test(f.text),
);
const chatConsumerImports = chatConsumers.reduce((n, f) => n + (f.text.match(chatImportRe) || []).length, 0);
const dormantDirs = ['inlineCompletions', 'mcp']
	.map((n) => dirStats(`packages/workbench/src/vs/workbench/contrib/${n}/`))
	.filter((d) => d.files > 0)
	.map((d) => {
		const re = new RegExp(`['"][^'"]*\\/contrib\\/${d.prefix.split('/').slice(-2)[0]}\\/`);
		const outside = corpus.filter(
			(f) => f.path.startsWith('packages/workbench/src/') && !f.path.startsWith(d.prefix) && re.test(f.text),
		).length;
		return { ...d, externalFilesReferencing: outside };
	});
const r22Stub = 'packages/workbench/src/vs/workbench/contrib/dsh/browser/stubs/dshTerminalChatServiceStub.ts';
const r22 = tracked.includes(r22Stub) ? { path: r22Stub, bytes: sizeOf(r22Stub) } : null;

// ---------- D 工程与测试资产（只汇总） ----------
const dScopes = [
	['packages/workbench/test/', 'Workbench 测试'],
	['packages/workbench/build/', 'Workbench 构建脚本'],
	['packages/workbench/extensions/', '内置扩展（allowlist 41 个打包）'],
	['.github/', 'GitHub 配置'],
	['.vscode/', '仓库 VS Code 配置'],
	['.devcontainer/', 'Dev Container'],
	['.config/', '工具配置'],
	['.eslint-plugin-local/', '本地 eslint 插件'],
	['scripts/', '工程脚本与探针'],
];
const dSummary = dScopes.map(([prefix, label]) => ({ prefix, label, ...dirStats(prefix) }));

// ---------- 汇总 ----------
const report = {
	schema: 1,
	kind: 'dsh-orphan-audit',
	generatedFrom: 'git ls-files（tracked only）',
	counts: {
		trackedFiles: tracked.length,
		ownSourceFiles: ownFiles.length,
		ownZeroRef: ownZero.length,
		ownTestOrScriptOnly: orphans.length,
		extAllowlist: allowlist.length,
		extDirsOnDisk: extDirs.length,
		extNotInAllowlist: extNotAllowed.length,
	},
	A: { zeroRef: ownZero, testOrScriptOnly: orphans },
	B: {
		cli: { ...cliStats, refsInOwnScopes: cliRefs },
		extensionsNotInAllowlist: extOnDiskNotAllowed,
		extensionsAllowlistMissingOnDisk: extAllowedMissing,
		dshTree: { fork: dshFork, nonFork: dshNonFork, ideOverlays: dshOverlays, forkPackages: [...forkPackages].sort(), note: 'dsh/client 非 fork 包=保留参照（overlay 升级对比 + borrow 基线），不建议删' },
		upstreamPlatformAssets,
	},
	C: {
		stockChat: { ...stockChat, consumerFiles: chatConsumers.length, consumerImportLines: chatConsumerImports },
		otherAiDirs: dormantDirs,
		r22Stub: r22,
	},
	D: dSummary,
};

if (outFile) writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n');
if (wantJson) {
	console.log(JSON.stringify(report, null, 2));
} else {
	const mb = (b) => (b / 1048576).toFixed(2) + ' MB';
	console.log(`tracked=${tracked.length}  ownSrc=${ownFiles.length}`);
	console.log('\n[A] 自有零引用死码：' + ownZero.length);
	for (const o of ownZero) console.log(`  - ${o.path} (${o.bytes} B) ${o.note}`);
	console.log(`[A] 仅探针/脚本引用（需人工核）：${orphans.length}`);
	for (const o of orphans) console.log(`  - ${o.path} (${o.bytes} B) ${o.note}`);
	console.log(`\n[B] cli/: ${cliStats.files} files, ${mb(cliStats.bytes)}；自有范围引用命中 ${JSON.stringify(cliRefs)}`);
	console.log(`[B] 未进 allowlist 的内置扩展：${extNotAllowed.length}/${extDirs.length}（磁盘目录数）`);
	for (const e of extOnDiskNotAllowed) console.log(`  - ${e.name}: ${e.files} files, ${mb(e.bytes)}`);
	if (extAllowedMissing.length) console.log(`[B] allowlist 有但磁盘无目录：${extAllowedMissing.join(', ')}`);
	console.log(`[B] dsh/ 树：client fork ${dshFork.packages} 包 ${dshFork.files} files ${mb(dshFork.bytes)}；client 非 fork ${dshNonFork.packages} 包 ${dshNonFork.files} files ${mb(dshNonFork.bytes)}（保留参照）；ide-overlays ${dshOverlays.files} files ${mb(dshOverlays.bytes)}`);
	for (const a of upstreamPlatformAssets) console.log(`  - ${a.prefix}: ${a.files} files, ${mb(a.bytes)}`);
	console.log(`\n[C] stock Chat: ${stockChat.files} files (${stockChat.tsFiles} 个 .ts) ${mb(stockChat.bytes)}；外部引用 ${chatConsumers.length} 文件 / ${chatConsumerImports} 条 import`);
	for (const d of dormantDirs) console.log(`  - ${d.prefix}: ${d.files} files (${d.tsFiles} 个 .ts) ${mb(d.bytes)}；外部引用文件 ${d.externalFilesReferencing}`);
	if (r22) console.log(`  - R-22 stub: ${r22.path} (${r22.bytes} B)`);
	console.log('\n[D] 工程与测试资产（保留）:');
	for (const d of dSummary) console.log(`  - ${d.label} ${d.prefix}: ${d.files} files, ${mb(d.bytes)}`);
}