/*---------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------*/

import { Client as MessagePortClient } from '../../../../base/parts/ipc/common/ipc.mp.js';
import { IChannel, IServerChannel } from '../../../../base/parts/ipc/common/ipc.js';
import { ILogService } from '../../../../platform/log/common/log.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { ISharedProcessService } from '../../../../platform/ipc/electron-browser/services.js';
import { SharedProcessChannelConnection, SharedProcessRawConnection } from '../../../../platform/sharedProcess/common/sharedProcess.js';
import { mark } from '../../../../base/common/performance.js';
import { Barrier, timeout } from '../../../../base/common/async.js';
import { CancellationToken } from '../../../../base/common/cancellation.js';
import { Emitter, Event } from '../../../../base/common/event.js';
import { acquirePort } from '../../../../base/parts/ipc/electron-browser/ipc.mp.js';

export class SharedProcessService extends Disposable implements ISharedProcessService {

	declare readonly _serviceBrand: undefined;

	private withSharedProcessConnection: Promise<MessagePortClient> | undefined;

	private readonly restoredBarrier = new Barrier();

	/** Channels registered before the first connection; replayed when it is established (W2.5 Q51). */
	private readonly pendingChannels = new Map<string, IServerChannel<string>>();

	/** Listeners attached before the first connection; attached to the real channel lazily (W2.5 Q51). */
	private readonly pendingListeners: { channelName: string; event: string; arg: unknown; emitter: Emitter<unknown> }[] = [];

	constructor(
		readonly windowId: number,
		@ILogService private readonly logService: ILogService
	) {
		super();

		// W2.5 Q51: the shared process connection is created on demand. A window
		// that never uses a shared process channel never boots the shared process.
	}

	private ensureConnection(): Promise<MessagePortClient> {
		this.withSharedProcessConnection ??= this.connect();
		return this.withSharedProcessConnection;
	}

	private async connect(): Promise<MessagePortClient> {
		this.logService.trace('Renderer->SharedProcess#connect');

		// Our performance tests show that a connection to the shared
		// process can have significant overhead to the startup time
		// of the window because the shared process could be created
		// as a result. As such, make sure we await the `Restored`
		// phase before making a connection attempt, but also add a
		// timeout to be safe against possible deadlocks.

		await Promise.race([this.restoredBarrier.wait(), timeout(2000)]);

		// Acquire a message port connected to the shared process
		mark('code/willConnectSharedProcess');
		this.logService.trace('Renderer->SharedProcess#connect: before acquirePort');
		const port = await acquirePort(SharedProcessChannelConnection.request, SharedProcessChannelConnection.response);
		mark('code/didConnectSharedProcess');
		this.logService.trace('Renderer->SharedProcess#connect: connection established');

		const connection = this._register(new MessagePortClient(port, `window:${this.windowId}`));

		for (const [channelName, channel] of this.pendingChannels) {
			connection.registerChannel(channelName, channel);
		}
		this.pendingChannels.clear();

		for (const pending of this.pendingListeners) {
			connection.getChannel(pending.channelName).listen(pending.event, pending.arg)(value => pending.emitter.fire(value));
		}
		this.pendingListeners.length = 0;

		return connection;
	}

	notifyRestored(): void {
		if (!this.restoredBarrier.isOpen()) {
			this.restoredBarrier.open();
		}
	}

	getChannel(channelName: string): IChannel {
		// W2.5 Q51: a channel handle is a passive value object. Taking the channel
		// must not boot the shared process: `call` opens the connection, `listen`
		// only buffers (it subscribes when a connection is ever made).
		return {
			call: <T>(command: string, arg?: any, cancellationToken?: CancellationToken): Promise<T> =>
				this.ensureConnection().then(connection => connection.getChannel(channelName).call<T>(command, arg, cancellationToken)),
			listen: <T>(event: string, arg?: any): Event<T> => {
				const emitter = new Emitter<T>();
				if (this.withSharedProcessConnection) {
					void this.withSharedProcessConnection.then(connection => connection.getChannel(channelName).listen<T>(event, arg)(value => emitter.fire(value)));
				} else {
					this.pendingListeners.push({ channelName, event, arg, emitter: emitter as unknown as Emitter<unknown> });
				}
				return emitter.event;
			}
		};
	}

	registerChannel(channelName: string, channel: IServerChannel<string>): void {
		// W2.5 Q51: queue it — do not wait for the connection (that alone would
		// boot the shared process at startup).
		if (this.withSharedProcessConnection) {
			void this.withSharedProcessConnection.then(connection => connection.registerChannel(channelName, channel));
		} else {
			this.pendingChannels.set(channelName, channel);
		}
	}

	async createRawConnection(): Promise<MessagePort> {

		// Await initialization of the shared process
		await this.ensureConnection();

		// Create a new port to the shared process
		this.logService.trace('Renderer->SharedProcess#createRawConnection: before acquirePort');
		const port = await acquirePort(SharedProcessRawConnection.request, SharedProcessRawConnection.response);
		this.logService.trace('Renderer->SharedProcess#createRawConnection: connection established');

		return port;
	}
}
