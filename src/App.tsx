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

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;

    workerRef.current = new Worker(
      new URL('./workers/csv.worker.ts', import.meta.url),
      { type: 'module' }
    );

    workerRef.current.onmessage = (e: MessageEvent<any>) => {
      const msg = e.data;
      switch (msg.type) {
        case 'PROGRESS':
          dispatch(setPhase(msg.phase));
          dispatch(setProgress(msg.percent));
          break;
        case 'READY':
          // After PARSE_HEADERS: total can be 0, headers populated.
          // After PARSE_AND_VALIDATE: total > 0, headers already known.
          dispatch(setReady({
            total: msg.total,
            headers: msg.headers,
            errorsTotal: msg.errorsTotal,
          }));
          break;
        case 'WINDOW_DATA':
          dispatch(setWindow({
            start: msg.start, end: msg.end, rows: msg.rows, errors: msg.errors
          }));
          dispatch(setWindowErrorCount(msg.windowErrorCount));
          break;
        case 'DONE':
          dispatch(setPhase('done'));
          break;
        case 'ERROR':
          dispatch(setError(msg.error));
          break;
        default:
          break;
      }
    };

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      mountedRef.current = false;
    };
  }, [dispatch]);

  // Ask the worker for whatever slice is visible.
  useEffect(() => {
    workerRef.current?.postMessage({ type: 'GET_WINDOW', ...viewport });
  }, [viewport]);

  // Called when the user picks a file. We only parse headers here.
  const onFileSelected = (file: File) => {
    fileRef.current = file;
    workerRef.current?.postMessage({ type: 'PARSE_HEADERS', file });
  };

  // Called when the user clicks "Start parse & validate" (after mapping chosen).
  const onStart = () => {
    const file = fileRef.current;
    if (!file) return;
    if (!mapping || Object.keys(mapping).length === 0) return;

    // Scroll grid into view when we start parsing.
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    workerRef.current?.postMessage({
      type: 'PARSE_AND_VALIDATE',
      file,
      map: { mapping },
    });
  };

  return (
    <>
      <Controls onFileSelected={onFileSelected} onStart={onStart} />
      {/* Wrap grid in a div with ref so we can scroll to it */}
      <div ref={gridRef}>
        <Grid />
      </div>
    </>
  );
}
