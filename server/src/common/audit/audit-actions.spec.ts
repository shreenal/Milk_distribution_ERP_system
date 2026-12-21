import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUDIT_ACTIONS } from './audit-actions.constants.js';

/**
 * F4.6: every string in AUDIT_ACTIONS equals the string BASE wrote for that
 * action (git show 4e73824). The three new actions come from approved rules:
 * PD-86 (PURCHASE_SAVED, PURCHASE_ZERO_ALLOCATION_SIGNED_OFF) and DTF-4
 * (DISTRIBUTOR_TRANSFER_GENERATED).
 */
const BASE_ACTIONS: Record<string, string> = {
  ORDERS_NIGHT_SAVED: 'ORDERS_NIGHT_SAVED',
  ORDERS_MORNING_SAVED: 'ORDERS_MORNING_SAVED',
  ORDER_PRODUCT_ADDED: 'ORDER_PRODUCT_ADDED',
  ORDER_PRODUCT_REMOVED: 'ORDER_PRODUCT_REMOVED',
  COLLECTIONS_SAVED: 'COLLECTIONS_SAVED',
  CLIENT_TRAYS_SAVED: 'CLIENT_TRAYS_SAVED',
  CLIENT_TRAYS_FINALIZED_LEDGER_CHANGED:
    'CLIENT_TRAYS_FINALIZED_LEDGER_CHANGED',
  DAIRY_TRAYS_SAVED: 'DAIRY_TRAYS_SAVED',
  PURCHASE_DELETE_ENTRIES: 'PURCHASE_DELETE_ENTRIES',
  PURCHASE_PURGE_ALL: 'PURCHASE_PURGE_ALL',
  VEHICLE_ALLOCATION_SAVED: 'VEHICLE_ALLOCATION_SAVED',
  VEHICLE_ALLOCATION_RECONCILED: 'VEHICLE_ALLOCATION_RECONCILED',
  SAVE_ROUTE_EXPENSES: 'SAVE_ROUTE_EXPENSES',
  SAVE_ROUTE_DENOMINATIONS: 'SAVE_ROUTE_DENOMINATIONS',
  SAVE_DIRECT_COLLECTIONS: 'SAVE_DIRECT_COLLECTIONS',
  SAVE_BANK_DEPOSITS: 'SAVE_BANK_DEPOSITS',
};

const NEW_ACTIONS: Record<string, string> = {
  PURCHASE_SAVED: 'PD-86',
  PURCHASE_ZERO_ALLOCATION_SIGNED_OFF: 'PD-86',
  DISTRIBUTOR_TRANSFER_GENERATED: 'DTF-4',
};

const SRC = resolve(import.meta.dirname, '../..');

function usageText(dir: string): string {
  let out = '';
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out += usageText(p);
    else if (name.endsWith('.ts') && !name.endsWith('.spec.ts'))
      out += readFileSync(p, 'utf8');
  }
  return out;
}

describe('G-7 / 3f AUDIT_ACTIONS registry', () => {
  it('3f every action string equals the key and the BASE string (or a new approved rule)', () => {
    for (const [key, value] of Object.entries(AUDIT_ACTIONS)) {
      expect(value, key).toBe(key);
      if (key in NEW_ACTIONS) {
        expect(NEW_ACTIONS[key], `${key} rule`).toMatch(/^(PD-86|DTF-4)$/);
      } else {
        expect(value, `${key} BASE string`).toBe(BASE_ACTIONS[key]);
      }
    }
    for (const key of Object.keys(BASE_ACTIONS)) {
      expect(AUDIT_ACTIONS, key).toHaveProperty(key);
    }
  });

  it('3f paper-only actions stay out of the change_audit_log registry', () => {
    for (const key of [
      'ORDER_REPRICED',
      'PURCHASE_RATES_RECALCULATED',
      'PURCHASE_TRAYS_REEVALUATED',
    ]) {
      expect(AUDIT_ACTIONS, key).not.toHaveProperty(key);
    }
  });

  it('3f every registry entry is referenced by production code', () => {
    const text = usageText(SRC);
    for (const key of Object.keys(AUDIT_ACTIONS)) {
      expect(text, `AUDIT_ACTIONS.${key}`).toContain(`AUDIT_ACTIONS.${key}`);
    }
  });
});
