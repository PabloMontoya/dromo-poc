import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type Phase = 'idle' | 'parsing' | 'validating' | 'done' | 'error';

interface WindowChunk {
  start: number;
  end: number; // exclusive
  rows: any[];
  errors: Array<Record<string, string>>;
}

interface UploadState {
  phase: Phase;
  progress: number;             // 0..100
  totalRows: number;
  headers: string[];
  mapping: Record<string, string>;  // CSV header -> target field
  viewport: { start: number; end: number };
  windowCache: WindowChunk | null;
  windowErrorCount: number;     // errors in the current window
  errorsTotal: number;          // global error count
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
    setMapping(state, action: PayloadAction<Record<string, string>>) {
      state.mapping = action.payload;
    },
    setPhase(state, action: PayloadAction<Phase>) {
      state.phase = action.payload;
    },
    setProgress(state, action: PayloadAction<number>) {
      state.progress = action.payload;
    },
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
    setViewport(state, action: PayloadAction<{ start: number; end: number }>) {
      state.viewport = action.payload;
    },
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
      // windowErrorCount will be dispatched separately (see App onmessage handler)
    },
    setWindowErrorCount(state, action: PayloadAction<number>) {
      state.windowErrorCount = action.payload;
    },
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
