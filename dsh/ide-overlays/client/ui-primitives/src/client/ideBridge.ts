/**
 * Same-window handoff from DSH client UI to DSH-IDE workbench commands
 * (`window.__DSH_IDE__.request` → `POST /dsh-ide/ide/bus` clientRequestSchema envelope).
 *
 * W3 bridge bus: one request envelope in, one serverResponseSchema envelope out
 * (result = {ok:true,value} | {ok:false,error:{code,message,details}}).
 */
import { getFloatingPortalRoot } from './floatingPortalRoot.ts'

/** One serverResponseSchema result arm as seen by the client. */
interface DshIdeBusResult {
  readonly ok: boolean
  readonly value?: unknown
  readonly error?: {
    readonly code?: string
    readonly message?: string
    readonly details?: Record<string, unknown>
  }
}

/** Shape installed by packages/host catalog on the IDE canvas window. */
interface DshIdeBridge {
  readonly request?: (method: string, payload?: unknown, options?: { readonly timeoutMs?: number }) => Promise<DshIdeBusResult>
}

/** Human-UI: open a file in the IDE editor. */
export const DSH_IDE_OPEN_FILE = 'dsh.ide.openFile'
/** Human-UI: open a diff in the IDE DiffEditor. */
export const DSH_IDE_SHOW_DIFF = 'dsh.ide.showDiff'
/** Human-UI: create a stock Terminal. */
export const DSH_IDE_NEW_TERMINAL = 'dsh.ide.newTerminal'
/** Human-UI: open a URL in the Workbench native browser editor. */
export const DSH_IDE_OPEN_BROWSER = 'dsh.ide.openBrowser'

/** Outcome of one bus command dispatch. */
export interface IdeCommandResult {
  /** True when the IDE registered the command and it ran without throwing. */
  readonly ok: boolean
  /** Failure text when `ok` is false. */
  readonly error?: string
  /** Frozen top-level error code (08 §3.2) when `ok` is false. */
  readonly code?: string
}

function bridge(): DshIdeBridge | undefined {
  return (globalThis as { __DSH_IDE__?: DshIdeBridge }).__DSH_IDE__
}

function unavailable(): IdeCommandResult {
  return { ok: false, error: 'IDE bridge is not available', code: 'surface-unavailable' }
}

async function dispatch(id: string, args: unknown[], timeoutMs?: number): Promise<IdeCommandResult> {
  // IDE-DEF-33: the bridge object itself is the capability. `isDshIdeShell()`
  // reads the theme bridge, which can land a beat after `__DSH_IDE__`; gating
  // on it turned working commands into silent no-ops.
  const api = bridge()
  if (typeof api?.request !== 'function') return unavailable()
  try {
    const result = await api.request(id, { args }, timeoutMs === undefined ? undefined : { timeoutMs })
    if (result !== null && typeof result === 'object' && result.ok === true) return { ok: true }
    const error = result?.error
    return {
      ok: false,
      error: typeof error?.message === 'string' ? error.message : 'command failed',
      ...(typeof error?.code === 'string' ? { code: error.code } : {}),
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      code: 'surface-unavailable',
    }
  }
}

/**
 * IDE-DEF-33: a human click that fails must say why. Renders one transient
 * banner inside the themed floating root (never `document.body`, which has no
 * tokens under DSH-IDE). No new channel: this is local DOM only.
 */
function showCommandFailure(result: IdeCommandResult): void {
  if (typeof document === 'undefined') return
  const root = getFloatingPortalRoot()
  let node = root.querySelector<HTMLElement>('[data-dsh-ide-command-failure]')
  if (node === null) {
    node = document.createElement('div')
    node.setAttribute('data-dsh-ide-command-failure', '')
    node.setAttribute('role', 'alert')
    node.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:100000;max-width:min(560px,90vw);padding:10px 14px;border-radius:8px;background:var(--dsw-alias-surface-l2,#2b2b2b);color:var(--dsw-alias-text-l1,#fff);box-shadow:0 4px 16px rgba(0,0,0,.35);font-size:13px;'
    root.appendChild(node)
  }
  const detail = result.error !== undefined && result.error.length > 0 ? result.error : (result.code ?? 'command failed')
  node.textContent = `DSH-IDE: ${detail}`
  const holder = node as HTMLElement & { __dshTimer?: ReturnType<typeof setTimeout> }
  if (holder.__dshTimer !== undefined) clearTimeout(holder.__dshTimer)
  holder.__dshTimer = setTimeout(() => { node?.remove() }, 5000)
}

function reportFailures(promise: Promise<IdeCommandResult>): Promise<IdeCommandResult> {
  return promise.then(result => {
    if (!result.ok) showCommandFailure(result)
    return result
  })
}

/**
 * Dispatch a workbench command over the bridge bus.
 * Resolves with the real outcome: `{ok:true}` means the command ran;
 * a failure carries the server's code/message (never a fake success).
 */
export function runIdeCommand(id: string, ...args: unknown[]): Promise<IdeCommandResult> {
  return dispatch(id, args)
}

/**
 * Back-compat alias for the old IDE-DEF-33 receipt API: the bus response is
 * the receipt now (the ack event is gone). `timeoutMs` is the local budget.
 */
export function runIdeCommandAwaitAck(id: string, timeoutMs = 5000, ...args: unknown[]): Promise<IdeCommandResult> {
  return dispatch(id, args, timeoutMs)
}

/**
 * Open a workspace path in the IDE editor (with optional line / end line).
 */
export function openIdeFile(path: string, options?: {
  line?: number
  endLine?: number
  column?: number
}): Promise<IdeCommandResult> {
  const detail: { path: string; line?: number; endLine?: number; column?: number } = { path }
  if (options?.line !== undefined) detail.line = options.line
  if (options?.endLine !== undefined) detail.endLine = options.endLine
  if (options?.column !== undefined) detail.column = options.column
  return reportFailures(runIdeCommand(DSH_IDE_OPEN_FILE, detail))
}

/**
 * Open a text diff in the IDE DiffEditor.
 */
export function showIdeDiff(args: {
  path: string
  modified: string
  original?: string
  title?: string
}): Promise<IdeCommandResult> {
  return reportFailures(runIdeCommand(DSH_IDE_SHOW_DIFF, args))
}

/**
 * Create a new IDE terminal, optionally with cwd.
 */
export function openIdeTerminal(cwd?: string): Promise<IdeCommandResult> {
  return reportFailures(cwd !== undefined && cwd.length > 0
    ? runIdeCommand(DSH_IDE_NEW_TERMINAL, { cwd })
    : runIdeCommand(DSH_IDE_NEW_TERMINAL))
}

/** Open a URL in the Workbench browser editor; no URL activates the latest tab. */
export function openIdeBrowser(url?: string): Promise<IdeCommandResult> {
  return reportFailures(runIdeCommand(DSH_IDE_OPEN_BROWSER, ...(url === undefined ? [] : [{ url }])))
}
