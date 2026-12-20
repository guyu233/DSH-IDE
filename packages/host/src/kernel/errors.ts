/**
 * H21=A — dsh-ide typed error (code-carrying Error subclass).
 *
 * Every product-source throw/reject uses DshIdeError with a stable `code`;
 * only a local plain-error exception comment may use a bare Error.
 * The code set is internal (not the C2 nine-code bus closed set).
 */
export type DshIdeErrorCode =
	| 'inbox.disposed'
	| 'inbox.invalid-capability'
	| 'inbox.queue-full'
	| 'inbox.timeout'
	| 'inbox.no-taker'
	| 'inbox.cancelled'
	| 'inbox.illegal-transition'
	| 'inbox.remote-error'
	| string

export class DshIdeError extends /* plain-error: typed error base class — it declares the code field itself (H21=A) */ Error {
	readonly code: string

	constructor(code: DshIdeErrorCode, message: string, options?: { cause?: unknown }) {
		super(message, options)
		this.name = 'DshIdeError'
		this.code = code
	}
}

/** True for our typed error (structural check: code string). */
export function isDshIdeError(error: unknown): error is DshIdeError {
	return error instanceof Error && typeof (error as { code?: unknown }).code === 'string'
}
