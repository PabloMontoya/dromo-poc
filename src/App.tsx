// Top-level application component that wires the UI (Controls + Grid) to a single Web Worker.
// Keeps large data and non-serializable values (like File) out of Redux to preserve performance and DevTools usability.
// Coordinates: starting parse/validate, handling worker messages, requesting visible windows, and smooth-scrolling to the grid.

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

  // Current viewport window (start/end indices) requested by the virtualized list.
  const viewport = useSelector((s: RootState) => s.upload.viewport);

  // Column mapping chosen by the user; required before starting parse/validate.
  const mapping = useSelector((s: RootState) => s.upload.mapping);

  // Hold the File locally rather than in Redux (File is non-serializable and large).
  const fileRef = useRef<File | null>(null);

  // Single worker instance for the session; protected against StrictMode double-mount.
  const workerRef = useRef<Worker | null>(null);
  const mountedRef = useRef(false);

  // Grid element ref to enable scrollIntoView when parsing begins and when rows become available.
  const gridRef = useRef<HTMLDivElement | null>(null);

  // Guard to avoid double-scrolling in dev StrictMode (effects may run twice).
  const hasScrolledRef = useRef(false);

  // Create and wire the worker once; teardown on unmount.
  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;

    workerRef.current = new Worker(new URL('./workers/csv.worker.ts', import.meta.url), { type: 'module' });

    // Handle messages from the worker. All heavy work happens off the main thread.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    workerRef.current.onmessage = (e: MessageEvent<any>) => {
      const msg = e.data;
      switch (msg.type) {
        case 'PROGRESS':
          // Update the phase label and the numeric progress bar (0..100).
          dispatch(setPhase(msg.phase));
          dispatch(setProgress(msg.percent));
          break;
        case 'READY':
          // READY is sent multiple times:
          // 1) After parsing headers (total may be 0, headers populated)
          // 2) After parsing rows (total > 0, still before validation)
          // 3) After validation (includes errorsTotal)
          dispatch(setReady({ total: msg.total, headers: msg.headers, errorsTotal: msg.errorsTotal }));

          // On the first READY that includes actual rows, smoothly scroll the grid into view.
          if (!hasScrolledRef.current && msg.total > 0) {
            hasScrolledRef.current = true;
            // Use requestAnimationFrame to ensure layout is up to date before scrolling.
            requestAnimationFrame(() => {
              gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
          }
          break;
        case 'WINDOW_DATA':
          // Receive the current visible slice (rows + errors) from the worker in one batched payload.
          dispatch(setWindow({ start: msg.start, end: msg.end, rows: msg.rows, errors: msg.errors }));
          // Also update the errors-in-view count for the status chip.
          dispatch(setWindowErrorCount(msg.windowErrorCount));
          break;
        case 'DONE':
          // Parsing + validation finished.
          dispatch(setPhase('done'));
          break;
        case 'ERROR':
          // Surface worker-side errors to the UI.
          dispatch(setError(msg.error));
          break;
      }
    };

    return () => {
      // Cleanly terminate the worker and reset guards on unmount.
      workerRef.current?.terminate();
      workerRef.current = null;
      mountedRef.current = false;
    };
  }, [dispatch]);

  // Whenever the viewport changes (user scrolls), request that slice from the worker.
  useEffect(() => {
    workerRef.current?.postMessage({ type: 'GET_WINDOW', ...viewport });
  }, [viewport]);

  // Called when a user selects a CSV file. We only parse headers at this point to populate mapping choices.
  const onFileSelected = (file: File) => {
    fileRef.current = file;
    workerRef.current?.postMessage({ type: 'PARSE_HEADERS', file });
    // Reset scroll guard so a new run can scroll to the grid again.
    hasScrolledRef.current = false;
  };

  // Called when the user clicks "Start parse & validate" after finishing the column mapping.
  const onStart = () => {
    const file = fileRef.current;
    if (!file || !mapping || Object.keys(mapping).length === 0) return;

    // Scroll after the next paint to respect any layout changes (e.g., collapsing mapping panel).
    requestAnimationFrame(() => {
      gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Kick off streaming parse + validation in the worker, sending the mapping.
    workerRef.current?.postMessage({ type: 'PARSE_AND_VALIDATE', file, map: { mapping } });
  };

  return (
    <>
      {/* Control bar with file input, progress, status chips, and optional mapping panel. */}
      <Controls onFileSelected={onFileSelected} onStart={onStart} />
      {/* Virtualized grid with sticky header, sized by AutoSizer; ref used for scrollIntoView. */}
      <Grid ref={gridRef} />
    </>
  );
}
