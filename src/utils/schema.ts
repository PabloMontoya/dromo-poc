// Target schema and validation helpers used by the worker.
// Validates four fields per row with human-readable error messages that the UI renders under each cell.

import { isValid, parseISO } from 'date-fns';
import { validate as uuidValidate } from 'uuid';

// Column-level types for our normalized row shape.
export type TargetRow = {
  transaction_id: string; // UUID
  amount: number; // > 0
  status: 'pending'|'completed'|'failed';
  transaction_date: string; // ISO 8601
};

// Valid statuses are fixed; used by validateRow for membership checking.
export const STATUSES = new Set(['pending','completed','failed']);

// Validate a single TargetRow. Returns a partial map of field -> error message.
// An empty object means the row is valid.
export function validateRow(r: TargetRow) {
  const errors: Partial<Record<keyof TargetRow, string>> = {};

  if (!uuidValidate(r.transaction_id)) {
    errors.transaction_id = 'Invalid UUID';
  }

  if (!(typeof r.amount === 'number' && isFinite(r.amount) && r.amount > 0)) {
    errors.amount = 'Must be positive number';
  }

  if (!STATUSES.has(r.status)) {
    errors.status = 'Must be pending|completed|failed';
  }

  const d = parseISO(r.transaction_date);
  if (!isValid(d)) {
    errors.transaction_date = 'Invalid ISO 8601 date';
  }

  return errors; // {} means valid
}
