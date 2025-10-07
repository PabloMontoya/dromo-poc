// src/features/upload/uploadSlice.ts
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type Phase = 'idle'|'parsing'|'validating'|'done'|'error';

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
  mapping: Record<string, string>; // user-picked mapping CSV->target
  viewport: { start: number; end: number }; // rows currently visible
  windowCache: WindowChunk | null;          // latest window from worker
  error?: string;
}

const initialState: UploadState = {
  phase: 'idle',
  progress: 0,
  totalRows: 0,
  headers: [],
  mapping: {},
  viewport: { start: 0, end: 50 },
  windowCache: null
};

const uploadSlice = createSlice({
  name: 'upload',
  initialState,
  reducers: {
    setMapping(state, action: PayloadAction<Record<string,string>>) {
      state.mapping = action.payload;
    },
    setPhase(state, action: PayloadAction<Phase>) {
      state.phase = action.payload;
    },
    setProgress(state, action: PayloadAction<number>) {
      state.progress = action.payload;
    },
    setReady(state, action: PayloadAction<{ total: number; headers: string[] }>) {
      state.totalRows = action.payload.total;
      state.headers = action.payload.headers;
    },
    setViewport(state, action: PayloadAction<{start:number; end:number}>) {
      state.viewport = action.payload;
    },
    setWindow(state, action: PayloadAction<WindowChunk>) {
      state.windowCache = action.payload;
    },
    setError(state, action: PayloadAction<string>) {
      state.phase = 'error';
      state.error = action.payload;
    }
  }
});

export const {
  setMapping, setPhase, setProgress, setReady, setViewport, setWindow, setError
} = uploadSlice.actions;
export default uploadSlice.reducer;
