/**
 * Copy editable dsh/client/<pkg> sources into dsh/harness/packages/client/<pkg>
 * (excluding generated lib/), so the real tsdown graph builds our tree.
 *
 * compose-shell is IDE-only and is not overlaid onto ui-layout here; the
 * harness still builds upstream ui-layout, then DSH-IDE remaps at runtime.
 */
import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const srcRoot = join(repoRoot, 'dsh', 'client');
const destRoot = join(repoRoot, 'dsh', 'harness', 'packages', 'client');

const SKIP_DIRS = new Set(['compose-shell', 'node_modules', '.git']);
const SKIP_NAMES = new Set(['lib-manifest.json', 'CLOSURE.md', 'LIB_SOURCE.md', 'SOURCE.md', 'README.md']);

if (!existsSync(destRoot)) {
	console.error('missing harness client tree; run scripts/ensure-dsh-harness.mjs first');
	process.exit(1);
}

const overlaid = [];
for (const ent of readdirSync(srcRoot, { withFileTypes: true })) {
	if (!ent.isDirectory() || SKIP_DIRS.has(ent.name)) {
		continue;
	}
	const from = join(srcRoot, ent.name);
	const to = join(destRoot, ent.name);
	if (!existsSync(join(from, 'package.json'))) {
		continue;
	}
	if (existsSync(to)) {
		rmSync(to, { recursive: true, force: true });
	}
	mkdirSync(dirname(to), { recursive: true });
	cpSync(from, to, {
		recursive: true,
		filter: (p) => {
			const base = p.split(/[/\\]/).pop();
			if (base === 'lib' || base === 'node_modules') {
				return false;
			}
			if (SKIP_NAMES.has(base ?? '')) {
				return false;
			}
			try {
				return !statSync(p).isSymbolicLink();
			} catch {
				return true;
			}
		},
	});
	overlaid.push(ent.name);
	console.log(`overlay ${ent.name}`);
}

// Shared preset lives next to packages, not inside a package folder.
const preset = join(srcRoot, 'tsdown.client.ts');
if (existsSync(preset)) {
	cpSync(preset, join(destRoot, 'tsdown.client.ts'));
	console.log('overlay tsdown.client.ts');
}

writeFileSync(join(destRoot, '.dsh-overlay.json'), `${JSON.stringify({
	overlaid: overlaid.sort(),
	from: 'dsh/client',
	at: new Date().toISOString(),
}, null, '\t')}\n`);
console.log(`overlaid ${overlaid.length} packages → ${destRoot}`);
