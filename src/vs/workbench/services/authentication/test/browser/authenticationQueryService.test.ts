/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as assert from 'assert';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { TestInstantiationService } from '../../../../../platform/instantiation/test/common/instantiationServiceMock.js';
import { ILogService, NullLogService } from '../../../../../platform/log/common/log.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { TestStorageService } from '../../../../test/common/workbenchTestServices.js';
import { IAuthenticationQueryService } from '../../common/authenticationQuery.js';
import { AuthenticationQueryService } from '../../browser/authenticationQueryService.js';
import { IAuthenticationService, IAuthenticationExtensionsService } from '../../common/authentication.js';
import { IAuthenticationUsageService } from '../../browser/authenticationUsageService.js';
import { IAuthenticationAccessService } from '../../browser/authenticationAccessService.js';
import {
	TestUsageService,
	TestAccessService,
	TestExtensionsService,
	TestAuthenticationService,
	createProvider,
} from './authenticationQueryServiceMocks.js';

suite('AuthenticationQueryService Integration Tests', () => {
	const disposables = ensureNoDisposablesAreLeakedInTestSuite();

	let queryService: IAuthenticationQueryService;
	let authService: TestAuthenticationService;
	let usageService: TestUsageService;
	let accessService: TestAccessService;

	setup(() => {
		const instantiationService = disposables.add(new TestInstantiationService());

		const storageService = disposables.add(new TestStorageService());
		instantiationService.stub(IStorageService, storageService);
		instantiationService.stub(ILogService, new NullLogService());

		authService = disposables.add(new TestAuthenticationService());
		instantiationService.stub(IAuthenticationService, authService);

		usageService = disposables.add(new TestUsageService());
		accessService = disposables.add(new TestAccessService());

		instantiationService.stub(IAuthenticationUsageService, usageService);
		instantiationService.stub(IAuthenticationAccessService, accessService);
		instantiationService.stub(IAuthenticationExtensionsService, disposables.add(new TestExtensionsService()));

		queryService = disposables.add(instantiationService.createInstance(AuthenticationQueryService));
	});

	test('usage tracking stores and retrieves data correctly', () => {
		const extensionQuery = queryService.provider('github').account('user@example.com').extension('my-extension');

		assert.strictEqual(extensionQuery.getUsage().length, 0);

		extensionQuery.addUsage(['read', 'write'], 'My Extension');
		const usage = extensionQuery.getUsage();
		assert.strictEqual(usage.length, 1);
		assert.strictEqual(usage[0].extensionId, 'my-extension');
		assert.strictEqual(usage[0].extensionName, 'My Extension');
		assert.deepStrictEqual(usage[0].scopes, ['read', 'write']);

		extensionQuery.addUsage(['admin'], 'My Extension');
		assert.strictEqual(extensionQuery.getUsage().length, 2);
	});

	test('access control persists across queries', () => {
		const extensionQuery = queryService.provider('github').account('user@example.com').extension('my-extension');

		extensionQuery.setAccessAllowed(true, 'My Extension');
		assert.strictEqual(extensionQuery.isAccessAllowed(), true);

		const newQuery = queryService.provider('github').account('user@example.com').extension('my-extension');
		assert.strictEqual(newQuery.isAccessAllowed(), true);

		extensionQuery.setAccessAllowed(false, 'My Extension');
		assert.strictEqual(newQuery.isAccessAllowed(), false);
	});

	test('account preferences are stored and retrieved', () => {
		const preferenceQuery = queryService.provider('github').extension('my-extension');
		assert.strictEqual(preferenceQuery.getPreferredAccount(), undefined);

		preferenceQuery.setPreferredAccount({ id: 'user', label: 'user@example.com' });
		assert.strictEqual(preferenceQuery.getPreferredAccount(), 'user@example.com');

		preferenceQuery.removeAccountPreference();
		assert.strictEqual(preferenceQuery.getPreferredAccount(), undefined);
	});

	test('account remove clears extension access and usage', () => {
		const accountQuery = queryService.provider('github').account('user@example.com');
		accountQuery.extension('ext1').setAccessAllowed(true, 'Extension 1');
		accountQuery.extension('ext1').addUsage(['read'], 'Extension 1');

		assert.strictEqual(accountQuery.extension('ext1').isAccessAllowed(), true);
		assert.strictEqual(accountQuery.extension('ext1').getUsage().length, 1);

		accountQuery.remove();

		assert.strictEqual(accountQuery.extension('ext1').isAccessAllowed(), undefined);
		assert.strictEqual(accountQuery.extension('ext1').getUsage().length, 0);
	});

	test('entities query reports extension usage only', () => {
		const accountQuery = queryService.provider('github').account('user@example.com');
		accountQuery.extension('ext1').setAccessAllowed(true, 'Extension 1');
		accountQuery.extension('ext1').addUsage(['read'], 'Extension 1');

		assert.strictEqual(accountQuery.entities().hasAnyUsage(), true);
		assert.deepStrictEqual(accountQuery.entities().getEntityCount(), { extensions: 1, total: 1 });

		const seen: string[] = [];
		accountQuery.entities().forEach((id, type) => {
			seen.push(`${type}:${id}`);
		});
		assert.deepStrictEqual(seen, ['extension:ext1']);
	});

	test('clearAllData clears extension auth data', async () => {
		authService.registerAuthenticationProvider('github', createProvider({ id: 'github', label: 'GitHub' }));
		authService.addAccounts('github', [{ id: 'user', label: 'user@example.com' }]);

		const accountQuery = queryService.provider('github').account('user@example.com');
		accountQuery.extension('ext1').setAccessAllowed(true, 'Extension 1');
		accountQuery.extension('ext1').addUsage(['read'], 'Extension 1');

		await queryService.clearAllData('CLEAR_ALL_AUTH_DATA');

		assert.strictEqual(accountQuery.extension('ext1').isAccessAllowed(), undefined);
		assert.strictEqual(accountQuery.extension('ext1').getUsage().length, 0);
		assert.strictEqual(accessService.readAllowedExtensions('github', 'user@example.com').length, 0);
		assert.strictEqual(usageService.readAccountUsages('github', 'user@example.com').length, 0);
	});
});
