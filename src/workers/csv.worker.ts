/* eslint-disable @typescript-eslint/no-explicit-any */
/// <reference lib="webworker" />
// Web Worker that owns all heavy work: CSV parsing and per-row validation.
// The main thread stays responsive; data moves via postMessage using the browser's structured clone algorithm.
// Messages:
//  - PARSE_HEADERS: parse only headers (to populate mapping UI)
//  - PARSE_AND_VALIDATE: stream-parse all rows, then validate each row, batching progress
//  - GET_WINDOW: return a slice [start, end) of rows + errors for virtualization window
// Outgoing:
//  - PROGRESS: { phase, percent }
//  - READY: sent multiple times: after headers, after parsing, and after validation (with errorsTotal)
//  - WINDOW_DATA: rows + errors for the requested window, plus windowErrorCount
//  - DONE: complete
//  - ERROR: error string

import Papa from 'papaparse';
import { validateRow, type TargetRow } from '../utils/schema';

type MapConfig = { mapping: Record<string, keyof TargetRow> };

type InMsg =
  | { type: 'PARSE_HEADERS'; file: File }
  | { type: 'PARSE_AND_VALIDATE'; file: File; map: MapConfig }
  | { type: 'GET_WINDOW'; start: number; end: number };

type OutMsg =
  | { type: 'PROGRESS'; phase: 'parsing' | 'validating'; percent: number }
  | { type: 'READY'; total: number; headers: string[]; errorsTotal?: number }
  | {
      type: 'WINDOW_DATA';
      start: number;
      end: number;
      rows: TargetRow[];
      errors: Array<Record<string, string>>;
      windowErrorCount: number;
    }
  | { type: 'DONE' }
  | { type: 'ERROR'; error: string };

// These arrays are held in the worker, not in Redux, to avoid bloating app state.
let rawHeaders: string[] = [];
let mapped: TargetRow[] = [];
let errorsAll: Array<Record<string, string>> = [];
let errorsTotal = 0;

// Controls how often we emit progress updates during parse and validation.
const BATCH_SIZE = 1000;

// Convert a raw CSV row (by header keys) into our TargetRow using the user-selected mapping.
// Also coerces the "amount" field to a number for validation.
function toTarget(row: Record<string, any>, map: MapConfig['mapping']): TargetRow {
  const t: any = {};
  for (const [csvCol, targetKey] of Object.entries(map)) t[targetKey] = row[csvCol];
  t.amount = Number(t.amount);
  return t as TargetRow;
}

// Main worker message handler.
self.onmessage = async (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  try {
    if (msg.type === 'PARSE_HEADERS') {
      // Parse only the header row to populate the mapping dropdowns in the UI.
      let headers: string[] = [];
      await new Promise<void>((resolve, reject) => {
        Papa.parse<Record<string, any>>(msg.file, {
          header: true,
          worker: false,   // We are already in a worker context.
          preview: 1,      // Only need one row to inspect headers.
          step: (res, parser) => {
            if (res.meta?.fields?.length) {
              headers = res.meta.fields!;
              parser.abort(); // Stop after we have the fields.
            }
          },
          complete: () => resolve(),
          error: (err) => reject(err),
        });
      });
      rawHeaders = headers;
      (self as any).postMessage({ type: 'READY', total: 0, headers } as OutMsg);
      return;
    }

    if (msg.type === 'PARSE_AND_VALIDATE') {
      // Reset state for a new run.
      mapped = [];
      errorsAll = [];
      errorsTotal = 0;
      rawHeaders = [];

      const { file, map } = msg;

      // 1) Streaming parse of CSV rows inside the worker (keeps UI thread responsive).
      await new Promise<void>((resolve, reject) => {
        let rowCount = 0;
        Papa.parse<Record<string, any>>(file, {
          header: true,
          skipEmptyLines: true,
          worker: false,    // Already in a worker thread; no need to spawn nested workers.
          fastMode: true,   // Favor performance for large files.
          step: (res) => {
            if (!rawHeaders.length && res.meta?.fields) rawHeaders = res.meta.fields!;
            mapped.push(toTarget(res.data, map.mapping));
            rowCount++;

            // Batch progress updates to avoid spamming the main thread.
            if (rowCount % BATCH_SIZE === 0) {
              (self as any).postMessage({
                type: 'PROGRESS',
                phase: 'parsing',
                // Show some movement; exact completion comes from "validating" phase.
                percent: Math.min(99, 10 + ((rowCount % (BATCH_SIZE * 10)) / (BATCH_SIZE * 10)) * 89),
              } as OutMsg);
            }
          },
          complete: () => resolve(),
          error: (err) => reject(err),
        });
      });

      // Notify UI that rows are ready and headers are known (still before validation completes).
      (self as any).postMessage({
        type: 'READY',
        total: mapped.length,
        headers: rawHeaders,
      } as OutMsg);

      // 2) Validate all rows; compute global error count. Batch progress updates.
      const total = mapped.length;
      errorsAll = new Array(total);
      errorsTotal = 0;

      for (let i = 0; i < total; i++) {
        const eobj = validateRow(mapped[i]);
        errorsAll[i] = eobj;
        if (Object.keys(eobj).length) errorsTotal++;

        if (i % BATCH_SIZE === 0 || i === total - 1) {
          (self as any).postMessage({
            type: 'PROGRESS',
            phase: 'validating',
            percent: Math.round(((i + 1) / total) * 100),
          } as OutMsg);
        }
      }

      // Send a final READY including the computed errorsTotal so the UI can update the chip.
      (self as any).postMessage({
        type: 'READY',
        total: mapped.length,
        headers: rawHeaders,
        errorsTotal,
      } as OutMsg);

      // Signal that work has completed.
      (self as any).postMessage({ type: 'DONE' } as OutMsg);
      return;
    }

    if (msg.type === 'GET_WINDOW') {
      // Return a windowed slice [start, end) so Redux only holds the visible rows.
      const { start, end } = msg;
      const rows = mapped.slice(start, end);
      const errs = errorsAll.slice(start, end);

      // Count the number of rows within this window that have at least one error.
      const windowErrorCount = errs.reduce((acc, e) => acc + (e && Object.keys(e).length ? 1 : 0), 0);

      (self as any).postMessage({
        type: 'WINDOW_DATA',
        start,
        end,
        rows,
        errors: errs,
        windowErrorCount,
      } as OutMsg);
      return;
    }
  } catch (err: any) {
    // Any error inside the worker is surfaced to the UI as a message.
    (self as any).postMessage({ type: 'ERROR', error: err?.message || String(err) } as OutMsg);
  }
};
