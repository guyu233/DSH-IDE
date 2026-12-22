/** Lazy Office preview runtime: converts through DSH Host officeKit and renders the returned PDF. */
import { createRoot } from 'react-dom/client';
import { useEffect, useState, type ReactNode } from 'react';
import { PdfView } from './pdf.tsx';
import type { DocRuntimeHandle, DocRuntimeHost } from './types.ts';

function OfficeView({ fileName, signal, convertOffice }: { fileName: string; signal: AbortSignal; convertOffice: (signal: AbortSignal) => Promise<Uint8Array> }): ReactNode {
  const [state, setState] = useState<{ kind: 'ready'; pdf: Uint8Array } | { kind: 'failed'; message: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState(undefined);
    const controller = new AbortController();
    const combined = AbortSignal.any([signal, controller.signal]);
    void convertOffice(combined).then(
      pdf => { if (!cancelled) setState({ kind: 'ready', pdf }); },
      error => { if (!cancelled) setState({ kind: 'failed', message: error instanceof Error ? error.message : String(error) }); },
    );
    return () => { cancelled = true; controller.abort(); };
  }, [convertOffice, signal, attempt]);
  if (state === undefined) return <div className="dsh-doc-status" role="status">Converting {fileName}…</div>;
  if (state.kind === 'failed') return <div className="dsh-doc-status" role="alert"><span>{state.message}</span><button type="button" onClick={() => setAttempt(n => n + 1)}>Retry</button></div>;
  return <PdfView data={state.pdf} fileName={fileName + '.pdf'} signal={signal} />;
}

export function mount(host: DocRuntimeHost): DocRuntimeHandle {
  if (host.convertOffice === undefined) throw new Error('Office conversion bridge is unavailable.');
  const convertOffice = host.convertOffice;
  const root = createRoot(host.container);
  root.render(<OfficeView fileName={host.fileName} signal={host.signal} convertOffice={convertOffice} />);
  return { dispose() { root.unmount(); } };
}
