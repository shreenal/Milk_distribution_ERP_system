import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ZERO_FAMILY,
  ZERO_FAMILY_EVIDENCE,
  ZERO_FAMILY_RULE,
} from './zero-family.js';

const SERVER = resolve(import.meta.dirname, '../../..');
const SRC = join(SERVER, 'src');

function treeText(dir: string, match: (name: string) => boolean): string {
  let out = '';
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out += treeText(p, match);
    else if (match(name)) out += readFileSync(p, 'utf8');
  }
  return out;
}

function specText(dir: string): string {
  return treeText(dir, (name) => name.endsWith('.spec.ts'));
}

describe('Zero semantics per save (each family points to its rule and behavior test)', () => {
  const text = specText(SRC);
  const rules =
    readFileSync(resolve(SERVER, '../AGENTS.md'), 'utf8') +
    treeText(join(SRC, 'modules'), (name) => name.endsWith('_RULES.md'));

  it('OD-5.1 / OD-6.10 Orders night takes explicit 0 as cancellation (stored values); no-line 0 creates nothing (S-44)', () => {
    expect(ZERO_FAMILY.ORDERS_NIGHT_SAVE).toBe('STORED_VALUE');
  });

  it('OD-5.1 Orders morning stores explicit 0; 0 with no line is a no-op (S-86)', () => {
    expect(ZERO_FAMILY.ORDERS_MORNING_SAVE).toBe('STORED_VALUE');
  });

  it('OD-11.3 Orders add/remove product is derived; removing zeroed lines deletes them (S-105)', () => {
    expect(ZERO_FAMILY.ORDERS_ADD_REMOVE_PRODUCT).toBe('DERIVED');
  });

  it('OD-17.1 Orders reprice is derived; lines delivered 0 are not checked or changed', () => {
    expect(ZERO_FAMILY.ORDERS_REPRICE).toBe('DERIVED');
  });

  it('CD-2.1 Collections stores blank/null as 0 and keeps an all-zero row (S-69)', () => {
    expect(ZERO_FAMILY.COLLECTIONS_SAVE).toBe('STORED_VALUE');
  });

  it('CT-4.6 Client Trays store an entered 0 as 0 (T-36)', () => {
    expect(ZERO_FAMILY.CLIENT_TRAYS_SAVE).toBe('STORED_VALUE');
  });

  it('DT-4.6 Dairy Trays store a return set to 0 as 0, never null (DY-47)', () => {
    expect(ZERO_FAMILY.DAIRY_TRAYS_SAVE).toBe('STORED_VALUE');
  });

  it('CS-7.2 / CS-7.3 Cash Settlement stores zero counts in a kept record (S-75)', () => {
    expect(ZERO_FAMILY.CASH_SETTLEMENT_SAVE).toBe('STORED_VALUE');
  });

  it('VA-5.1 / VA-5.6 Vehicle Allocation save never stores zero rows; zero deletes the row (V-74)', () => {
    expect(ZERO_FAMILY.VEHICLE_ALLOCATION_SAVE).toBe('DELETES_ROW');
    expect(ZERO_FAMILY.VEHICLE_ALLOCATION_RECONCILE).toBe('DELETES_ROW');
  });

  it('PD-39 / PD-38 Purchase saves a confirmed zero, and zero-allocation sign-off stores the zero state (PU-83, PU-130)', () => {
    expect(ZERO_FAMILY.PURCHASE_SAVE).toBe('STORED_VALUE');
    expect(ZERO_FAMILY.PURCHASE_SIGN_OFF_ZERO_ALLOCATION).toBe('STORED_VALUE');
  });

  it('DTF-1 Distributor Transfer output is derived from source items (DTF-1)', () => {
    expect(ZERO_FAMILY.DISTRIBUTOR_TRANSFER_GENERATE).toBe('DERIVED');
  });

  it('A5 every save family cites an existing rule ID and an existing behavior test title', () => {
    for (const key of Object.keys(
      ZERO_FAMILY,
    ) as (keyof typeof ZERO_FAMILY)[]) {
      // Rule IDs are real rule lines in the module rules files.
      const firstRule = ZERO_FAMILY_RULE[key].split(' / ')[0];
      expect(rules, `${key} rule ${firstRule}`).toContain(firstRule);
      expect(ZERO_FAMILY_EVIDENCE[key].length).toBeGreaterThan(2);
      expect(text, `${key} evidence "${ZERO_FAMILY_EVIDENCE[key]}"`).toContain(
        `it('${ZERO_FAMILY_EVIDENCE[key]}`,
      );
    }
  });
});
