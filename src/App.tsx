// src/App.tsx
import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from './app/store';
import {
  setPhase,
  setProgress,
  setReady,
  setWindow,
  setError,
  setWindowErrorCount,
} from './features/upload/uploadSlice';
import Controls from './features/controls/Controls';
import Grid from './features/grid/Grid';

export default function App() {
  const dispatch = useDispatch();
  const viewport = useSelector((s: RootState) => s.upload.viewport);
  const mapping = useSelector((s: RootState) => s.upload.mapping);

  // Keep the chosen File outside Redux (non-serializable).
  const fileRef = useRef<File | null>(null);

  // One worker instance (guarded against StrictMode dev double-mount).
  const workerRef = useRef<Worker | null>(null);
  const mountedRef = useRef(false);

  // grid container ref for scrolling into view
  const gridRef = useRef<HTMLDivElement | null>(null);
  const hasScrolledRef = useRef(false); // avoid double-scroll in StrictMode dev

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;

    workerRef.current = new Worker(new URL('./workers/csv.worker.ts', import.meta.url), { type: 'module' });

    workerRef.current.onmessage = (e: MessageEvent<any>) => {
      const msg = e.data;
      switch (msg.type) {
        case 'PROGRESS':
          dispatch(setPhase(msg.phase)); dispatch(setProgress(msg.percent));
          break;
        case 'READY':
          dispatch(setReady({ total: msg.total, headers: msg.headers, errorsTotal: msg.errorsTotal }));
          // When we get the first READY that includes actual rows, scroll into view once.
          if (!hasScrolledRef.current && msg.total > 0) {
            hasScrolledRef.current = true;
            requestAnimationFrame(() => {
              gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          }
          break;
        case 'WINDOW_DATA':
          dispatch(setWindow({ start: msg.start, end: msg.end, rows: msg.rows, errors: msg.errors }));
          dispatch(setWindowErrorCount(msg.windowErrorCount));
          break;
        case 'DONE':
          dispatch(setPhase('done')); break;
        case 'ERROR':
          dispatch(setError(msg.error)); break;
      }
    };

    return () => { workerRef.current?.terminate(); workerRef.current = null; mountedRef.current = false; };
  }, [dispatch]);

  useEffect(() => {
    workerRef.current?.postMessage({ type: 'GET_WINDOW', ...viewport });
  }, [viewport]);

  const onFileSelected = (file: File) => {
    fileRef.current = file;
    workerRef.current?.postMessage({ type: 'PARSE_HEADERS', file });
    hasScrolledRef.current = false; // reset between runs
  };

  const onStart = () => {
    const file = fileRef.current;
    if (!file || !mapping || Object.keys(mapping).length === 0) return;

    // Scroll after the next paint so layout (e.g., mapping collapse) is reflected.
    requestAnimationFrame(() => {
      gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    workerRef.current?.postMessage({ type: 'PARSE_AND_VALIDATE', file, map: { mapping } });
  };

  return (
    <>
      <Controls onFileSelected={onFileSelected} onStart={onStart} />
      <Grid ref={gridRef} />
    </>
  );
}