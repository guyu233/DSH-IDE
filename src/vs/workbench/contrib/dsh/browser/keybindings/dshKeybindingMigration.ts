/*---------------------------------------------------------------------------------------------
 *  Copyright (c) DSH-IDE contributors. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { VSBuffer } from '../../../../../base/common/buffer.js';
import * as json from '../../../../../base/common/json.js';
import { Disposable } from '../../../../../base/common/lifecycle.js';
import { localize } from '../../../../../nls.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { INotificationService, Severity } from '../../../../../platform/notification/common/notification.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { migrateLegacyCtrlKChordKey } from '../../../../services/keybinding/common/dshKeybindingPolicy.js';
import { IUserDataProfileService } from '../../../../services/userDataProfile/common/userDataProfile.js';

/** Bump when migration rules change so failed/incomplete runs can retry. */
const MIGRATION_STORAGE_KEY = 'dsh.keybindings.chordMigration.v3';

class DshKeybindingMigrationContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.dshKeybindingMigration';

	constructor(
		@IStorageService storageService: IStorageService,
		@IUserDataProfileService private readonly userDataProfileService: IUserDataProfileService,
		@IFileService private readonly fileService: IFileService,
		@ILogService private readonly logService: ILogService,
		@INotificationService private readonly notificationService: INotificationService,
	) {
		super();
		if (storageService.getBoolean(MIGRATION_STORAGE_KEY, StorageScope.PROFILE, false)) {
			return;
		}
		void this.run(storageService);
	}

	private async run(storageService: IStorageService): Promise<void> {
		try {
			const resource = this.userDataProfileService.currentProfile.keybindingsResource;
			if (!(await this.fileService.exists(resource))) {
				// No file yet — mark done; fresh profiles use product defaults.
				storageService.store(MIGRATION_STORAGE_KEY, true, StorageScope.PROFILE, StorageTarget.MACHINE);
				return;
			}
			const content = (await this.fileService.readFile(resource)).value.toString();
			const parseErrors: json.ParseError[] = [];
			const parsed = json.parse(content, parseErrors);
			if (parseErrors.length || !Array.isArray(parsed)) {
				// Leave unmarked so a later start can retry after the user fixes JSON.
				this.logService.warn('[dsh] keybinding chord migration skipped: invalid keybindings.json');
				return;
			}

			let changed = 0;
			for (const entry of parsed) {
				if (!entry || typeof entry !== 'object' || typeof (entry as { key?: unknown }).key !== 'string') {
					continue;
				}
				const key = (entry as { key: string }).key;
				const next = migrateLegacyCtrlKChordKey(key);
				if (next && next !== key) {
					(entry as { key: string }).key = next;
					changed++;
				}
			}

			if (changed > 0) {
				await this.fileService.writeFile(resource, VSBuffer.fromString(JSON.stringify(parsed, null, '\t')));
				this.notificationService.notify({
					severity: Severity.Info,
					message: localize(
						'dsh.keybindingMigration.done',
						"DSH-IDE updated {0} user keybinding chord(s) from Ctrl/Cmd+K to Ctrl/Cmd+R. Toggle Chat keeps Ctrl/Cmd+K; Voice is Ctrl/Cmd+Shift+Space.",
						changed,
					),
				});
			}
			storageService.store(MIGRATION_STORAGE_KEY, true, StorageScope.PROFILE, StorageTarget.MACHINE);
		} catch (err) {
			this.logService.warn('[dsh] keybinding chord migration failed', err);
			// Do not mark migrated — allow retry next launch.
		}
	}
}

registerWorkbenchContribution2(DshKeybindingMigrationContribution.ID, DshKeybindingMigrationContribution, WorkbenchPhase.Eventually);
