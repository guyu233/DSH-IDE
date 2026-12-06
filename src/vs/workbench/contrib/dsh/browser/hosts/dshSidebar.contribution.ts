/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Rightbar product surface is the always-on dock (`dshRightbarDock`), not an
 * editor tab. Keep ids exported for any leftover command references.
 */
import './dshRightbarDock.js';
import { DSH_OPEN_SIDEBAR_COMMAND_ID } from './dshSidebarIds.js';
import { localize2 } from '../../../../../nls.js';
import { registerAction2, Action2 } from '../../../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { getActiveWindow } from '../../../../../base/browser/dom.js';
import { DSH_REVEAL_RIGHTBAR_EVENT } from './dshRightbarDock.js';

registerAction2(class RevealDshRightbarAction extends Action2 {
	constructor() {
		super({
			id: DSH_OPEN_SIDEBAR_COMMAND_ID,
			title: localize2('dsh.openRightbar', 'DSH: Open Rightbar'),
			category: localize2('dsh.category', 'DSH'),
			f1: true,
		});
	}

	async run(_accessor: ServicesAccessor): Promise<void> {
		getActiveWindow().dispatchEvent(new CustomEvent(DSH_REVEAL_RIGHTBAR_EVENT));
	}
});
