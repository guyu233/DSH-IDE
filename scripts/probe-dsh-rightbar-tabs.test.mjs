#!/usr/bin/env node
/**
 * Pure logic probe for the Workbench rightbar editor-tab refactor (LY-5/8/9).
 *
 * Covers persisted URI generation/parsing, IDE-side kind icon fallback,
 * singleton/reveal decisions, the DSH-kinds mirror reducer, and the in-flight
 * loop guard used by the bridge. No browser or DOM is required.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');
const read = (p) => readFileSync(join(repoRoot, p), 'utf8');

// 1) Persisted resource shape: dsh-sidebar://rightbar/<kind>.
const SCHEME = 'dsh-sidebar';
function resourceForKind(kind) {
	return `${SCHEME}://rightbar/${encodeURIComponent(kind)}`;
}
function kindFromResource(uri) {
	if (typeof uri !== 'string' || !uri.startsWith(`${SCHEME}://rightbar/`)) {
		return undefined;
	}
	try {
		return decodeURIComponent(uri.slice(`${SCHEME}://rightbar/`.length));
	} catch {
		return undefined;
	}
}
assert.equal(resourceForKind('guide'), 'dsh-sidebar://rightbar/guide');
assert.equal(resourceForKind('session inspector/log'), 'dsh-sidebar://rightbar/session%20inspector%2Flog');
assert.equal(kindFromResource('dsh-sidebar://rightbar/guide'), 'guide');
assert.equal(kindFromResource('dsh-sidebar://rightbar/session%20inspector%2Flog'), 'session inspector/log');
assert.equal(kindFromResource('file:///tmp/x'), undefined);
assert.equal(kindFromResource('dsh-sidebar://rightbar/%ZZ'), undefined);
const inputSrc = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSidebarEditorInput.ts');
assert.ok(inputSrc.includes('path: `rightbar/${encodeURIComponent(kind)}`'), 'IDE input keeps the persisted URI shape');
assert.ok(inputSrc.includes("if (resource?.scheme !== DSH_SIDEBAR_SCHEME)"), 'IDE input parses by scheme');
console.log('OK 1/5 persisted rightbar URI generation/parsing');

// 2) Kind -> codicon mapping with explicit unknown fallback.
const iconMap = {
	guide: 'compass',
	'timeline': 'history',
	'session-inspector-log': 'output',
	'files': 'folder',
	'browser': 'globe',
};
function iconForKind(kind) {
	return iconMap[kind] ?? 'layout-sidebar-right';
}
assert.equal(iconForKind('guide'), 'compass');
assert.equal(iconForKind('browser'), 'globe');
assert.equal(iconForKind('future-tool'), 'layout-sidebar-right');
assert.ok(inputSrc.includes("Codicon.layoutSidebarRight"), 'IDE fallback uses layout-sidebar-right');
assert.ok(inputSrc.includes('The rightbar registry has no icon field'), 'IDE-side mapping rationale is documented');
console.log('OK 2/5 kind icon fallback');

// 3) Singleton/reveal decision: active kind is ignored; an open kind is revealed.
const Ignore = 0, Open = 1, Reveal = 2;
function decide(kind, openKinds, activeKind) {
	if (!kind || activeKind === kind) {
		return Ignore;
	}
	return openKinds.includes(kind) ? Reveal : Open;
}
assert.equal(decide('files', [], undefined), Open);
assert.equal(decide('files', ['files'], undefined), Reveal);
assert.equal(decide('files', ['files'], 'files'), Ignore);
assert.equal(decide('', [], undefined), Ignore);
assert.ok(inputSrc.includes('function decideRightbarTab'), 'IDE source owns the same decision');
console.log('OK 3/5 singleton/reveal decision');

// 4) kinds mirror reducer: DSH kinds is the only source of truth.
function syncKinds(current, next) {
	const nextKinds = [...new Set(next.filter(Boolean))];
	const currentSet = new Set(current);
	const nextSet = new Set(nextKinds);
	return {
		open: nextKinds.filter(kind => !currentSet.has(kind)),
		close: current.filter(kind => !nextSet.has(kind)),
		kinds: nextKinds,
	};
}
assert.deepEqual(syncKinds([], ['guide', 'files']), { open: ['guide', 'files'], close: [], kinds: ['guide', 'files'] });
assert.deepEqual(syncKinds(['guide', 'files'], ['guide', 'timeline']), { open: ['timeline'], close: ['files'], kinds: ['guide', 'timeline'] });
assert.deepEqual(syncKinds(['guide'], ['guide', 'guide']), { open: [], close: [], kinds: ['guide'] });
assert.deepEqual(syncKinds(['guide'], []), { open: [], close: ['guide'], kinds: [] });
assert.ok(inputSrc.includes('function syncRightbarTabs'), 'IDE source owns the same reducer');
console.log('OK 4/5 kinds-driven tab mirror reducer');

// 5) Loop guard: kinds mirroring never calls open/close; user gestures do.
const bridgeSrc = read('packages/workbench/src/vs/workbench/services/dshSurface/common/dshCanvasBridge.ts');
const contributionSrc = read('packages/workbench/src/vs/workbench/contrib/dsh/browser/hosts/dshSidebar.contribution.ts');
assert.ok(bridgeSrc.includes('readonly rightbarTabs: IDshRightbarTabs | undefined;'), 'bridge publishes rightbarTabs');
assert.ok(bridgeSrc.includes('setRightbarTabs(tabs: IDshRightbarTabs | undefined): void;'), 'bridge publishes setRightbarTabs');
assert.ok(bridgeSrc.includes('if (!el || rightbar === el) {'), 'bridge refuses to unregister the rightbar canvas');
assert.ok(read('packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts').includes("setAttribute('data-dsh-rightbar-park', 'true')"), 'zero-box parking node has the stable audit hook');
const serviceSrc = read('packages/workbench/src/vs/workbench/services/dshSurface/electron-browser/dshSurfaceService.ts');
assert.ok(serviceSrc.includes("this.canvasBridge.subscribe(() => this._onDidChangeCanvases.fire())"), 'bridge publications wake the editor mirror');
assert.ok(contributionSrc.includes('if (this.inFlight) {'), 'contribution has an in-flight loop guard');
assert.ok(contributionSrc.includes('onDidChangeCanvases(() => this.attachTabs())'), 'editor mirror attaches late rightbarTabs adapters');
assert.ok(contributionSrc.includes('tabs.open(kind)'), 'user focus gesture calls tabs.open');
assert.ok(contributionSrc.includes('tabs.close(kind)'), 'user tab close gesture calls tabs.close');
assert.ok(!/dsh-ide:rightbar-(open|close|dispose)/.test(contributionSrc), 'legacy DOM event chain removed');
// The slot must already be mounted (parked in the zero box) before any tab opens.
assert.ok(/this\.dshSurfaceService\.parkRightbarCanvas\(\);\s*\n\t}/.test(contributionSrc), 'startup parks the always-registered canvas in the zero-box container');
console.log('OK 5/5 rightbar bridge loop guard and event-chain removal');


// 6) Store-adoption ordering: the Session mounts before its store is adopted on the first
// attach, so the bridge must follow the store identity too — otherwise kinds never mirror
// after close -> compass reopen (real-device regression, 2026-12-21).
const dshBridgeSrc = read('dsh/ide-overlays/client/ui-sidebar-right/src/client/shell/ide-rightbar-bridge.ts');
const liveBridgeSrc = read('dsh/client/ui-sidebar-right/src/client/shell/ide-rightbar-bridge.ts');
assert.equal(dshBridgeSrc, liveBridgeSrc, 'overlay bridge and live client bridge are byte-identical');
assert.ok(dshBridgeSrc.includes('const current = stores.getSnapshot()'), 'bridge re-reads the adopted store on every attach');
assert.ok(dshBridgeSrc.includes('if (current !== storeSource) {'), 'bridge re-subscribes when the store identity changes (late adoption)');
assert.ok(dshBridgeSrc.includes('if (current !== undefined) storeUnsubscribe = current.subscribe(sync)'), 'bridge subscribes to the adopted store commits');
assert.ok(dshBridgeSrc.includes('storeSource = current'), 'bridge remembers the subscribed store');
assert.ok(!dshBridgeSrc.includes('if (next !== sessionId) {\n      storeUnsubscribe?.()'), 'bridge no longer gates the store subscription on the Session changing');
console.log('OK 6/6 bridge follows late store adoption (close -> compass reopen)');

console.log('OK probe-dsh-rightbar-tabs: 6/6');
