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

export interface ArchiveMeta {
  fiscalYear: number;
  archivedAt: string;
  siteConfig: SiteConfig;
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
  archives: ArchiveMeta[];
}

export interface ArchivedFiscalYear {
  fiscalYear: number;
  archivedAt: string;
  ledger: ComputedLedger;
}

interface StoredUnitRow {
  id: string;
  block: string;
  sortOrder: number;
  residentName: string;
  openingBalance: number;
  annualDue: number;
  basePaid: number;
  isExempt: boolean;
}

interface StoredMonthRow {
  monthIndex: number;
  monthName: string;
  baseAidat: number;
  baseRent: number;
  baseOther: number;
  details: Array<[string, number]>;
}

interface StoredPaymentRow {
  id: number;
  unitId: string | null;
  incomeType: IncomeType;
  amount: number;
  monthIndex: number;
  entryDate: string;
  method: string;
  note: string;
  createdAt: string;
}

interface StoredExpenseRow {
  id: number;
  monthIndex: number;
  title: string;
  amount: number;
  entryDate: string;
  note: string;
  createdAt: string;
}

export interface PortableBackupPayload {
  version: number;
  exportedAt: string;
  siteConfig: SiteConfig;
  openingSiteBalance: number;
  bankReconciliationDiff: number;
  units: StoredUnitRow[];
  monthlyBase: StoredMonthRow[];
  payments: StoredPaymentRow[];
  expenses: StoredExpenseRow[];
  archives: ArchivedFiscalYear[];
}

interface JsonStoreState {
  nextPaymentId: number;
  nextExpenseId: number;
  openingSiteBalance: number;
  bankReconciliationDiff: number;
  units: StoredUnitRow[];
  monthlyBase: StoredMonthRow[];
  payments: StoredPaymentRow[];
  expenses: StoredExpenseRow[];
  archives: ArchivedFiscalYear[];
  authSettings: Record<string, string>;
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

const DEFAULT_SITE_CONFIG: SiteConfig = {
  fiscalYear: 2026,
  januaryDue: 300,
  regularMonthDue: 400,
  annualDue: 4700,
  periodNote: '1 Ocak – 16 Aralık 2026 · Aralık aidat yükümlülüğü tam ay olarak hesaplanmıştır.',
};

const REDIS_STATE_KEY = 'gurses_portal_state_v2';
const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

function getRemoteKvConfig(): { url: string; token: string } | null {
  let rawUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  let rawToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

  if (!rawUrl || !rawToken) {
    for (const [key, val] of Object.entries(process.env)) {
      if (!val) continue;
      if (key.endsWith('_KV_REST_API_URL')) {
        const prefix = key.slice(0, -'_KV_REST_API_URL'.length);
        const matchingToken = process.env[`${prefix}_KV_REST_API_TOKEN`];
        if (matchingToken) {
          rawUrl = val;
          rawToken = matchingToken;
          break;
        }
      }
      if (key.endsWith('_UPSTASH_REDIS_REST_URL')) {
        const prefix = key.slice(0, -'_UPSTASH_REDIS_REST_URL'.length);
        const matchingToken = process.env[`${prefix}_UPSTASH_REDIS_REST_TOKEN`];
        if (matchingToken) {
          rawUrl = val;
          rawToken = matchingToken;
          break;
        }
      }
    }
  }

  const url = rawUrl.trim().replace(/\/+$/, '');
  const token = rawToken.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function hasPersistentCloudStore(): boolean {
  return getRemoteKvConfig() !== null;
}

export function isEphemeralRuntime(): boolean {
  return isVercel && !hasPersistentCloudStore();
}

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
let localInitialized = false;

function buildSeedUnits(): StoredUnitRow[] {
  return SEED_UNITS.map((u, idx) => ({
    id: u.id,
    block: u.block,
    sortOrder: idx + 1,
    residentName: u.residentName,
    openingBalance: u.openingBalance,
    annualDue: u.annualDue,
    basePaid: u.basePaid,
    isExempt: Boolean(u.isExempt),
  }));
}

function buildSeedMonths(): StoredMonthRow[] {
  return SEED_MONTHS.map((m) => ({
    monthIndex: m.monthIndex,
    monthName: m.monthName,
    baseAidat: m.baseAidat,
    baseRent: m.baseRent,
    baseOther: m.baseOther,
    details: m.details.map(([t, a]) => [t, a]),
  }));
}

function createInitialJsonState(): JsonStoreState {
  return {
    nextPaymentId: 1,
    nextExpenseId: 1,
    openingSiteBalance: OPENING_SITE_BALANCE,
    bankReconciliationDiff: BANK_RECONCILIATION_DIFF,
    units: buildSeedUnits(),
    monthlyBase: buildSeedMonths(),
    payments: [],
    expenses: [],
    archives: [],
    authSettings: {
      seed_version: SEED_VERSION,
      site_config: JSON.stringify(DEFAULT_SITE_CONFIG),
    },
  };
}

function normalizeJsonState(raw: Partial<JsonStoreState> | null | undefined): JsonStoreState {
  const base = createInitialJsonState();
  if (!raw || typeof raw !== 'object') return base;

  const authSettings =
    raw.authSettings && typeof raw.authSettings === 'object' ? { ...raw.authSettings } : {};
  const existingArchives = Array.isArray(raw.archives) ? raw.archives : [];
  const hasRolledOver = existingArchives.length > 0;

  let units = Array.isArray(raw.units) && raw.units.length > 0 ? raw.units : base.units;
  let monthlyBase =
    Array.isArray(raw.monthlyBase) && raw.monthlyBase.length === 12
      ? raw.monthlyBase
      : base.monthlyBase;
  let openingSiteBalance =
    typeof raw.openingSiteBalance === 'number' && Number.isFinite(raw.openingSiteBalance)
      ? raw.openingSiteBalance
      : OPENING_SITE_BALANCE;
  let bankReconciliationDiff =
    typeof raw.bankReconciliationDiff === 'number' && Number.isFinite(raw.bankReconciliationDiff)
      ? raw.bankReconciliationDiff
      : BANK_RECONCILIATION_DIFF;

  // Upgrade older pre-16-Dec JSON states cleanly only if not yet rolled over
  if (!hasRolledOver && authSettings.seed_version !== SEED_VERSION) {
    units = buildSeedUnits();
    monthlyBase = buildSeedMonths();
    openingSiteBalance = OPENING_SITE_BALANCE;
    bankReconciliationDiff = BANK_RECONCILIATION_DIFF;
    authSettings.seed_version = SEED_VERSION;
  }

  return {
    nextPaymentId: typeof raw.nextPaymentId === 'number' ? raw.nextPaymentId : 1,
    nextExpenseId: typeof raw.nextExpenseId === 'number' ? raw.nextExpenseId : 1,
    openingSiteBalance,
    bankReconciliationDiff,
    units,
    monthlyBase,
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    expenses: Array.isArray(raw.expenses) ? raw.expenses : [],
    archives: existingArchives,
    authSettings,
  };
}

async function readRemoteKvState(kv: { url: string; token: string }): Promise<JsonStoreState> {
  const res = await fetch(kv.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kv.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['GET', REDIS_STATE_KEY]),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Bulut veritabanı okuma hatası (HTTP ${res.status})`);
  }
  const payload = (await res.json()) as { result?: string | null; error?: string };
  if (payload.error) {
    throw new Error(`Bulut veritabanı hatası: ${payload.error}`);
  }
  if (!payload.result) {
    const initial = createInitialJsonState();
    await writeRemoteKvState(kv, initial);
    return initial;
  }
  const parsed = JSON.parse(payload.result) as Partial<JsonStoreState>;
  const normalized = normalizeJsonState(parsed);
  if (parsed.authSettings?.seed_version !== normalized.authSettings.seed_version) {
    await writeRemoteKvState(kv, normalized);
  }
  return normalized;
}

async function writeRemoteKvState(
  kv: { url: string; token: string },
  state: JsonStoreState,
): Promise<void> {
  const res = await fetch(kv.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kv.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', REDIS_STATE_KEY, JSON.stringify(state)]),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Bulut veritabanı yazma hatası (HTTP ${res.status})`);
  }
  const payload = (await res.json()) as { error?: string };
  if (payload.error) {
    throw new Error(`Bulut veritabanı yazma hatası: ${payload.error}`);
  }
}

export function initDatabase(): void {
  if (hasPersistentCloudStore()) {
    localInitialized = true;
    return;
  }
  if (localInitialized) return;

  const storageDir = resolveStorageDir();
  try {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }
  } catch {
    memoryFallbackState = createInitialJsonState();
    localInitialized = true;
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

      CREATE TABLE IF NOT EXISTS archives (
        fiscal_year INTEGER PRIMARY KEY,
        archived_at TEXT NOT NULL,
        ledger_json TEXT NOT NULL
      );
    `);

    const seedVersionRow = db
      .prepare('SELECT value FROM auth_settings WHERE key = ?')
      .get('seed_version') as { value: string } | undefined;

    const archiveCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM archives')
      .get() as { cnt: number };

    if ((!seedVersionRow || seedVersionRow.value !== SEED_VERSION) && archiveCountRow.cnt === 0) {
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
    localInitialized = true;
    return;
  } catch (err) {
    console.warn(
      'SQLite unavailable, using JSON file storage fallback:',
      err instanceof Error ? err.message : err,
    );
    jsonStorePath = path.join(storageDir, 'gurses_2026.json');
    if (!fs.existsSync(jsonStorePath)) {
      writeLocalJsonStore(createInitialJsonState());
    }
    localInitialized = true;
  }
}

function readLocalJsonStore(): JsonStoreState {
  if (jsonStorePath) {
    try {
      if (fs.existsSync(jsonStorePath)) {
        const raw = fs.readFileSync(jsonStorePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<JsonStoreState>;
        const normalized = normalizeJsonState(parsed);
        memoryFallbackState = normalized;
        return normalized;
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

function writeLocalJsonStore(state: JsonStoreState): void {
  memoryFallbackState = state;
  if (jsonStorePath) {
    try {
      fs.writeFileSync(jsonStorePath, JSON.stringify(state), 'utf8');
    } catch {
      // keep in memory
    }
  }
}

async function readStoreState(): Promise<JsonStoreState> {
  const kv = getRemoteKvConfig();
  if (kv) {
    return readRemoteKvState(kv);
  }
  initDatabase();
  if (sqliteDb) {
    return readSqliteAsJsonState(sqliteDb);
  }
  return readLocalJsonStore();
}

async function writeStoreState(state: JsonStoreState): Promise<void> {
  const kv = getRemoteKvConfig();
  if (kv) {
    await writeRemoteKvState(kv, state);
    return;
  }
  initDatabase();
  if (sqliteDb) {
    writeJsonStateToSqlite(sqliteDb, state);
    return;
  }
  writeLocalJsonStore(state);
}

function getSqliteSetting(db: SqliteDatabase, key: string): string | null {
  const row = db.prepare('SELECT value FROM auth_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

function setSqliteSetting(db: SqliteDatabase, key: string, value: string): void {
  db.prepare(
    `INSERT INTO auth_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  ).run(key, value);
}

function readSqliteAsJsonState(db: SqliteDatabase): JsonStoreState {
  const unitRows = db
    .prepare(
      `SELECT id, block, sort_order, resident_name, opening_balance, annual_due, base_paid, is_exempt
       FROM units ORDER BY sort_order ASC`,
    )
    .all() as Array<{
    id: string;
    block: string;
    sort_order: number;
    resident_name: string;
    opening_balance: number;
    annual_due: number;
    base_paid: number;
    is_exempt: number;
  }>;

  const monthRows = db
    .prepare(
      `SELECT month_index, month_name, base_aidat, base_rent, base_other, details_json
       FROM monthly_base ORDER BY month_index ASC`,
    )
    .all() as Array<{
    month_index: number;
    month_name: string;
    base_aidat: number;
    base_rent: number;
    base_other: number;
    details_json: string;
  }>;

  const paymentRows = db
    .prepare(
      `SELECT id, unit_id, income_type, amount, month_index, entry_date, method, note, created_at
       FROM payments ORDER BY entry_date DESC, id DESC`,
    )
    .all() as Array<{
    id: number;
    unit_id: string | null;
    income_type: IncomeType;
    amount: number;
    month_index: number;
    entry_date: string;
    method: string;
    note: string;
    created_at: string;
  }>;

  const expenseRows = db
    .prepare(
      `SELECT id, month_index, title, amount, entry_date, note, created_at
       FROM expenses ORDER BY entry_date DESC, id DESC`,
    )
    .all() as Array<{
    id: number;
    month_index: number;
    title: string;
    amount: number;
    entry_date: string;
    note: string;
    created_at: string;
  }>;

  const archiveRows = db
    .prepare(
      `SELECT fiscal_year, archived_at, ledger_json
       FROM archives ORDER BY fiscal_year DESC`,
    )
    .all() as Array<{
    fiscal_year: number;
    archived_at: string;
    ledger_json: string;
  }>;

  const settingRows = db
    .prepare(`SELECT key, value FROM auth_settings`)
    .all() as Array<{ key: string; value: string }>;

  const authSettings: Record<string, string> = {};
  for (const r of settingRows) {
    authSettings[r.key] = r.value;
  }

  const openingStr = authSettings.opening_site_balance;
  const diffStr = authSettings.bank_reconciliation_diff;
  const openingSiteBalance =
    openingStr !== undefined && Number.isFinite(Number(openingStr))
      ? Number(openingStr)
      : OPENING_SITE_BALANCE;
  const bankReconciliationDiff =
    diffStr !== undefined && Number.isFinite(Number(diffStr))
      ? Number(diffStr)
      : BANK_RECONCILIATION_DIFF;

  const maxPayId = paymentRows.reduce((m, r) => Math.max(m, r.id), 0);
  const maxExpId = expenseRows.reduce((m, r) => Math.max(m, r.id), 0);

  return {
    nextPaymentId: maxPayId + 1,
    nextExpenseId: maxExpId + 1,
    openingSiteBalance,
    bankReconciliationDiff,
    units: unitRows.map((u) => ({
      id: u.id,
      block: u.block,
      sortOrder: u.sort_order,
      residentName: u.resident_name,
      openingBalance: u.opening_balance,
      annualDue: u.annual_due,
      basePaid: u.base_paid,
      isExempt: u.is_exempt === 1,
    })),
    monthlyBase: monthRows.map((m) => ({
      monthIndex: m.month_index,
      monthName: m.month_name,
      baseAidat: m.base_aidat,
      baseRent: m.base_rent,
      baseOther: m.base_other,
      details: JSON.parse(m.details_json) as Array<[string, number]>,
    })),
    payments: paymentRows.map((p) => ({
      id: p.id,
      unitId: p.unit_id,
      incomeType: p.income_type,
      amount: p.amount,
      monthIndex: p.month_index,
      entryDate: p.entry_date,
      method: p.method,
      note: p.note,
      createdAt: p.created_at,
    })),
    expenses: expenseRows.map((e) => ({
      id: e.id,
      monthIndex: e.month_index,
      title: e.title,
      amount: e.amount,
      entryDate: e.entry_date,
      note: e.note,
      createdAt: e.created_at,
    })),
    archives: archiveRows.map((a) => ({
      fiscalYear: a.fiscal_year,
      archivedAt: a.archived_at,
      ledger: JSON.parse(a.ledger_json) as ComputedLedger,
    })),
    authSettings,
  };
}

function writeJsonStateToSqlite(db: SqliteDatabase, state: JsonStoreState): void {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM payments').run();
    db.prepare('DELETE FROM expenses').run();
    db.prepare('DELETE FROM units').run();
    db.prepare('DELETE FROM monthly_base').run();
    db.prepare('DELETE FROM archives').run();

    const insUnit = db.prepare(
      `INSERT INTO units (id, block, sort_order, resident_name, opening_balance, annual_due, base_paid, is_exempt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    state.units.forEach((u, idx) => {
      insUnit.run(
        u.id,
        u.block,
        u.sortOrder || idx + 1,
        u.residentName,
        round2(u.openingBalance),
        round2(u.annualDue),
        round2(u.basePaid),
        u.isExempt ? 1 : 0,
      );
    });

    const insMonth = db.prepare(
      `INSERT INTO monthly_base (month_index, month_name, base_aidat, base_rent, base_other, details_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    state.monthlyBase.forEach((m) => {
      insMonth.run(
        m.monthIndex,
        m.monthName,
        round2(m.baseAidat),
        round2(m.baseRent),
        round2(m.baseOther),
        JSON.stringify(m.details),
      );
    });

    const insPay = db.prepare(
      `INSERT INTO payments (id, unit_id, income_type, amount, month_index, entry_date, method, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    state.payments.forEach((p) => {
      insPay.run(
        p.id,
        p.unitId,
        p.incomeType,
        round2(p.amount),
        p.monthIndex,
        p.entryDate,
        p.method,
        p.note,
        p.createdAt,
      );
    });

    const insExp = db.prepare(
      `INSERT INTO expenses (id, month_index, title, amount, entry_date, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    state.expenses.forEach((e) => {
      insExp.run(
        e.id,
        e.monthIndex,
        e.title,
        round2(e.amount),
        e.entryDate,
        e.note,
        e.createdAt,
      );
    });

    const insArc = db.prepare(
      `INSERT INTO archives (fiscal_year, archived_at, ledger_json)
       VALUES (?, ?, ?)`,
    );
    state.archives.forEach((a) => {
      insArc.run(a.fiscalYear, a.archivedAt, JSON.stringify(a.ledger));
    });

    for (const [k, v] of Object.entries(state.authSettings)) {
      setSqliteSetting(db, k, v);
    }
    setSqliteSetting(db, 'opening_site_balance', String(round2(state.openingSiteBalance)));
    setSqliteSetting(
      db,
      'bank_reconciliation_diff',
      String(round2(state.bankReconciliationDiff)),
    );
  });
  tx();
}

function parseSiteConfigFromRaw(raw: string | null | undefined): SiteConfig {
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
      typeof parsed.januaryDue === 'number' &&
      Number.isFinite(parsed.januaryDue) &&
      parsed.januaryDue >= 0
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

export async function getAuthSetting(key: string): Promise<string | null> {
  if (!hasPersistentCloudStore()) {
    initDatabase();
    if (sqliteDb) {
      return getSqliteSetting(sqliteDb, key);
    }
    return readLocalJsonStore().authSettings[key] ?? null;
  }
  const state = await readStoreState();
  return state.authSettings[key] ?? null;
}

export async function getAuthSettingsBatch(): Promise<Record<string, string>> {
  const state = await readStoreState();
  return { ...state.authSettings };
}

export async function setAuthSettingsBatch(entries: Record<string, string>): Promise<void> {
  if (!hasPersistentCloudStore()) {
    initDatabase();
    if (sqliteDb) {
      const tx = sqliteDb.transaction(() => {
        for (const [k, v] of Object.entries(entries)) {
          setSqliteSetting(sqliteDb!, k, v);
        }
      });
      tx();
      return;
    }
    const state = readLocalJsonStore();
    Object.assign(state.authSettings, entries);
    writeLocalJsonStore(state);
    return;
  }

  const state = await readStoreState();
  Object.assign(state.authSettings, entries);
  await writeStoreState(state);
}

export async function getSiteConfig(): Promise<SiteConfig> {
  const raw = await getAuthSetting('site_config');
  return parseSiteConfigFromRaw(raw);
}

export async function getUnitById(
  unitId: string,
): Promise<{ id: string; residentName: string } | null> {
  if (!hasPersistentCloudStore()) {
    initDatabase();
    if (sqliteDb) {
      const row = sqliteDb
        .prepare('SELECT id, resident_name as residentName FROM units WHERE id = ?')
        .get(unitId) as { id: string; residentName: string } | undefined;
      return row ?? null;
    }
    const localState = readLocalJsonStore();
    const found = localState.units.find((u) => u.id === unitId);
    return found ? { id: found.id, residentName: found.residentName } : null;
  }

  const state = await readStoreState();
  const found = state.units.find((u) => u.id === unitId);
  return found ? { id: found.id, residentName: found.residentName } : null;
}

export async function insertPayment(input: {
  unitId: string | null;
  incomeType: IncomeType;
  amount: number;
  monthIndex: number;
  entryDate: string;
  method: string;
  note: string;
}): Promise<number> {
  if (!hasPersistentCloudStore()) {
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

    const state = readLocalJsonStore();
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
    writeLocalJsonStore(state);
    return id;
  }

  const state = await readStoreState();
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
  await writeStoreState(state);
  return id;
}

export async function deletePaymentById(id: number): Promise<boolean> {
  if (!hasPersistentCloudStore()) {
    initDatabase();
    if (sqliteDb) {
      const result = sqliteDb.prepare('DELETE FROM payments WHERE id = ?').run(id);
      return result.changes > 0;
    }
    const state = readLocalJsonStore();
    const before = state.payments.length;
    state.payments = state.payments.filter((p) => p.id !== id);
    if (state.payments.length === before) return false;
    writeLocalJsonStore(state);
    return true;
  }

  const state = await readStoreState();
  const before = state.payments.length;
  state.payments = state.payments.filter((p) => p.id !== id);
  if (state.payments.length === before) return false;
  await writeStoreState(state);
  return true;
}

export async function insertExpense(input: {
  monthIndex: number;
  title: string;
  amount: number;
  entryDate: string;
  note: string;
}): Promise<number> {
  if (!hasPersistentCloudStore()) {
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

    const state = readLocalJsonStore();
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
    writeLocalJsonStore(state);
    return id;
  }

  const state = await readStoreState();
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
  await writeStoreState(state);
  return id;
}

export async function deleteExpenseById(id: number): Promise<boolean> {
  if (!hasPersistentCloudStore()) {
    initDatabase();
    if (sqliteDb) {
      const result = sqliteDb.prepare('DELETE FROM expenses WHERE id = ?').run(id);
      return result.changes > 0;
    }
    const state = readLocalJsonStore();
    const before = state.expenses.length;
    state.expenses = state.expenses.filter((e) => e.id !== id);
    if (state.expenses.length === before) return false;
    writeLocalJsonStore(state);
    return true;
  }

  const state = await readStoreState();
  const before = state.expenses.length;
  state.expenses = state.expenses.filter((e) => e.id !== id);
  if (state.expenses.length === before) return false;
  await writeStoreState(state);
  return true;
}

function computeLedgerFromState(state: JsonStoreState, includeArchivesMeta = true): ComputedLedger {
  const siteConfig = parseSiteConfigFromRaw(state.authSettings.site_config);
  const unitMap = new Map(state.units.map((u) => [u.id, u.residentName]));
  const monthNameMap = new Map(state.monthlyBase.map((m) => [m.monthIndex, m.monthName]));

  const sortedPayments = [...state.payments].sort(
    (a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id,
  );
  const sortedExpenses = [...state.expenses].sort(
    (a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id,
  );

  const manualPaidByUnit = new Map<string, number>();
  const monthlyPaymentsByUnit = new Map<string, number[]>();

  for (const p of sortedPayments) {
    if (p.incomeType === 'aidat' && p.unitId) {
      manualPaidByUnit.set(p.unitId, round2((manualPaidByUnit.get(p.unitId) ?? 0) + p.amount));
      const arr = monthlyPaymentsByUnit.get(p.unitId) ?? Array.from({ length: 12 }, () => 0);
      if (p.monthIndex >= 0 && p.monthIndex < 12) {
        arr[p.monthIndex] = round2(arr[p.monthIndex] + p.amount);
      }
      monthlyPaymentsByUnit.set(p.unitId, arr);
    }
  }

  const sortedUnits = [...state.units].sort((a, b) => a.sortOrder - b.sortOrder);
  const units: ComputedUnit[] = sortedUnits.map((u) => {
    const manualPaid = manualPaidByUnit.get(u.id) ?? 0;
    const totalPaid = round2(u.basePaid + manualPaid);
    const isExempt = Boolean(u.isExempt);
    const effectiveAnnualDue = isExempt ? 0 : siteConfig.annualDue;
    const debt = isExempt ? 0 : round2(effectiveAnnualDue + u.openingBalance - totalPaid);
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
      residentName: u.residentName,
      openingBalance: round2(u.openingBalance),
      annualDue: effectiveAnnualDue,
      basePaid: round2(u.basePaid),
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

  let runningBalance = round2(state.openingSiteBalance);
  const sortedMonths = [...state.monthlyBase].sort((a, b) => a.monthIndex - b.monthIndex);
  const months: ComputedMonth[] = sortedMonths.map((m) => {
    const monthPayments = sortedPayments.filter((p) => p.monthIndex === m.monthIndex);
    const addedAidat = monthPayments
      .filter((p) => p.incomeType === 'aidat')
      .reduce((sum, p) => sum + p.amount, 0);
    const addedRent = monthPayments
      .filter((p) => p.incomeType === 'rent')
      .reduce((sum, p) => sum + p.amount, 0);
    const addedOther = monthPayments
      .filter((p) => p.incomeType === 'other')
      .reduce((sum, p) => sum + p.amount, 0);

    const aidat = round2(m.baseAidat + addedAidat);
    const rent = round2(m.baseRent + addedRent);
    const other = round2(m.baseOther + addedOther);
    const totalIncome = round2(aidat + rent + other);

    const baseDetails: ExpenseDetailItem[] = m.details.map(([title, amount]) => ({
      id: null,
      title,
      amount: round2(amount),
      entryDate: null,
      note: null,
      isBase: true,
    }));

    const manualExpenses = sortedExpenses
      .filter((e) => e.monthIndex === m.monthIndex)
      .map((e) => ({
        id: e.id,
        title: e.title,
        amount: round2(e.amount),
        entryDate: e.entryDate,
        note: e.note || null,
        isBase: false,
      }));

    const details = [...baseDetails, ...manualExpenses];
    const totalExpense = round2(details.reduce((sum, item) => sum + item.amount, 0));
    const netMovement = round2(totalIncome - totalExpense);
    runningBalance = round2(runningBalance + netMovement);

    return {
      monthIndex: m.monthIndex,
      monthName: m.monthName,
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
  const cashLedgerBalance =
    months.length > 0 ? months[months.length - 1].balance : round2(state.openingSiteBalance);
  const bankBalance = round2(cashLedgerBalance + state.bankReconciliationDiff);
  const totalReceivableDebt = round2(units.reduce((sum, u) => sum + Math.max(0, u.debt), 0));
  const totalOverpaymentCredit = round2(units.reduce((sum, u) => sum + Math.max(0, -u.debt), 0));

  const payments: PaymentRecord[] = sortedPayments.map((p) => ({
    id: p.id,
    unitId: p.unitId,
    residentName: p.unitId ? unitMap.get(p.unitId) ?? null : null,
    incomeType: p.incomeType,
    amount: round2(p.amount),
    monthIndex: p.monthIndex,
    monthName: monthNameMap.get(p.monthIndex) ?? '',
    entryDate: p.entryDate,
    method: p.method,
    note: p.note,
    createdAt: p.createdAt,
  }));

  const expenses: ExpenseRecord[] = sortedExpenses.map((e) => ({
    id: e.id,
    monthIndex: e.monthIndex,
    monthName: monthNameMap.get(e.monthIndex) ?? '',
    title: e.title,
    amount: round2(e.amount),
    entryDate: e.entryDate,
    note: e.note,
    createdAt: e.createdAt,
  }));

  const archives: ArchiveMeta[] = includeArchivesMeta
    ? [...state.archives]
        .sort((a, b) => b.fiscalYear - a.fiscalYear)
        .map((a) => ({
          fiscalYear: a.fiscalYear,
          archivedAt: a.archivedAt,
          siteConfig: a.ledger.siteConfig,
          summary: a.ledger.summary,
        }))
    : [];

  return {
    siteConfig,
    openingBalance: round2(state.openingSiteBalance),
    bankReconciliationDiff: round2(state.bankReconciliationDiff),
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
    archives,
  };
}

export async function getComputedLedger(): Promise<ComputedLedger> {
  const state = await readStoreState();
  return computeLedgerFromState(state, true);
}

export async function getArchiveByYear(fiscalYear: number): Promise<ArchivedFiscalYear | null> {
  const state = await readStoreState();
  return state.archives.find((a) => a.fiscalYear === fiscalYear) ?? null;
}

export async function updateSiteConfigAndMaybeRollover(input: {
  fiscalYear: number;
  januaryDue: number;
  regularMonthDue: number;
  periodNote: string;
}): Promise<{ siteConfig: SiteConfig; rolledOverFromYear: number | null; ledger: ComputedLedger }> {
  const state = await readStoreState();
  const currentConfig = parseSiteConfigFromRaw(state.authSettings.site_config);

  const nextConfig: SiteConfig = {
    fiscalYear: input.fiscalYear,
    januaryDue: round2(input.januaryDue),
    regularMonthDue: round2(input.regularMonthDue),
    annualDue: round2(input.januaryDue + 11 * input.regularMonthDue),
    periodNote: input.periodNote.trim(),
  };

  if (input.fiscalYear === currentConfig.fiscalYear) {
    state.authSettings.site_config = JSON.stringify(nextConfig);
    await writeStoreState(state);
    return {
      siteConfig: nextConfig,
      rolledOverFromYear: null,
      ledger: computeLedgerFromState(state, true),
    };
  }

  if (input.fiscalYear < currentConfig.fiscalYear) {
    throw new Error(
      `Yeni mali yıl mevcut aktif yıldan (${currentConfig.fiscalYear}) büyük olmalıdır.`,
    );
  }

  if (state.archives.some((a) => a.fiscalYear === input.fiscalYear)) {
    throw new Error(`${input.fiscalYear} yılı zaten arşivde kayıtlı. Farklı bir mali yıl girin.`);
  }

  // Snapshot outgoing year completely before transitioning
  const outgoingLedger = computeLedgerFromState(state, false);
  const archivedAt = new Date().toISOString();
  const outgoingArchive: ArchivedFiscalYear = {
    fiscalYear: currentConfig.fiscalYear,
    archivedAt,
    ledger: outgoingLedger,
  };

  const remainingArchives = state.archives.filter(
    (a) => a.fiscalYear !== currentConfig.fiscalYear,
  );
  const debtByUnit = new Map(outgoingLedger.units.map((u) => [u.id, u.debt]));

  const nextState: JsonStoreState = {
    nextPaymentId: 1,
    nextExpenseId: 1,
    openingSiteBalance: round2(outgoingLedger.summary.cashLedgerBalance),
    bankReconciliationDiff: 0,
    units: state.units.map((u) => ({
      ...u,
      openingBalance: u.isExempt ? 0 : round2(debtByUnit.get(u.id) ?? 0),
      annualDue: u.isExempt ? 0 : nextConfig.annualDue,
      basePaid: 0,
    })),
    monthlyBase: state.monthlyBase.map((m) => ({
      monthIndex: m.monthIndex,
      monthName: m.monthName,
      baseAidat: 0,
      baseRent: 0,
      baseOther: 0,
      details: [],
    })),
    payments: [],
    expenses: [],
    archives: [outgoingArchive, ...remainingArchives].sort((a, b) => b.fiscalYear - a.fiscalYear),
    authSettings: {
      ...state.authSettings,
      site_config: JSON.stringify(nextConfig),
      seed_version: SEED_VERSION,
    },
  };

  await writeStoreState(nextState);
  return {
    siteConfig: nextConfig,
    rolledOverFromYear: currentConfig.fiscalYear,
    ledger: computeLedgerFromState(nextState, true),
  };
}

export async function exportPortableBackup(): Promise<PortableBackupPayload> {
  const state = await readStoreState();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    siteConfig: parseSiteConfigFromRaw(state.authSettings.site_config),
    openingSiteBalance: round2(state.openingSiteBalance),
    bankReconciliationDiff: round2(state.bankReconciliationDiff),
    units: state.units,
    monthlyBase: state.monthlyBase,
    payments: state.payments,
    expenses: state.expenses,
    archives: state.archives,
  };
}

export async function importPortableBackup(payload: PortableBackupPayload): Promise<ComputedLedger> {
  const current = await readStoreState();
  const nextState: JsonStoreState = {
    nextPaymentId:
      payload.payments.reduce((max, p) => Math.max(max, p.id), 0) + 1,
    nextExpenseId:
      payload.expenses.reduce((max, e) => Math.max(max, e.id), 0) + 1,
    openingSiteBalance: round2(payload.openingSiteBalance),
    bankReconciliationDiff: round2(payload.bankReconciliationDiff),
    units: payload.units,
    monthlyBase: payload.monthlyBase,
    payments: payload.payments,
    expenses: payload.expenses,
    archives: payload.archives,
    authSettings: {
      ...current.authSettings,
      site_config: JSON.stringify({
        fiscalYear: payload.siteConfig.fiscalYear,
        januaryDue: round2(payload.siteConfig.januaryDue),
        regularMonthDue: round2(payload.siteConfig.regularMonthDue),
        annualDue: round2(payload.siteConfig.januaryDue + 11 * payload.siteConfig.regularMonthDue),
        periodNote: payload.siteConfig.periodNote.trim(),
      }),
      seed_version: SEED_VERSION,
    },
  };
  await writeStoreState(nextState);
  return computeLedgerFromState(nextState, true);
}
