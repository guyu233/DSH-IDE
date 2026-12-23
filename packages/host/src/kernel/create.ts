/**
 * W4.1 kernel composition: the one entry that wires the five kernel modules.
 * No adapter import — everything comes through the injected ports.
 */
import type { Clock, RuntimePort, TraceSink } from './ports.ts'
import { createLifecycleKernel } from './lifecycle/controller.ts'
import { createInbox } from './capability/inbox.ts'
import { createWindowRegistry } from './capability/window-registry.ts'

export function createKernel(deps: { runtime: RuntimePort; clock: Clock; trace: TraceSink }) {
	const lifecycle = createLifecycleKernel(deps)
	const broker = createInbox()
	const windows = createWindowRegistry()
	return {
		...lifecycle,
		get appDir() {
			return lifecycle.appDir
		},
		broker,
		windows,
	}
}
