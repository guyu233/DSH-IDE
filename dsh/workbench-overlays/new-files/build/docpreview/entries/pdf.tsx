/** Lazy PDF preview runtime: mounts a React subtree directly into the editor DOM (no iframe). */
import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { getDocument, PDFWorker, type PDFDocumentProxy } from 'pdfjs-dist';
import type { DocRuntimeHandle, DocRuntimeHost } from './types.ts';

const WORKER_URL = new URL('./pdf.worker.min.mjs', import.meta.url).href;
const BASE = new URL('./pdfjs/', import.meta.url).href;

type LoadState = { kind: 'loaded'; doc: PDFDocumentProxy } | { kind: 'failed'; message: string };

function errorText(error: unknown): string {
  if (error && typeof error === 'object' && 'name' in error) {
    const name = String((error as { name?: unknown }).name);
    if (name === 'PasswordException') return 'This PDF is password protected.';
    if (name === 'InvalidPDFException') return 'This file is not a valid PDF document.';
  }
  return error instanceof Error ? error.message : 'The PDF could not be loaded.';
}

export function PdfView({ data, fileName, signal }: { data: Uint8Array; fileName: string; signal: AbortSignal }): ReactNode {
  const [state, setState] = useState<LoadState | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (signal.aborted) return;
    let disposed = false;
    let loading: { destroy(): Promise<void> } | undefined;
    let worker: Worker | undefined;
    let bridge: PDFWorker | undefined;
    setState(undefined);
    void (async () => {
      try {
        worker = new Worker(WORKER_URL, { type: 'module', name: 'dsh-doc-pdf' });
        bridge = PDFWorker.create({ port: worker as unknown as MessagePort });
        const task = getDocument({ data: data.slice(), worker: bridge, cMapUrl: BASE + 'cmaps/', cMapPacked: true, standardFontDataUrl: BASE + 'standard_fonts/', wasmUrl: BASE + 'wasm/', useWorkerFetch: false, enableXfa: false, stopAtErrors: true });
        loading = task;
        const doc = await task.promise;
        if (disposed || signal.aborted) { void task.destroy(); return; }
        setState({ kind: 'loaded', doc });
        setPageCount(doc.numPages);
      } catch (error) {
        if (!disposed && !signal.aborted) setState({ kind: 'failed', message: errorText(error) });
      }
    })();
    return () => {
      disposed = true;
      void loading?.destroy().catch(() => undefined).finally(() => { try { bridge?.destroy(); worker?.terminate(); } catch { /* released */ } });
    };
  }, [data, signal, attempt]);
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || state?.kind !== 'loaded') return;
    const pages = el.querySelectorAll<HTMLElement>('[data-pdf-page]');
    let current = 1;
    for (const node of pages) { if (node.offsetTop - el.scrollTop <= el.clientHeight / 2) current = Number(node.dataset.pdfPage); }
    setPage(current);
  }, [state]);
  if (state === undefined) return <div className="dsh-doc-status" role="status">Loading PDF…</div>;
  if (state.kind === 'failed') return <div className="dsh-doc-status" role="alert"><span>{state.message}</span><button type="button" onClick={() => setAttempt(n => n + 1)}>Retry</button></div>;
  return <div className="dsh-doc-pdf">
    <div className="dsh-doc-toolbar" role="toolbar" aria-label="PDF controls">
      <button type="button" disabled={page <= 1} onClick={() => { scrollRef.current?.querySelector<HTMLElement>(`[data-pdf-page="${page - 1}"]`)?.scrollIntoView({ block: 'start' }); }} aria-label="Previous page">‹</button>
      <span className="dsh-doc-count">{page} / {pageCount}</span>
      <button type="button" disabled={page >= pageCount} onClick={() => { scrollRef.current?.querySelector<HTMLElement>(`[data-pdf-page="${page + 1}"]`)?.scrollIntoView({ block: 'start' }); }} aria-label="Next page">›</button>
      <span className="dsh-doc-sep" />
      <button type="button" onClick={() => setZoom('fit')} aria-pressed={zoom === 'fit'}>Fit width</button>
      <button type="button" onClick={() => setZoom(z => typeof z === 'number' ? Math.max(0.5, z - 0.25) : 0.75)} aria-label="Zoom out">−</button>
      <span className="dsh-doc-count">{zoom === 'fit' ? 'Fit' : `${Math.round(zoom * 100)}%`}</span>
      <button type="button" onClick={() => setZoom(z => typeof z === 'number' ? Math.min(4, z + 0.25) : 1.25)} aria-label="Zoom in">+</button>
      <span className="dsh-doc-name" title={fileName}>{fileName}</span>
    </div>
    <div className="dsh-doc-scroll" ref={scrollRef} onScroll={onScroll} tabIndex={0}>
      {Array.from({ length: pageCount }, (_, i) => <PdfPage key={i} doc={state.doc} number={i + 1} zoom={zoom} signal={signal} scrollRoot={scrollRef} />)}
    </div>
  </div>;
}

function PdfPage({ doc, number, zoom, signal, scrollRoot }: { doc: PDFDocumentProxy; number: number; zoom: number | 'fit'; signal: AbortSignal; scrollRoot: RefObject<HTMLDivElement | null> }): ReactNode {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(number === 1);
  const [size, setSize] = useState<{ w: number; h: number }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setVisible(true); }, { root: scrollRoot.current, rootMargin: '150% 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [scrollRoot]);
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: { cancel(): void } | undefined;
    void (async () => {
      try {
        const page = await doc.getPage(number);
        if (cancelled || signal.aborted) return;
        const base = page.getViewport({ scale: 96 / 72 });
        const containerWidth = (scrollRoot.current?.clientWidth ?? 800) - 48;
        const scale = zoom === 'fit' ? Math.max(0.25, containerWidth / base.width) : zoom;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(16_777_216 / (viewport.width * viewport.height)));
        canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
        canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const render = page.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
        task = render;
        await render.promise;
        if (!cancelled) setSize({ w: viewport.width, h: viewport.height });
      } catch (err) {
        if (!cancelled && !signal.aborted) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { cancelled = true; try { task?.cancel(); } catch { /* render already settled */ } };
  }, [visible, doc, number, zoom, signal, scrollRoot]);
  return <div className="dsh-doc-page" data-pdf-page={number} ref={hostRef} style={size ? { width: size.w, height: size.h } : undefined}>
    {error !== undefined ? <div className="dsh-doc-status" role="alert">Page {number}: {error}</div> : <canvas ref={canvasRef} aria-label={`Page ${number}`} />}
  </div>;
}

export function mount(host: DocRuntimeHost): DocRuntimeHandle {
  const root = createRoot(host.container);
  root.render(<PdfView data={host.data} fileName={host.fileName} signal={host.signal} />);
  return { dispose() { root.unmount(); } };
}
