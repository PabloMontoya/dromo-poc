// src/utils/schema.ts
import { isValid, parseISO } from 'date-fns';
import { validate as uuidValidate } from 'uuid';

export type TargetRow = {
  transaction_id: string;        // UUID
  amount: number;                // > 0
  status: 'pending'|'completed'|'failed';
  transaction_date: string;      // ISO 8601
};

export const STATUSES = new Set(['pending','completed','failed']);

export function validateRow(r: TargetRow) {
  const errors: Partial<Record<keyof TargetRow, string>> = {};
  if (!uuidValidate(r.transaction_id)) errors.transaction_id = 'Invalid UUID';
  if (!(typeof r.amount === 'number' && isFinite(r.amount) && r.amount > 0)) errors.amount = 'Must be positive number';
  if (!STATUSES.has(r.status)) errors.status = 'Must be pending|completed|failed';
  const d = parseISO(r.transaction_date);
  if (!isValid(d)) errors.transaction_date = 'Invalid ISO 8601 date';
  return errors; // {} means valid
}
