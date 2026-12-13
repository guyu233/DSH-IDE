/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { patchDshBootModuleDrop } from '../../electron-browser/dshBootModuleDrop.js';
import {
	captureDshShortcutsRegistry,
	clearDshShortcutsRegistry,
	getCapturedDshShortcutsRegistry,
	invokeDshShortcutCommand,
	isDshShortcutBridgeReady,
} from '../../common/dshShortcutInvoke.js';
import { wrapDshShortcutsCoreRegistration } from '../../common/dshShortcutServiceFence.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';

suite('DSH boot module drop', () => {
	ensureNoDisposablesAreLeakedInTestSuite();

	test('does not load UI shortcuts / bottom-panel modules; allows shortcuts core', () => {
		const loaded: string[] = [];
		const loader = {
			load: (value: { id?: string }) => {
				if (typeof value.id === 'string') {
					loaded.push(value.id);
				}
			},
		};

		patchDshBootModuleDrop(loader);
		for (const id of [
			'@deepseek-ai/dsh-client-shortcuts',
			'@deepseek-ai/dsh-client-ui-shortcuts',
			'dsh-better-sidebar',
			'@deepseek-ai/dsh-experimental-inspector',
			'other',
		]) {
			loader.load({ id, factory: () => id });
		}

		assert.deepStrictEqual(loaded, ['@deepseek-ai/dsh-client-shortcuts', 'other']);
	});

	test('leaves unrelated registrations untouched', () => {
		let registration: { factory: () => string } | undefined;
		const loader = {
			load: (value: { factory: () => string }) => {
				registration = value;
			},
		};
		const originalFactory = () => 'original';

		patchDshBootModuleDrop(loader);
		loader.load({ id: 'other', factory: originalFactory });

		assert.strictEqual(registration?.factory, originalFactory);
	});

	test('shortcuts core factory fences dispatch and captures invoke', () => {
		captureDshShortcutsRegistry(undefined);

		class FakeShortcutsService {
			readonly registry = {
				dispatchCalls: 0,
				invokeCalls: [] as string[],
				dispatch() {
					this.dispatchCalls++;
					return { status: 'handled' };
				},
				invoke(id: string) {
					this.invokeCalls.push(id);
				},
			};
			constructor() {
				// registry is assigned as a field above
			}
		}

		const registration = wrapDshShortcutsCoreRegistration({
			id: '@deepseek-ai/dsh-client-shortcuts',
			factory: () => ({ default: FakeShortcutsService }),
		}) as { factory: (require: (id: string) => unknown) => { default: new (...args: unknown[]) => FakeShortcutsService } };

		const exportsValue = registration.factory(() => undefined);
		const instance = new exportsValue.default();
		const registry = getCapturedDshShortcutsRegistry();
		assert.ok(registry);
		assert.deepStrictEqual(registry!.dispatch?.({}, {}, () => undefined), { status: 'pass' });
		assert.strictEqual(instance.registry.dispatchCalls, 0);
		assert.ok(isDshShortcutBridgeReady());
		assert.ok(invokeDshShortcutCommand('settings.open'));
		assert.deepStrictEqual(instance.registry.invokeCalls, ['settings.open']);
		clearDshShortcutsRegistry();
		assert.ok(!isDshShortcutBridgeReady());
	});

	test('fences a direct function export (the shipped shortcuts bundle)', () => {
		captureDshShortcutsRegistry(undefined);
		class DirectShortcutsService {
			readonly registry = {
				dispatch() {
					return { status: 'handled' };
				},
				invoke() {
					// captured by the fence
				},
			};
		}

		const registration = wrapDshShortcutsCoreRegistration({
			id: '@deepseek-ai/dsh-client-shortcuts',
			factory: () => DirectShortcutsService,
		}) as { factory: () => new (...args: unknown[]) => DirectShortcutsService };

		const Fenced = registration.factory();
		new Fenced();
		assert.ok(isDshShortcutBridgeReady());
		assert.deepStrictEqual(getCapturedDshShortcutsRegistry()!.dispatch?.({}, {}, () => undefined), { status: 'pass' });
		clearDshShortcutsRegistry();
	});
});
