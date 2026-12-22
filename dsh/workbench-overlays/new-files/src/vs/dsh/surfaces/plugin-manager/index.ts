/*---------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

/**
 * plugin-manager surface entry.
 *
 * Wave 1 wires the door only: a Workbench command opens the official DSH
 * Plugins panel through the DSH client's own `ctx.pluginNavigation.openList()`.
 * The actual Plugins page is owned by the DSH client (`ui-plugin-manager`); no
 * second plugin manager is built here.
 */

import { Action2, registerAction2 } from '../../../platform/actions/common/actions.js';
import { ServicesAccessor } from '../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../platform/notification/common/notification.js';

export const DSH_OPEN_PLUGIN_MANAGER_COMMAND_ID = 'dsh.openPluginManager';

interface IPluginNavigation {
	openList(): void;
}

function getPluginNavigation(): IPluginNavigation | undefined {
	const g = globalThis as {
		__ModuleLoader__?: { context?: { get?(name: string): unknown }; ctx?: { get?(name: string): unknown } };
		__DSH_CORDIS__?: { get?(name: string): unknown };
	};
	for (const root of [g.__DSH_CORDIS__, g.__ModuleLoader__?.context, g.__ModuleLoader__?.ctx]) {
		const nav = root?.get?.('pluginNavigation') as IPluginNavigation | undefined;
		if (nav && typeof nav.openList === 'function') {
			return nav;
		}
	}
	return undefined;
}

class OpenDshPluginManagerAction extends Action2 {
	constructor() {
		super({
			id: DSH_OPEN_PLUGIN_MANAGER_COMMAND_ID,
			title: { value: 'DSH: Open Plugin Manager', original: 'DSH: Open Plugin Manager' },
			category: { value: 'DSH', original: 'DSH' },
			f1: true,
		});
	}

	override run(accessor: ServicesAccessor): void {
		const nav = getPluginNavigation();
		if (!nav) {
			accessor.get(INotificationService).warn('DSH \u8fd0\u884c\u65f6\u5c1a\u672a\u5c31\u7eea\uff0c\u65e0\u6cd5\u6253\u5f00\u63d2\u4ef6\u7ba1\u7406\u3002');
			return;
		}
		nav.openList();
	}
}

export async function activate(): Promise<() => void> {
	const registration = registerAction2(OpenDshPluginManagerAction);
	return () => {
		registration.dispose();
	};
}
