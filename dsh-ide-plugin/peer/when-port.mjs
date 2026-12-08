/**
 * Wait for Host `webServer.port` without an interval ladder.
 * Prefer a live port, then `listening`, then a configurable property trap.
 *
 * @param {object} webServer Cordis webServer (may be a traceable proxy)
 * @param {(port: number) => void} onPort
 * @returns {() => void} dispose
 */
export function whenWebServerPort(webServer, onPort) {
	const server = unwrapWebServer(webServer)

	const read = () => {
		const port = server.port
		if (typeof port === 'number' && port > 0) return port
		// HMR can leave the plugin holding a traceable wrapper whose own `port`
		// property was never materialized; the service's public origin still
		// names the live listening port.
		if (typeof server.getOrigin === 'function') {
			try {
				const parsed = Number(new URL(server.getOrigin()).port)
				if (Number.isFinite(parsed) && parsed > 0) return parsed
			} catch {
				/* origin may be unavailable before listen */
			}
		}
		return undefined
	}

	const ready = read()
	if (ready !== undefined) {
		onPort(ready)
		return () => { /* already live */ }
	}

	let disposed = false
	/** @type {Array<() => void>} */
	const cleanups = []

	function cleanup() {
		while (cleanups.length) {
			try {
				cleanups.pop()()
			} catch {
				/* ignore */
			}
		}
	}

	function finish(port) {
		if (disposed) {
			return
		}
		disposed = true
		cleanup()
		onPort(port)
	}

	if (typeof server.on === 'function') {
		const onListening = () => {
			const port = read()
			if (port !== undefined) {
				finish(port)
			}
		}
		server.on('listening', onListening)
		cleanups.push(() => {
			server.off?.('listening', onListening)
			server.removeListener?.('listening', onListening)
		})
	}

	const stopTrap = trapPortAssignment(server, (port) => finish(port))
	if (stopTrap) {
		cleanups.push(stopTrap)
	}

	queueMicrotask(() => {
		const port = read()
		if (port !== undefined) {
			finish(port)
		}
	})

	return () => {
		disposed = true
		cleanup()
	}
}

/** Unwrap Cordis traceable proxy to the real webServer service object. */
export function unwrapWebServer(webServer) {
	const original = Reflect.get(webServer, Symbol.for('cordis.original'))
	return original !== null && typeof original === 'object' ? original : webServer
}

/**
 * Trap own data `port` assignment when the Host sets it after inject.
 * Never shadow a prototype accessor — that would hide the real listen port.
 * @returns {(() => void) | undefined}
 */
function trapPortAssignment(server, onPort) {
	const own = Object.getOwnPropertyDescriptor(server, 'port')
	const proto = Object.getPrototypeOf(server)
	const inherited = proto ? Object.getOwnPropertyDescriptor(proto, 'port') : undefined
	if (!own && inherited && (inherited.get || inherited.set)) {
		return undefined
	}
	if (own && own.configurable === false) {
		return undefined
	}
	if (own && (own.get || own.set) && own.configurable !== true) {
		return undefined
	}

	let current = own && 'value' in own ? own.value : undefined
	let restored = false

	const restore = () => {
		if (restored) {
			return
		}
		restored = true
		try {
			if (own) {
				Object.defineProperty(server, 'port', own)
			} else {
				delete server.port
				if (current !== undefined) {
					server.port = current
				}
			}
		} catch {
			/* Host may have sealed the property after listen */
		}
	}

	try {
		Object.defineProperty(server, 'port', {
			configurable: true,
			enumerable: true,
			get: () => current,
			set: (value) => {
				current = value
				if (typeof value === 'number' && value > 0) {
					onPort(value)
				}
			},
		})
	} catch {
		return undefined
	}

	return restore
}
