import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  BANK_RECONCILIATION_DIFF,
  OPENING_SITE_BALANCE,
  SEED_MONTHS,
  SEED_UNITS,
  SEED_VERSION,
} from './seedData.ts';

export type UnitStatus = 'debt' | 'zero' | 'credit' | 'exempt';
export type IncomeType = 'aidat' | 'rent' | 'other';

export interface SiteConfig {
  fiscalYear: number;
  januaryDue: number;
  regularMonthDue: number;
  annualDue: number;
  periodNote: string;
}

export interface ComputedUnit {
  id: string;
  block: string;
  residentName: string;
  openingBalance: number;
  annualDue: number;
  basePaid: number;
  manualPaid: number;
  totalPaid: number;
  monthlyPayments: number[];
  debt: number;
  status: UnitStatus;
  isExempt: boolean;
}

export interface ExpenseDetailItem {
  id: number | null;
  title: string;
  amount: number;
  entryDate: string | null;
  note: string | null;
  isBase: boolean;
}

export interface ComputedMonth {
  monthIndex: number;
  monthName: string;
  aidat: number;
  rent: number;
  other: number;
  totalIncome: number;
  totalExpense: number;
  netMovement: number;
  balance: number;
  details: ExpenseDetailItem[];
}

export interface PaymentRecord {
  id: number;
  unitId: string | null;
  residentName: string | null;
  incomeType: IncomeType;
  amount: number;
  monthIndex: number;
  monthName: string;
  entryDate: string;
  method: string;
  note: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: number;
  monthIndex: number;
  monthName: string;
  title: string;
  amount: number;
  entryDate: string;
  note: string;
  createdAt: string;
}

export interface BlockSummary {
  block: string;
  unitCount: number;
  debtorCount: number;
  totalDebt: number;
  totalCredit: number;
  totalPaid: number;
}

export interface ComputedLedger {
  siteConfig: SiteConfig;
  openingBalance: number;
  bankReconciliationDiff: number;
  summary: {
    totalIncome: number;
    totalAidatIncome: number;
    totalRentIncome: number;
    totalOtherIncome: number;
    totalExpense: number;
    bankBalance: number;
    cashLedgerBalance: number;
    totalReceivableDebt: number;
    totalOverpaymentCredit: number;
  };
  units: ComputedUnit[];
  blocks: BlockSummary[];
  months: ComputedMonth[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
}

interface SqliteStatement {
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
  run: (...params: unknown[]) => { changes: number; lastInsertRowid: number | bigint };
}

interface SqliteDatabase {
  pragma: (sql: string) => void;
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  transaction: <T>(fn: () => T) => () => T;
}

interface JsonStoreState {
  nextPaymentId: number;
  nextExpenseId: number;
  payments: Array<{
    id: number;
    unitId: string | null;
    incomeType: IncomeType;
    amount: number;
    monthIndex: number;
    entryDate: string;
    method: string;
    note: string;
    createdAt: string;
  }>;
  expenses: Array<{
    id: number;
    monthIndex: number;
    title: string;
    amount: number;
    entryDate: string;
    note: string;
    createdAt: string;
  }>;
  authSettings: Record<string, string>;
}

const DEFAULT_SITE_CONFIG: SiteConfig = {
  fiscalYear: 2026,
  januaryDue: 300,
  regularMonthDue: 400,
  annualDue: 4700,
  periodNote: '1 Ocak – 16 Aralık 2026 · Aralık aidat yükümlülüğü tam ay olarak hesaplanmıştır.',
};

const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

function resolveStorageDir(): string {
  if (isVercel) {
    return '/tmp/gurses_2026_data';
  }
  return path.resolve(process.cwd(), 'data');
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

let sqliteDb: SqliteDatabase | null = null;
let jsonStorePath: string | null = null;
let memoryFallbackState: JsonStoreState | null = null;
let initialized = false;

function createInitialJsonState(): JsonStoreState {
  return {
    nextPaymentId: 1,
    nextExpenseId: 1,
    payments: [],
    expenses: [],
    authSettings: {
      seed_version: SEED_VERSION,
    },
  };
}

function readJsonStore(): JsonStoreState {
  if (jsonStorePath) {
    try {
      if (fs.existsSync(jsonStorePath)) {
        const raw = fs.readFileSync(jsonStorePath, 'utf8');
        return JSON.parse(raw) as JsonStoreState;
      }
    } catch {
      // fall through
    }
  }
  if (!memoryFallbackState) {
    memoryFallbackState = createInitialJsonState();
  }
  return memoryFallbackState;
}

function writeJsonStore(state: JsonStoreState): void {
  memoryFallbackState = state;
  if (jsonStorePath) {
    try {
      fs.writeFileSync(jsonStorePath, JSON.stringify(state), 'utf8');
    } catch {
      // keep in memory
    }
  }
}

export function isEphemeralRuntime(): boolean {
  return isVercel;
}

export function initDatabase(): void {
  if (initialized) return;

  const storageDir = resolveStorageDir();
  try {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  } catch {
    memoryFallbackState = createInitialJsonState();
    initialized = true;
    return;
  }

  try {
    const require = createRequire(import.meta.url);
    const BetterSqlite3 = require('better-sqlite3') as new (filePath: string) => SqliteDatabase;
    const dbPath = path.join(storageDir, 'gurses_2026.db');
    const db = new BetterSqlite3(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    db.exec(`
      CREATE TABLE IF NOT EXISTS units (
        id TEXT PRIMARY KEY,
        block TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        resident_name TEXT NOT NULL,
        opening_balance REAL NOT NULL,
        annual_due REAL NOT NULL,
        base_paid REAL NOT NULL,
        is_exempt INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS monthly_base (
        month_index INTEGER PRIMARY KEY,
        month_name TEXT NOT NULL,
        base_aidat REAL NOT NULL,
        base_rent REAL NOT NULL,
        base_other REAL NOT NULL,
        details_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
        income_type TEXT NOT NULL CHECK(income_type IN ('aidat', 'rent', 'other')),
        amount REAL NOT NULL CHECK(amount > 0),
        month_index INTEGER NOT NULL CHECK(month_index >= 0 AND month_index <= 11),
        entry_date TEXT NOT NULL,
        method TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month_index INTEGER NOT NULL CHECK(month_index >= 0 AND month_index <= 11),
        title TEXT NOT NULL,
        amount REAL NOT NULL CHECK(amount > 0),
        entry_date TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS auth_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const seedVersionRow = db
      .prepare('SELECT value FROM auth_settings WHERE key = ?')
      .get('seed_version') as { value: string } | undefined;

    if (!seedVersionRow || seedVersionRow.value !== SEED_VERSION) {
      const upsertUnit = db.prepare(`
        INSERT INTO units (id, block, sort_order, resident_name, opening_balance, annual_due, base_paid, is_exempt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          block = excluded.block,
          sort_order = excluded.sort_order,
          resident_name = excluded.resident_name,
          opening_balance = excluded.opening_balance,
          annual_due = excluded.annual_due,
          base_paid = excluded.base_paid,
          is_exempt = excluded.is_exempt
      `);

      const upsertMonth = db.prepare(`
        INSERT INTO monthly_base (month_index, month_name, base_aidat, base_rent, base_other, details_json)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(month_index) DO UPDATE SET
          month_name = excluded.month_name,
          base_aidat = excluded.base_aidat,
          base_rent = excluded.base_rent,
          base_other = excluded.base_other,
          details_json = excluded.details_json
      `);

      const setSeedVer = db.prepare(`
        INSERT INTO auth_settings (key, value, updated_at)
        VALUES ('seed_version', ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `);

      const syncSeedTx = db.transaction(() => {
        SEED_UNITS.forEach((u, index) => {
          upsertUnit.run(
            u.id,
            u.block,
            index + 1,
            u.residentName,
            u.openingBalance,
            u.annualDue,
            u.basePaid,
            u.isExempt ? 1 : 0,
          );
        });
        SEED_MONTHS.forEach((m) => {
          upsertMonth.run(
            m.monthIndex,
            m.monthName,
            m.baseAidat,
            m.baseRent,
            m.baseOther,
            JSON.stringify(m.details),
          );
        });
        setSeedVer.run(SEED_VERSION);
      });
      syncSeedTx();
    }

    sqliteDb = db;
    initialized = true;
    return;
  } catch (err) {
    console.warn('SQLite unavailable, using JSON file storage fallback:', err instanceof Error ? err.message : err);
    jsonStorePath = path.join(storageDir, 'gurses_2026.json');
    if (!fs.existsSync(jsonStorePath)) {
      writeJsonStore(createInitialJsonState());
    }
    initialized = true;
  }
}

export function getAuthSetting(key: string): string | null {
  initDatabase();
  if (sqliteDb) {
    const row = sqliteDb.prepare('SELECT value FROM auth_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row ? row.value : null;
  }
  const state = readJsonStore();
  return state.authSettings[key] ?? null;
}

export function setAuthSetting(key: string, value: string): void {
  initDatabase();
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `INSERT INTO auth_settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      )
      .run(key, value);
    return;
  }
  const state = readJsonStore();
  state.authSettings[key] = value;
  writeJsonStore(state);
}

export function getSiteConfig(): SiteConfig {
  const raw = getAuthSetting('site_config');
  if (!raw) {
    return { ...DEFAULT_SITE_CONFIG };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SiteConfig>;
    const fiscalYear =
      typeof parsed.fiscalYear === 'number' && Number.isInteger(parsed.fiscalYear)
        ? parsed.fiscalYear
        : DEFAULT_SITE_CONFIG.fiscalYear;
    const januaryDue =
      typeof parsed.januaryDue === 'number' && Number.isFinite(parsed.januaryDue) && parsed.januaryDue >= 0
        ? round2(parsed.januaryDue)
        : DEFAULT_SITE_CONFIG.januaryDue;
    const regularMonthDue =
      typeof parsed.regularMonthDue === 'number' &&
      Number.isFinite(parsed.regularMonthDue) &&
      parsed.regularMonthDue >= 0
        ? round2(parsed.regularMonthDue)
        : DEFAULT_SITE_CONFIG.regularMonthDue;
    const annualDue = round2(januaryDue + 11 * regularMonthDue);
    const periodNote =
      typeof parsed.periodNote === 'string' && parsed.periodNote.trim().length > 0
        ? parsed.periodNote.trim()
        : DEFAULT_SITE_CONFIG.periodNote;

    return {
      fiscalYear,
      januaryDue,
      regularMonthDue,
      annualDue,
      periodNote,
    };
  } catch {
    return { ...DEFAULT_SITE_CONFIG };
  }
}

export function updateSiteConfig(input: {
  fiscalYear: number;
  januaryDue: number;
  regularMonthDue: number;
  periodNote: string;
}): SiteConfig {
  const next: SiteConfig = {
    fiscalYear: input.fiscalYear,
    januaryDue: round2(input.januaryDue),
    regularMonthDue: round2(input.regularMonthDue),
    annualDue: round2(input.januaryDue + 11 * input.regularMonthDue),
    periodNote: input.periodNote.trim(),
  };
  setAuthSetting('site_config', JSON.stringify(next));
  return next;
}

export function runAuthSetupTransaction<T>(fn: () => T): T {
  initDatabase();
  if (sqliteDb) {
    const tx = sqliteDb.transaction(fn);
    return tx();
  }
  return fn();
}

export function getUnitById(unitId: string): { id: string; residentName: string } | null {
  initDatabase();
  if (sqliteDb) {
    const row = sqliteDb
      .prepare('SELECT id, resident_name as residentName FROM units WHERE id = ?')
      .get(unitId) as { id: string; residentName: string } | undefined;
    return row ?? null;
  }
  const found = SEED_UNITS.find((u) => u.id === unitId);
  return found ? { id: found.id, residentName: found.residentName } : null;
}

export function insertPayment(input: {
  unitId: string | null;
  incomeType: IncomeType;
  amount: number;
  monthIndex: number;
  entryDate: string;
  method: string;
  note: string;
}): number {
  initDatabase();
  if (sqliteDb) {
    const result = sqliteDb
      .prepare(
        `INSERT INTO payments (unit_id, income_type, amount, month_index, entry_date, method, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.unitId,
        input.incomeType,
        round2(input.amount),
        input.monthIndex,
        input.entryDate,
        input.method,
        input.note,
      );
    return Number(result.lastInsertRowid);
  }

  const state = readJsonStore();
  const id = state.nextPaymentId++;
  state.payments.push({
    id,
    unitId: input.unitId,
    incomeType: input.incomeType,
    amount: round2(input.amount),
    monthIndex: input.monthIndex,
    entryDate: input.entryDate,
    method: input.method,
    note: input.note,
    createdAt: new Date().toISOString(),
  });
  writeJsonStore(state);
  return id;
}

export function deletePaymentById(id: number): boolean {
  initDatabase();
  if (sqliteDb) {
    const result = sqliteDb.prepare('DELETE FROM payments WHERE id = ?').run(id);
    return result.changes > 0;
  }
  const state = readJsonStore();
  const before = state.payments.length;
  state.payments = state.payments.filter((p) => p.id !== id);
  if (state.payments.length === before) return false;
  writeJsonStore(state);
  return true;
}

export function insertExpense(input: {
  monthIndex: number;
  title: string;
  amount: number;
  entryDate: string;
  note: string;
}): number {
  initDatabase();
  if (sqliteDb) {
    const result = sqliteDb
      .prepare(
        `INSERT INTO expenses (month_index, title, amount, entry_date, note)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        input.monthIndex,
        input.title,
        round2(input.amount),
        input.entryDate,
        input.note,
      );
    return Number(result.lastInsertRowid);
  }

  const state = readJsonStore();
  const id = state.nextExpenseId++;
  state.expenses.push({
    id,
    monthIndex: input.monthIndex,
    title: input.title,
    amount: round2(input.amount),
    entryDate: input.entryDate,
    note: input.note,
    createdAt: new Date().toISOString(),
  });
  writeJsonStore(state);
  return id;
}

export function deleteExpenseById(id: number): boolean {
  initDatabase();
  if (sqliteDb) {
    const result = sqliteDb.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    return result.changes > 0;
  }
  const state = readJsonStore();
  const before = state.expenses.length;
  state.expenses = state.expenses.filter((e) => e.id !== id);
  if (state.expenses.length === before) return false;
  writeJsonStore(state);
  return true;
}

export function getComputedLedger(): ComputedLedger {
  initDatabase();
  const siteConfig = getSiteConfig();

  let unitRows: Array<{
    id: string;
    block: string;
    resident_name: string;
    opening_balance: number;
    annual_due: number;
    base_paid: number;
    is_exempt: number;
  }>;
  let monthRows: Array<{
    month_index: number;
    month_name: string;
    base_aidat: number;
    base_rent: number;
    base_other: number;
    details_json: string;
  }>;
  let paymentRows: Array<{
    id: number;
    unit_id: string | null;
    resident_name: string | null;
    income_type: IncomeType;
    amount: number;
    month_index: number;
    entry_date: string;
    method: string;
    note: string;
    created_at: string;
  }>;
  let expenseRows: Array<{
    id: number;
    month_index: number;
    title: string;
    amount: number;
    entry_date: string;
    note: string;
    created_at: string;
  }>;

  if (sqliteDb) {
    unitRows = sqliteDb
      .prepare(
        `SELECT id, block, resident_name, opening_balance, annual_due, base_paid, is_exempt
         FROM units ORDER BY sort_order ASC`,
      )
      .all() as typeof unitRows;

    monthRows = sqliteDb
      .prepare(
        `SELECT month_index, month_name, base_aidat, base_rent, base_other, details_json
         FROM monthly_base ORDER BY month_index ASC`,
      )
      .all() as typeof monthRows;

    paymentRows = sqliteDb
      .prepare(
        `SELECT p.id, p.unit_id, u.resident_name, p.income_type, p.amount, p.month_index, p.entry_date, p.method, p.note, p.created_at
         FROM payments p
         LEFT JOIN units u ON u.id = p.unit_id
         ORDER BY p.entry_date DESC, p.id DESC`,
      )
      .all() as typeof paymentRows;

    expenseRows = sqliteDb
      .prepare(
        `SELECT id, month_index, title, amount, entry_date, note, created_at
         FROM expenses
         ORDER BY entry_date DESC, id DESC`,
      )
      .all() as typeof expenseRows;
  } else {
    const state = readJsonStore();
    const unitMap = new Map(SEED_UNITS.map((u) => [u.id, u.residentName]));
    unitRows = SEED_UNITS.map((u) => ({
      id: u.id,
      block: u.block,
      resident_name: u.residentName,
      opening_balance: u.openingBalance,
      annual_due: u.annualDue,
      base_paid: u.basePaid,
      is_exempt: u.isExempt ? 1 : 0,
    }));
    monthRows = SEED_MONTHS.map((m) => ({
      month_index: m.monthIndex,
      month_name: m.monthName,
      base_aidat: m.baseAidat,
      base_rent: m.baseRent,
      base_other: m.baseOther,
      details_json: JSON.stringify(m.details),
    }));
    paymentRows = [...state.payments]
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id)
      .map((p) => ({
        id: p.id,
        unit_id: p.unitId,
        resident_name: p.unitId ? unitMap.get(p.unitId) ?? null : null,
        income_type: p.incomeType,
        amount: p.amount,
        month_index: p.monthIndex,
        entry_date: p.entryDate,
        method: p.method,
        note: p.note,
        created_at: p.createdAt,
      }));
    expenseRows = [...state.expenses]
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id)
      .map((e) => ({
        id: e.id,
        month_index: e.monthIndex,
        title: e.title,
        amount: e.amount,
        entry_date: e.entryDate,
        note: e.note,
        created_at: e.createdAt,
      }));
  }

  const monthNameMap = new Map<number, string>();
  monthRows.forEach((m) => monthNameMap.set(m.month_index, m.month_name));

  const manualPaidByUnit = new Map<string, number>();
  const monthlyPaymentsByUnit = new Map<string, number[]>();

  for (const p of paymentRows) {
    if (p.income_type === 'aidat' && p.unit_id) {
      manualPaidByUnit.set(p.unit_id, round2((manualPaidByUnit.get(p.unit_id) ?? 0) + p.amount));
      const arr = monthlyPaymentsByUnit.get(p.unit_id) ?? Array.from({ length: 12 }, () => 0);
      if (p.month_index >= 0 && p.month_index < 12) {
        arr[p.month_index] = round2(arr[p.month_index] + p.amount);
      }
      monthlyPaymentsByUnit.set(p.unit_id, arr);
    }
  }

  const units: ComputedUnit[] = unitRows.map((u) => {
    const manualPaid = manualPaidByUnit.get(u.id) ?? 0;
    const totalPaid = round2(u.base_paid + manualPaid);
    const isExempt = u.is_exempt === 1 || u.annual_due === 0;
    const effectiveAnnualDue = isExempt ? 0 : siteConfig.annualDue;
    const debt = round2(effectiveAnnualDue + u.opening_balance - totalPaid);
    const status: UnitStatus = isExempt
      ? 'exempt'
      : debt > 0
        ? 'debt'
        : debt < 0
          ? 'credit'
          : 'zero';

    return {
      id: u.id,
      block: u.block,
      residentName: u.resident_name,
      openingBalance: round2(u.opening_balance),
      annualDue: effectiveAnnualDue,
      basePaid: round2(u.base_paid),
      manualPaid,
      totalPaid,
      monthlyPayments: monthlyPaymentsByUnit.get(u.id) ?? Array.from({ length: 12 }, () => 0),
      debt,
      status,
      isExempt,
    };
  });

  const blockOrder = ['A', 'B', 'C', 'D', 'E'];
  const blocks: BlockSummary[] = blockOrder.map((block) => {
    const blockUnits = units.filter((u) => u.block === block);
    return {
      block,
      unitCount: blockUnits.length,
      debtorCount: blockUnits.filter((u) => u.debt > 0).length,
      totalDebt: round2(blockUnits.reduce((sum, u) => sum + Math.max(0, u.debt), 0)),
      totalCredit: round2(blockUnits.reduce((sum, u) => sum + Math.max(0, -u.debt), 0)),
      totalPaid: round2(blockUnits.reduce((sum, u) => sum + u.totalPaid, 0)),
    };
  });

  let runningBalance = OPENING_SITE_BALANCE;
  const months: ComputedMonth[] = monthRows.map((m) => {
    const monthPayments = paymentRows.filter((p) => p.month_index === m.month_index);
    const addedAidat = monthPayments
      .filter((p) => p.income_type === 'aidat')
      .reduce((sum, p) => sum + p.amount, 0);
    const addedRent = monthPayments
      .filter((p) => p.income_type === 'rent')
      .reduce((sum, p) => sum + p.amount, 0);
    const addedOther = monthPayments
      .filter((p) => p.income_type === 'other')
      .reduce((sum, p) => sum + p.amount, 0);

    const aidat = round2(m.base_aidat + addedAidat);
    const rent = round2(m.base_rent + addedRent);
    const other = round2(m.base_other + addedOther);
    const totalIncome = round2(aidat + rent + other);

    const baseDetailsRaw = JSON.parse(m.details_json) as Array<[string, number]>;
    const baseDetails: ExpenseDetailItem[] = baseDetailsRaw.map(([title, amount]) => ({
      id: null,
      title,
      amount: round2(amount),
      entryDate: null,
      note: null,
      isBase: true,
    }));

    const manualExpenses = expenseRows
      .filter((e) => e.month_index === m.month_index)
      .map((e) => ({
        id: e.id,
        title: e.title,
        amount: round2(e.amount),
        entryDate: e.entry_date,
        note: e.note || null,
        isBase: false,
      }));

    const details = [...baseDetails, ...manualExpenses];
    const totalExpense = round2(details.reduce((sum, item) => sum + item.amount, 0));
    const netMovement = round2(totalIncome - totalExpense);
    runningBalance = round2(runningBalance + netMovement);

    return {
      monthIndex: m.month_index,
      monthName: m.month_name,
      aidat,
      rent,
      other,
      totalIncome,
      totalExpense,
      netMovement,
      balance: runningBalance,
      details,
    };
  });

  const totalAidatIncome = round2(months.reduce((sum, m) => sum + m.aidat, 0));
  const totalRentIncome = round2(months.reduce((sum, m) => sum + m.rent, 0));
  const totalOtherIncome = round2(months.reduce((sum, m) => sum + m.other, 0));
  const totalIncome = round2(totalAidatIncome + totalRentIncome + totalOtherIncome);
  const totalExpense = round2(months.reduce((sum, m) => sum + m.totalExpense, 0));
  const cashLedgerBalance = months.length > 0 ? months[months.length - 1].balance : OPENING_SITE_BALANCE;
  const bankBalance = round2(cashLedgerBalance + BANK_RECONCILIATION_DIFF);
  const totalReceivableDebt = round2(units.reduce((sum, u) => sum + Math.max(0, u.debt), 0));
  const totalOverpaymentCredit = round2(units.reduce((sum, u) => sum + Math.max(0, -u.debt), 0));

  const payments: PaymentRecord[] = paymentRows.map((p) => ({
    id: p.id,
    unitId: p.unit_id,
    residentName: p.resident_name,
    incomeType: p.income_type,
    amount: round2(p.amount),
    monthIndex: p.month_index,
    monthName: monthNameMap.get(p.month_index) ?? '',
    entryDate: p.entry_date,
    method: p.method,
    note: p.note,
    createdAt: p.created_at,
  }));

  const expenses: ExpenseRecord[] = expenseRows.map((e) => ({
    id: e.id,
    monthIndex: e.month_index,
    monthName: monthNameMap.get(e.month_index) ?? '',
    title: e.title,
    amount: round2(e.amount),
    entryDate: e.entry_date,
    note: e.note,
    createdAt: e.created_at,
  }));

  return {
    siteConfig,
    openingBalance: OPENING_SITE_BALANCE,
    bankReconciliationDiff: BANK_RECONCILIATION_DIFF,
    summary: {
      totalIncome,
      totalAidatIncome,
      totalRentIncome,
      totalOtherIncome,
      totalExpense,
      bankBalance,
      cashLedgerBalance,
      totalReceivableDebt,
      totalOverpaymentCredit,
    },
    units,
    blocks,
    months,
    payments,
    expenses,
  };
}
