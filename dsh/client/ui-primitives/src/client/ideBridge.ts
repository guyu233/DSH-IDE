/**
 * Same-window handoff from DSH client UI to DSH-IDE workbench commands
 * (`window.__DSH_IDE__.runCommand` → `dsh-ide:command`).
 */
import { isDshIdeShell } from './floatingPortalRoot.ts'

/** Shape installed by packages/host catalog on the IDE canvas window. */
interface DshIdeBridge {
  readonly runCommand?: (id: string, ...args: unknown[]) => boolean
}

/** Human-UI: open a file in the IDE editor. */
export const DSH_IDE_OPEN_FILE = 'dsh.ide.openFile'
/** Human-UI: open a diff in the IDE DiffEditor. */
export const DSH_IDE_SHOW_DIFF = 'dsh.ide.showDiff'
/** Human-UI: create a stock Terminal. */
export const DSH_IDE_NEW_TERMINAL = 'dsh.ide.newTerminal'

/** Receipt event the IDE workbench echoes back per request (IDE-DEF-33). */
const DSH_IDE_COMMAND_ACK_EVENT = 'dsh-ide:command-ack'

/** Outcome of one awaited command dispatch. */
export interface IdeCommandResult {
  /** True when the IDE registered the command and it ran without throwing. */
  readonly ok: boolean
  /** Failure text when `ok` is false. */
  readonly error?: string
}

function bridge(): DshIdeBridge | undefined {
  return (globalThis as { __DSH_IDE__?: DshIdeBridge }).__DSH_IDE__
}

/**
 * Dispatch a workbench command into the IDE shell.
 * @returns whether the bridge accepted the call (IDE present).
 */
export function runIdeCommand(id: string, ...args: unknown[]): boolean {
  if (!isDshIdeShell()) return false
  const api = bridge()
  if (typeof api?.runCommand !== 'function') return false
  return api.runCommand(id, ...args) === true
}

/**
 * Dispatch a workbench command and wait for the IDE's receipt.
 *
 * {@link runIdeCommand} reports only that the bridge accepted the call, so a
 * missing or throwing workbench command looked identical to a success. This
 * variant resolves with the real outcome (IDE-DEF-33). It resolves `{ ok: false }`
 * on timeout or when no IDE bridge is present, so callers can always surface a
 * failure instead of silently doing nothing.
 *
 * @param id - workbench command id.
 * @param timeoutMs - receipt budget; the IDE answers after the command settles.
 * @param args - command arguments.
 * @returns the command outcome.
 */
export function runIdeCommandAwaitAck(id: string, timeoutMs = 5000, ...args: unknown[]): Promise<IdeCommandResult> {
  const api = bridge()
  if (!isDshIdeShell() || typeof api?.runCommand !== 'function') {
    return Promise.resolve({ ok: false, error: 'IDE bridge is not available' })
  }
  const requestId = `ide-cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  return new Promise<IdeCommandResult>((resolve) => {
    let settled = false
    const finish = (result: IdeCommandResult): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      globalThis.removeEventListener(DSH_IDE_COMMAND_ACK_EVENT, onAck as EventListener)
      resolve(result)
    }
    const onAck = (event: Event): void => {
      const detail = (event as CustomEvent<{ requestId?: string; ok?: boolean; error?: string }>).detail
      if (detail?.requestId !== requestId) return
      finish(detail.ok === true ? { ok: true } : { ok: false, error: detail.error ?? 'command failed' })
    }
    const timer = setTimeout(() => finish({ ok: false, error: `command did not answer within ${timeoutMs}ms` }), timeoutMs)
    globalThis.addEventListener(DSH_IDE_COMMAND_ACK_EVENT, onAck as EventListener)
    // The catalog bridge strips this marker off the tail and stamps `requestId`
    // onto the DOM event, so the workbench sees the caller's args unchanged.
    const accepted = (api.runCommand as (id: string, ...args: unknown[]) => boolean)(id, ...args, { runCommandRequestId: requestId })
    if (accepted !== true) finish({ ok: false, error: 'IDE bridge rejected the dispatch' })
  })
}

/**
 * Open a workspace path in the IDE editor (with optional line / end line).
 * @returns whether the IDE bridge handled the open.
 */
export function openIdeFile(path: string, options?: {
  line?: number
  endLine?: number
  column?: number
}): boolean {
  const detail: { path: string; line?: number; endLine?: number; column?: number } = { path }
  if (options?.line !== undefined) detail.line = options.line
  if (options?.endLine !== undefined) detail.endLine = options.endLine
  if (options?.column !== undefined) detail.column = options.column
  return runIdeCommand(DSH_IDE_OPEN_FILE, detail)
}

/**
 * Open a text diff in the IDE DiffEditor.
 * @returns whether the IDE bridge handled the open.
 */
export function showIdeDiff(args: {
  path: string
  modified: string
  original?: string
  title?: string
}): boolean {
  return runIdeCommand(DSH_IDE_SHOW_DIFF, args)
}

/**
 * Create a new IDE terminal, optionally with cwd.
 * @returns whether the IDE bridge handled the open.
 */
export function openIdeTerminal(cwd?: string): boolean {
  return cwd !== undefined && cwd.length > 0
    ? runIdeCommand(DSH_IDE_NEW_TERMINAL, { cwd })
    : runIdeCommand(DSH_IDE_NEW_TERMINAL)
}
