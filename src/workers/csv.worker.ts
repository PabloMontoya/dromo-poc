// src/workers/csv.worker.ts
/// <reference lib="webworker" />
import Papa from 'papaparse';
import { validateRow, type TargetRow } from '../utils/schema';

type MapConfig = {
  // mapping of CSV headers -> target keys, e.g.
  // { "txn_id": "transaction_id", "amt": "amount", ... }
  mapping: Record<string, keyof TargetRow>;
};

type InMsg =
  | { type: 'PARSE_HEADERS'; file: File }
  | { type: 'PARSE_AND_VALIDATE'; file: File; map: MapConfig }
  | { type: 'GET_WINDOW'; start: number; end: number }; // inclusive-exclusive

type OutMsg =
  | { type: 'PROGRESS'; phase: 'parsing' | 'validating'; percent: number }
  | { type: 'READY'; total: number; headers: string[] }
  | {
      type: 'WINDOW_DATA';
      start: number;
      end: number;
      rows: TargetRow[];
      errors: Array<Record<string, string>>;
    }
  | { type: 'DONE' }
  | { type: 'ERROR'; error: string };

let rawHeaders: string[] = [];
let mapped: TargetRow[] = [];
let errorsAll: Array<Record<string, string>> = [];

const BATCH_SIZE = 1000; // batch validates & progress

function toTarget(
  row: Record<string, any>,
  map: MapConfig['mapping']
): TargetRow {
  const t: any = {};
  for (const [csvCol, targetKey] of Object.entries(map)) {
    t[targetKey] = row[csvCol];
  }
  // coerce types
  t.amount = Number(t.amount);
  return t as TargetRow;
}

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  try {
    if (msg.type === 'PARSE_HEADERS') {
      let headers: string[] = [];
      await new Promise<void>((resolve, reject) => {
        Papa.parse<Record<string, any>>(msg.file, {
          header: true,
          // we are already inside a dedicated worker
          worker: false,
          // Try to read just enough to get fields; if not, step+abort below handles it.
          preview: 1,
          step: (res, parser) => {
            if (res.meta?.fields?.length) {
              headers = res.meta.fields!;
              parser.abort(); // stop early once we have headers
            }
          },
          complete: () => resolve(),
          error: (err) => reject(err),
        });
      });
      rawHeaders = headers;
      (self as any).postMessage({
        type: 'READY',
        total: 0,
        headers,
      } as OutMsg);
      return;
    }

    if (msg.type === 'PARSE_AND_VALIDATE') {
      mapped = [];
      errorsAll = [];
      // rawHeaders stays from PARSE_HEADERS (but we’ll set it again in case)
      rawHeaders = [];

      const { file, map } = msg;

      // 1) PARSE (in worker) with Papa; stream rows via step.
      await new Promise<void>((resolve, reject) => {
        let rowCount = 0;
        Papa.parse<Record<string, any>>(file, {
          header: true,
          skipEmptyLines: true,
          worker: false, // already inside a real worker
          fastMode: true,
          step: (res, parser) => {
            if (!rawHeaders.length && res.meta?.fields) rawHeaders = res.meta.fields!;
            const trow = toTarget(res.data, map.mapping);
            mapped.push(trow);

            rowCount++;
            if (rowCount % BATCH_SIZE === 0) {
              // Best-effort parse progress (no exact total here until complete)
              (self as any).postMessage({
                type: 'PROGRESS',
                phase: 'parsing',
                percent: Math.min(99, Math.floor((rowCount % (BATCH_SIZE * 10)) / (BATCH_SIZE * 10) * 100)),
              } as OutMsg);
            }
          },
          complete: () => resolve(),
          error: (err) => reject(err),
        });
      });

      // Inform UI that dataset is ready (with total rows + headers)
      (self as any).postMessage({
        type: 'READY',
        total: mapped.length,
        headers: rawHeaders,
      } as OutMsg);

      // 2) VALIDATE in batches
      const total = mapped.length;
      errorsAll = new Array(total);
      for (let i = 0; i < total; i += 1) {
        errorsAll[i] = validateRow(mapped[i]);
        if (i % BATCH_SIZE === 0 || i === total - 1) {
          (self as any).postMessage({
            type: 'PROGRESS',
            phase: 'validating',
            percent: Math.round(((i + 1) / total) * 100),
          } as OutMsg);
        }
      }

      (self as any).postMessage({ type: 'DONE' } as OutMsg);
      return;
    }

    if (msg.type === 'GET_WINDOW') {
      const { start, end } = msg;
      const rows = mapped.slice(start, end);
      const errs = errorsAll.slice(start, end);
      (self as any).postMessage({
        type: 'WINDOW_DATA',
        start,
        end,
        rows,
        errors: errs,
      } as OutMsg);
      return;
    }
  } catch (err: any) {
    (self as any).postMessage({
      type: 'ERROR',
      error: err?.message || String(err),
    } as OutMsg);
  }
};
