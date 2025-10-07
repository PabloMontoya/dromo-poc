/// <reference lib="webworker" />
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

let rawHeaders: string[] = [];
let mapped: TargetRow[] = [];
let errorsAll: Array<Record<string, string>> = [];
let errorsTotal = 0;

const BATCH_SIZE = 1000;

function toTarget(row: Record<string, any>, map: MapConfig['mapping']): TargetRow {
  const t: any = {};
  for (const [csvCol, targetKey] of Object.entries(map)) t[targetKey] = row[csvCol];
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
          worker: false,
          preview: 1,
          step: (res, parser) => {
            if (res.meta?.fields?.length) {
              headers = res.meta.fields!;
              parser.abort();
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
      mapped = [];
      errorsAll = [];
      errorsTotal = 0;
      rawHeaders = [];

      const { file, map } = msg;

      // Parse streamingly in the worker (keeps UI thread free). :contentReference[oaicite:2]{index=2}
      await new Promise<void>((resolve, reject) => {
        let rowCount = 0;
        Papa.parse<Record<string, any>>(file, {
          header: true,
          skipEmptyLines: true,
          worker: false,
          fastMode: true,
          step: (res) => {
            if (!rawHeaders.length && res.meta?.fields) rawHeaders = res.meta.fields!;
            mapped.push(toTarget(res.data, map.mapping));
            rowCount++;
            if (rowCount % BATCH_SIZE === 0) {
              (self as any).postMessage({
                type: 'PROGRESS',
                phase: 'parsing',
                percent: Math.min(99, 10 + ((rowCount % (BATCH_SIZE * 10)) / (BATCH_SIZE * 10)) * 89),
              } as OutMsg);
            }
          },
          complete: () => resolve(),
          error: (err) => reject(err),
        });
      });

      (self as any).postMessage({
        type: 'READY',
        total: mapped.length,
        headers: rawHeaders,
      } as OutMsg);

      // Validate in batches; compute global errorsTotal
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

      // Let UI know totals are ready (include errorsTotal now)
      (self as any).postMessage({
        type: 'READY',
        total: mapped.length,
        headers: rawHeaders,
        errorsTotal,
      } as OutMsg);

      (self as any).postMessage({ type: 'DONE' } as OutMsg);
      return;
    }

    if (msg.type === 'GET_WINDOW') {
      const { start, end } = msg;
      const rows = mapped.slice(start, end);
      const errs = errorsAll.slice(start, end);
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
    (self as any).postMessage({ type: 'ERROR', error: err?.message || String(err) } as OutMsg);
  }
};
