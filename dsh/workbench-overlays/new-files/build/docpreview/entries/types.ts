/** Host-side props passed by the Workbench document preview editor to a lazy runtime. */
export interface DocRuntimeHost {
  readonly container: HTMLElement;
  readonly data: Uint8Array;
  readonly fileName: string;
  readonly signal: AbortSignal;
  /** Reads one HTML-relative dependency (already decoded path). */
  readonly readRelative?: (reference: string, signal: AbortSignal) => Promise<Uint8Array>;
  /** Office preview only: convert the source document to PDF through the DSH Host officeKit. */
  readonly convertOffice?: (signal: AbortSignal) => Promise<Uint8Array>;
  /** HTML preview mode: false renders a script-free sanitized static document. */
  readonly interactive?: boolean;
}
export interface DocRuntimeHandle { dispose(): void }
export type DocRuntimeMount = (host: DocRuntimeHost) => DocRuntimeHandle
