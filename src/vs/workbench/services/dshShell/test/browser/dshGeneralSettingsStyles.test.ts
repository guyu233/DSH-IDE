/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { patchDshBootModuleDrop } from '../../electron-browser/dshBootModuleDrop.js';

const id = '@deepseek-ai/dsh-client-ui-settings-general';
const path = 'src/client/GeneralSection.module.css';
const outlet = '.test_card>[data-slot="settings.general.group"]>[data-slot-item]>[data-slot]>';
const item = `${outlet}[data-slot-item]`;
const error = `${outlet}[data-slot-error]`;
const last = ':where(:not(:has(~[data-slot-error],~[data-slot-item]>*)))';
const originalCss = `.test_card{--dsw-alias-border-l2:rgb(1,2,3)}${item}>:last-child,${error}{border-bottom:.5px solid var(--dsw-alias-border-l2)}`
	+ `${item}${last}>:last-child,${error}${last}{border-bottom:none}`;

function registration(css = originalCss) {
	return { id, factory: () => ({}), meta: () => ({ stylesheets: { [path]: { text: () => css }, 'other.css': { text: () => originalCss } } }) };
}

function stylesOf(module: ReturnType<typeof registration>, key = path) {
	return module.meta().stylesheets[key].text();
}

suite('DSH General Settings styles', () => {
	test('handles queued, static and late modules and leaves unmatched styles alone', () => {
		const received: ReturnType<typeof registration>[] = [];
		const pendingQueue = [registration()];
		const load = (value: ReturnType<typeof registration>) => received.push(value);
		const loader = {
			pendingQueue,
			load,
			create: (options: { staticModules: ReturnType<typeof registration>[] }) => {
				received.push(...options.staticModules);
				loader.load = load; // The client module system replaces the facade's load method.
			},
		};
		patchDshBootModuleDrop(loader);
		loader.create({ staticModules: [registration()] });
		loader.load(registration());
		for (const module of [...pendingQueue, ...received]) {
			assert.ok(!stylesOf(module).includes(`${item}${last}>:last-child`));
			assert.ok(stylesOf(module).includes(`border-bottom:var(--dsh-ide-settings-item-divider,`));
			assert.strictEqual(stylesOf(module, 'other.css'), originalCss);
		}
		const unrelated = { ...registration(), id: 'another-plugin' };
		loader.load(unrelated);
		assert.strictEqual(received.at(-1), unrelated);
		const unknownCss = originalCss.replace(':.5px solid', ':1px solid');
		loader.load(registration(unknownCss));
		assert.strictEqual(stylesOf(received.at(-1)!), unknownCss);
	});

	test('keeps the same borders around errors, empty outlets and registrations as they change', () => {
		const queue = [registration()];
		patchDshBootModuleDrop({ pendingQueue: queue });
		const style = document.createElement('style');
		const attach = (parent: HTMLElement, attribute?: string, value = '') => {
			const child = document.createElement('div');
			if (attribute) {
				child.setAttribute(attribute, value);
			}
			parent.append(child);
			return child;
		};
		const card = document.createElement('div');
		card.className = 'test_card';
		const group = attach(card, 'data-slot', 'settings.general.group');
		const list = attach(attach(group, 'data-slot-item'), 'data-slot');
		const first = attach(list, 'data-slot-item');
		const inner = attach(first);
		const row = attach(first);
		const empty = attach(list, 'data-slot-item');
		const failure = attach(list, 'data-slot-error');
		const borders = (css: string, elements: HTMLElement[]) => {
			style.textContent = css;
			return elements.map(element => getComputedStyle(element).borderBottomStyle);
		};
		const compare = (elements: HTMLElement[], expected: string[]) => {
			assert.deepStrictEqual(borders(originalCss, elements), expected);
			assert.deepStrictEqual(borders(stylesOf(queue[0]), elements), expected);
		};
		document.head.append(style);
		document.body.append(card);
		try {
			compare([inner, row, failure], ['none', 'solid', 'none']);
			const lastRow = attach(attach(list, 'data-slot-item'));
			compare([row, failure, lastRow], ['solid', 'solid', 'none']);
			failure.remove();
			lastRow.remove();
			compare([inner, row, empty], ['none', 'none', 'none']);
		} finally {
			style.remove();
			card.remove();
		}
	});
});
