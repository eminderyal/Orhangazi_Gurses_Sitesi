import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import {
  BANK_RECONCILIATION_DIFF,
  OPENING_SITE_BALANCE,
  SEED_MONTHS,
  SEED_UNITS,
} from './seedData.ts';

export type UnitStatus = 'debt' | 'zero' | 'credit' | 'exempt';
export type IncomeType = 'aidat' | 'rent' | 'other';

export interface ComputedUnit {
  id: string;
  block: string;
  residentName: string;
  openingBalance: number;
  annualDue: number;
  basePaid: number;
  manualPaid: number;
  totalPaid: number;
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

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'gurses_2026.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function initDatabase(): void {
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

  const unitCountRow = db.prepare('SELECT COUNT(*) as cnt FROM units').get() as { cnt: number };
  if (unitCountRow.cnt === 0) {
    const insertUnit = db.prepare(`
      INSERT INTO units (id, block, sort_order, resident_name, opening_balance, annual_due, base_paid, is_exempt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seedUnitsTx = db.transaction(() => {
      SEED_UNITS.forEach((u, index) => {
        insertUnit.run(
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
    });
    seedUnitsTx();
  }

  const monthCountRow = db.prepare('SELECT COUNT(*) as cnt FROM monthly_base').get() as { cnt: number };
  if (monthCountRow.cnt === 0) {
    const insertMonth = db.prepare(`
      INSERT INTO monthly_base (month_index, month_name, base_aidat, base_rent, base_other, details_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const seedMonthsTx = db.transaction(() => {
      SEED_MONTHS.forEach((m) => {
        insertMonth.run(
          m.monthIndex,
          m.monthName,
          m.baseAidat,
          m.baseRent,
          m.baseOther,
          JSON.stringify(m.details),
        );
      });
    });
    seedMonthsTx();
  }
}

export function getAuthSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM auth_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setAuthSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO auth_settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, value);
}

export function getUnitById(unitId: string): { id: string; residentName: string } | null {
  const row = db.prepare('SELECT id, resident_name as residentName FROM units WHERE id = ?').get(unitId) as
    | { id: string; residentName: string }
    | undefined;
  return row ?? null;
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
  const result = db.prepare(`
    INSERT INTO payments (unit_id, income_type, amount, month_index, entry_date, method, note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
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

export function deletePaymentById(id: number): boolean {
  const result = db.prepare('DELETE FROM payments WHERE id = ?').run(id);
  return result.changes > 0;
}

export function insertExpense(input: {
  monthIndex: number;
  title: string;
  amount: number;
  entryDate: string;
  note: string;
}): number {
  const result = db.prepare(`
    INSERT INTO expenses (month_index, title, amount, entry_date, note)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    input.monthIndex,
    input.title,
    round2(input.amount),
    input.entryDate,
    input.note,
  );
  return Number(result.lastInsertRowid);
}

export function deleteExpenseById(id: number): boolean {
  const result = db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  return result.changes > 0;
}

export function getComputedLedger(): ComputedLedger {
  const unitRows = db
    .prepare(
      `SELECT id, block, resident_name, opening_balance, annual_due, base_paid, is_exempt
       FROM units ORDER BY sort_order ASC`,
    )
    .all() as Array<{
    id: string;
    block: string;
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
      `SELECT p.id, p.unit_id, u.resident_name, p.income_type, p.amount, p.month_index, p.entry_date, p.method, p.note, p.created_at
       FROM payments p
       LEFT JOIN units u ON u.id = p.unit_id
       ORDER BY p.entry_date DESC, p.id DESC`,
    )
    .all() as Array<{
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

  const expenseRows = db
    .prepare(
      `SELECT id, month_index, title, amount, entry_date, note, created_at
       FROM expenses
       ORDER BY entry_date DESC, id DESC`,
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

  const monthNameMap = new Map<number, string>();
  monthRows.forEach((m) => monthNameMap.set(m.month_index, m.month_name));

  const manualPaidByUnit = new Map<string, number>();
  for (const p of paymentRows) {
    if (p.income_type === 'aidat' && p.unit_id) {
      manualPaidByUnit.set(p.unit_id, round2((manualPaidByUnit.get(p.unit_id) ?? 0) + p.amount));
    }
  }

  const units: ComputedUnit[] = unitRows.map((u) => {
    const manualPaid = manualPaidByUnit.get(u.id) ?? 0;
    const totalPaid = round2(u.base_paid + manualPaid);
    const isExempt = u.is_exempt === 1 || u.annual_due === 0;
    const debt = round2(u.annual_due + u.opening_balance - totalPaid);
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
      annualDue: round2(u.annual_due),
      basePaid: round2(u.base_paid),
      manualPaid,
      totalPaid,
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
