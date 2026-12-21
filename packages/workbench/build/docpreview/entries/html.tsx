/** Lazy HTML preview runtime: sanitized static document or a sandboxed iframe for scripts. */
import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { packHtml } from '../html/pack.ts';
import { createHtmlDocument } from '../html/bootstrap.ts';
import { createBasicHtmlDocument } from '../html/basic-document.ts';
import type { DocRuntimeHandle, DocRuntimeHost } from './types.ts';

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  if (data.buffer instanceof ArrayBuffer && data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) return data.buffer;
  return data.slice().buffer as ArrayBuffer;
}

function HtmlView({ data, signal, readRelative, interactive }: { data: Uint8Array; signal: AbortSignal; readRelative?: (reference: string, signal: AbortSignal) => Promise<Uint8Array>; interactive: boolean }): ReactNode {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const staticHtml = useMemo(() => {
    if (interactive) return undefined;
    try { return createBasicHtmlDocument(new Uint8Array(toArrayBuffer(data)) as Uint8Array<ArrayBuffer>); } catch { return undefined; }
  }, [data, interactive]);
  useEffect(() => {
    if (!interactive) return;
    let disposed = false;
    let objectUrl: string | undefined;
    const controller = new AbortController();
    setFailed(false);
    void (async () => {
      try {
        const read = async (reference: string, inner: AbortSignal): Promise<{ data: Uint8Array<ArrayBuffer> }> => {
          if (readRelative === undefined) throw new Error('relative reader unavailable');
          const bytes = await readRelative(reference, inner);
          return { data: new Uint8Array(toArrayBuffer(bytes)) as Uint8Array<ArrayBuffer> };
        };
        const bundle = await packHtml(new Uint8Array(toArrayBuffer(data)) as Uint8Array<ArrayBuffer>, read as never, controller.signal);
        if (disposed) return;
        const html = createHtmlDocument(bundle);
        objectUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
        setUrl(objectUrl);
      } catch {
        if (!disposed) setFailed(true);
      }
    })();
    return () => { disposed = true; controller.abort(); if (objectUrl !== undefined) URL.revokeObjectURL(objectUrl); };
  }, [data, readRelative, interactive]);
  if (!interactive) {
    if (staticHtml === undefined) return <div className="dsh-doc-status" role="alert">This HTML document could not be decoded.</div>;
    return <iframe className="dsh-doc-html-frame" srcDoc={staticHtml} sandbox="" title="HTML preview" data-html-preview />;
  }
  if (failed) return <div className="dsh-doc-status" role="alert">This HTML document could not be prepared.</div>;
  if (url === undefined) return <div className="dsh-doc-status" role="status">Loading HTML preview…</div>;
  return <iframe className="dsh-doc-html-frame" key={url} src={url} sandbox="allow-scripts" title="HTML preview" data-html-preview />;
}

export function mount(host: DocRuntimeHost): DocRuntimeHandle {
  const interactive = host.interactive !== false;
  const root = createRoot(host.container);
  root.render(<HtmlView data={host.data} signal={host.signal} readRelative={host.readRelative} interactive={interactive} />);
  return { dispose() { root.unmount(); } };
}
