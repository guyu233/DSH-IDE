/**
 * AO-17 P2 (LSH) — LSP base protocol framing: Content-Length headers over a byte stream.
 * Pure; no process or socket I/O.
 *
 *   frame: `Content-Length: <n>\r\n\r\n<utf8 JSON n bytes>` (optional Content-Type header ignored).
 */

export interface LspMessage { readonly [key: string]: unknown }

export function encodeLspMessage(message: unknown): Buffer {
	const body = Buffer.from(JSON.stringify(message), 'utf8');
	return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

/** Incremental parser: push chunks, get complete JSON messages; keeps partial bytes between chunks. */
export function createLspFrameParser(onMessage: (message: LspMessage) => void): { push(chunk: Buffer | string): void; pendingBytes(): number } {
	let buffer = Buffer.alloc(0);
	return {
		push(chunk: Buffer | string): void {
			buffer = Buffer.concat([buffer, typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk]);
			for (;;) {
				const headerEnd = buffer.indexOf('\r\n\r\n');
				if (headerEnd < 0) return;
				const header = buffer.subarray(0, headerEnd).toString('ascii');
				const match = /content-length:\s*(\d+)/i.exec(header);
				if (match === null) { buffer = buffer.subarray(headerEnd + 4); continue; }
				const length = Number(match[1]);
				const start = headerEnd + 4;
				if (buffer.length < start + length) return;
				const body = buffer.subarray(start, start + length).toString('utf8');
				buffer = buffer.subarray(start + length);
				try { onMessage(JSON.parse(body) as LspMessage); } catch { /* skip malformed body */ }
			}
		},
		pendingBytes: () => buffer.length,
	};
}
