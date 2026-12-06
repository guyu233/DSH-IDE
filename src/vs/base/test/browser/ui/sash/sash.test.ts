/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { addDisposableListener } from '../../../../browser/dom.js';
import { Orientation, Sash } from '../../../../browser/ui/sash/sash.js';
import { toDisposable } from '../../../../common/lifecycle.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../common/utils.js';

suite('Sash', () => {

	const store = ensureNoDisposablesAreLeakedInTestSuite();

	const pointer = (type: string, id = 2, x = 32) => new PointerEvent(type, {
		pointerId: id, pointerType: 'mouse', isPrimary: true, button: 0,
		buttons: type === 'pointerup' ? 0 : 1, clientX: x, bubbles: true, cancelable: true,
	});

	test('relays drag events without installing a stylesheet; double-click still resets', () => {
		const container = document.body.appendChild(document.createElement('div'));
		store.add(toDisposable(() => container.remove()));
		const sash = store.add(new Sash(container, { getVerticalSashLeft: () => 0 }, { orientation: Orientation.VERTICAL }));
		const handle = container.querySelector<HTMLElement>('.monaco-sash')!;
		const sheetCount = document.styleSheets.length;
		const events: (string | number)[] = [];
		store.add(sash.onDidStart(() => events.push('start')));
		store.add(sash.onDidChange(e => events.push(e.currentX - e.startX)));
		store.add(sash.onDidEnd(() => events.push('end')));
		store.add(sash.onDidReset(() => events.push('reset')));

		handle.dispatchEvent(pointer('pointerdown'));
		assert.ok(handle.classList.contains('active'));
		assert.match(handle.style.cursor, /resize$/);
		assert.strictEqual(document.styleSheets.length, sheetCount);
		handle.dispatchEvent(pointer('pointermove', 3, 64));
		handle.dispatchEvent(pointer('pointermove', 2, 64));
		handle.dispatchEvent(pointer('pointerup'));
		assert.ok(!handle.classList.contains('active'));
		assert.strictEqual(handle.style.cursor, '');
		handle.dispatchEvent(pointer('pointerdown'));
		handle.dispatchEvent(pointer('pointerup'));
		handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		assert.deepStrictEqual(events, ['start', 32, 'end', 'start', 'end', 'reset']);
	});

	test('cleans up a drag on cancellation and disposal without blocking later clicks', () => {
		const container = document.body.appendChild(document.createElement('div'));
		const iframe = container.appendChild(document.createElement('iframe'));
		store.add(toDisposable(() => container.remove()));
		const sash = store.add(new Sash(container, { getVerticalSashLeft: () => 0 }, { orientation: Orientation.VERTICAL }));
		const handle = container.querySelector<HTMLElement>('.monaco-sash')!;
		let ends = 0;
		let clicks = 0;
		store.add(sash.onDidEnd(() => ends++));
		store.add(addDisposableListener(container, 'click', () => clicks++));

		handle.dispatchEvent(pointer('pointerdown'));
		assert.ok(iframe.classList.contains('pointer-events-disabled'));
		handle.dispatchEvent(pointer('pointercancel'));
		assert.strictEqual(ends, 1);
		assert.ok(!iframe.classList.contains('pointer-events-disabled'));
		assert.ok(!handle.classList.contains('active'));

		handle.dispatchEvent(pointer('pointerdown'));
		sash.dispose();
		assert.strictEqual(ends, 2);
		assert.ok(!iframe.classList.contains('pointer-events-disabled'));
		container.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		assert.strictEqual(clicks, 1);
	});

	test('ends a linked drag when its initiating sash is disposed', () => {
		const container = document.body.appendChild(document.createElement('div'));
		store.add(toDisposable(() => container.remove()));
		const createSash = () => store.add(new Sash(container, { getVerticalSashLeft: () => 0 }, { orientation: Orientation.VERTICAL }));
		const source = createSash();
		const linked = createSash();
		source.linkedSash = linked;
		linked.linkedSash = source;
		const [sourceElement, linkedElement] = container.querySelectorAll('.monaco-sash');
		let linkedEnds = 0;
		store.add(linked.onDidEnd(() => linkedEnds++));
		sourceElement.dispatchEvent(pointer('pointerdown'));
		assert.ok(linkedElement.classList.contains('active'));
		source.dispose();
		assert.ok(!linkedElement.classList.contains('active'));
		assert.strictEqual(linkedEnds, 1);
		linkedElement.dispatchEvent(pointer('pointerup'));
		assert.strictEqual(linkedEnds, 1);
	});

	test('keeps leased and pre-existing classes until their owners release them', () => {
		const container = document.createElement('div');
		const sash = store.add(new Sash(container, { getVerticalSashLeft: () => 0 }, { orientation: Orientation.VERTICAL }));
		const firstLease = store.add(sash.addClass('leased'));
		const secondLease = store.add(sash.addClass('leased'));
		const preExistingClassLease = store.add(sash.addClass('vertical'));
		const sashElement = container.querySelector('.monaco-sash');
		const leasedClassStates = [sashElement?.classList.contains('leased')];

		firstLease.dispose();
		leasedClassStates.push(sashElement?.classList.contains('leased'));

		secondLease.dispose();
		leasedClassStates.push(sashElement?.classList.contains('leased'));

		preExistingClassLease.dispose();

		assert.deepStrictEqual({
			leasedClassStates,
			preExistingClassAfterRelease: sashElement?.classList.contains('vertical'),
		}, {
			leasedClassStates: [true, true, false],
			preExistingClassAfterRelease: true,
		});
	});
});
