// Redux slice that holds only minimal, UI-focused state for performance:
// - Progress/phase and headers
// - User mapping (CSV header -> target field)
// - Current viewport (start/end) requested from the worker
// - A single windowCache of rows + errors for the visible slice
// - Counts: errors in current view and total errors (post-validation)
//
// Full datasets live in the worker, not in Redux, to avoid 50k actions and large serializations.

import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type Phase = 'idle' | 'parsing' | 'validating' | 'done' | 'error';

interface WindowChunk {
  start: number;
  end: number; // exclusive
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rows: any[];
  errors: Array<Record<string, string>>;
}

interface UploadState {
  phase: Phase;
  progress: number;
  totalRows: number;
  headers: string[];
  mapping: Record<string, string>; // CSV header -> target field
  viewport: { start: number; end: number };
  windowCache: WindowChunk | null;
  windowErrorCount: number; // errors in the current window
  errorsTotal: number; // global error count
  error?: string;
}

const initialState: UploadState = {
  phase: 'idle',
  progress: 0,
  totalRows: 0,
  headers: [],
  mapping: {},
  viewport: { start: 0, end: 50 },
  windowCache: null,
  windowErrorCount: 0,
  errorsTotal: 0,
};

const uploadSlice = createSlice({
  name: 'upload',
  initialState,
  reducers: {
    // Set or replace the mapping (CSV header -> target field).
    setMapping(state, action: PayloadAction<Record<string, string>>) {
      state.mapping = action.payload;
    },

    // Update the high-level phase label: 'idle' | 'parsing' | 'validating' | 'done' | 'error'.
    setPhase(state, action: PayloadAction<Phase>) {
      state.phase = action.payload;
    },

    // Update numeric progress (0..100) reported by the worker.
    setProgress(state, action: PayloadAction<number>) {
      state.progress = action.payload;
    },

    // Refresh totals and headers when worker sends READY.
    // The worker may send multiple READY messages; only update errorsTotal when provided.
    setReady(
      state,
      action: PayloadAction<{ total: number; headers: string[]; errorsTotal?: number }>
    ) {
      state.totalRows = action.payload.total;
      state.headers = action.payload.headers;
      if (typeof action.payload.errorsTotal === 'number') {
        state.errorsTotal = action.payload.errorsTotal;
      }
    },

    // Track which slice the UI currently needs; used to request a window from the worker.
    setViewport(state, action: PayloadAction<{ start: number; end: number }>) {
      state.viewport = action.payload;
    },

    // Store the latest visible window (rows + errors) returned by the worker.
    // We keep a single window cache rather than the entire dataset.
    setWindow(
      state,
      action: PayloadAction<WindowChunk & { /* augment with count */ }>
    ) {
      state.windowCache = {
        start: action.payload.start,
        end: action.payload.end,
        rows: action.payload.rows,
        errors: action.payload.errors,
      };
      // windowErrorCount is dispatched separately via setWindowErrorCount.
    },

    // Store the count of invalid rows within the current visible window.
    setWindowErrorCount(state, action: PayloadAction<number>) {
      state.windowErrorCount = action.payload;
    },

    // Surface any error from the worker to the UI and set phase to 'error'.
    setError(state, action: PayloadAction<string>) {
      state.phase = 'error';
      state.error = action.payload;
    },
  },
});

export const {
  setMapping,
  setPhase,
  setProgress,
  setReady,
  setViewport,
  setWindow,
  setWindowErrorCount,
  setError,
} = uploadSlice.actions;

export default uploadSlice.reducer;
