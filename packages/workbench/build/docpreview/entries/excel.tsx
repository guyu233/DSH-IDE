/** Lazy spreadsheet preview runtime: parses workbook bytes and mounts a read-only FortuneSheet. */
import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Workbook } from '@fortune-sheet/react';
import fortuneCss from '@fortune-sheet/react/dist/index.css';
import { convertExcel } from '../excel/convert.ts';
import type { ExcelFormat } from '../excel/format.ts';
import type { ExcelLimits, ExcelPreview } from '../excel/model.ts';
import type { DocRuntimeHandle, DocRuntimeHost } from './types.ts';

const LIMITS: ExcelLimits = { maxBytes: 64 * 1024 * 1024, maxCells: 2_000_000, timeoutMs: 30_000 };

function formatOf(fileName: string): ExcelFormat {
  const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv' || ext === 'tsv') return ext;
  throw new Error(`Unsupported spreadsheet extension: ${ext}`);
}

function errorText(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
  if (code === 'tooLarge') return 'This spreadsheet is too large to preview.';
  if (code === 'encoding') return 'This spreadsheet uses an unsupported text encoding.';
  return 'This spreadsheet could not be read.';
}

function ExcelView({ data, fileName }: { data: Uint8Array; fileName: string }): ReactNode {
  const [state, setState] = useState<{ kind: 'ready'; value: ExcelPreview } | { kind: 'failed'; message: string }>();
  const [attempt, setAttempt] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const format = useMemo(() => { try { return formatOf(fileName); } catch { return undefined; } }, [fileName]);
  useEffect(() => {
    if (format === undefined) { setState({ kind: 'failed', message: 'Unsupported spreadsheet extension.' }); return; }
    let cancelled = false;
    setState(undefined);
    const bytes = data.buffer.byteLength === data.byteLength ? data.buffer as ArrayBuffer : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    void convertExcel(new Uint8Array(bytes), format, LIMITS).then(
      value => { if (!cancelled) setState({ kind: 'ready', value }); },
      error => { if (!cancelled) setState({ kind: 'failed', message: errorText(error) }); },
    );
    return () => { cancelled = true; };
  }, [data, format, attempt]);
  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => window.dispatchEvent(new Event('resize')));
    observer.observe(el);
    return () => observer.disconnect();
  }, [state]);
  if (state === undefined) return <div className="dsh-doc-status" role="status">Loading spreadsheet…</div>;
  if (state.kind === 'failed') return <div className="dsh-doc-status" role="alert"><span>{state.message}</span><button type="button" onClick={() => setAttempt(n => n + 1)}>Retry</button></div>;
  return <div className="dsh-doc-excel" data-excel-preview>
    <style>{`@scope (.dsh-doc-excel) { ${fortuneCss} }`}</style>
    <div className="dsh-doc-toolbar"><span className="dsh-doc-name" title={fileName}>{fileName}</span><span className="dsh-doc-count">Read-only · {state.value.sheets.length} sheet(s)</span></div>
    <div className="dsh-doc-excel-body" ref={hostRef}>
      <Workbook key={attempt} data={state.value.sheets} allowEdit={false} showToolbar={false} showFormulaBar showSheetTabs forceCalculation={false} cellContextMenu={['copy']} headerContextMenu={[]} sheetTabContextMenu={[]} filterContextMenu={[]} />
    </div>
  </div>;
}

export function mount(host: DocRuntimeHost): DocRuntimeHandle {
  const root = createRoot(host.container);
  root.render(<ExcelView data={host.data} fileName={host.fileName} />);
  return { dispose() { root.unmount(); } };
}
