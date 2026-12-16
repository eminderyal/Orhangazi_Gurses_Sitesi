export type UserRole = 'resident' | 'admin';
export type UnitStatus = 'debt' | 'zero' | 'credit' | 'exempt';
export type IncomeType = 'aidat' | 'rent' | 'other';

export interface SiteConfig {
  fiscalYear: number;
  januaryDue: number;
  regularMonthDue: number;
  annualDue: number;
  periodNote: string;
}

export interface AuthStatus {
  needsSetup: boolean;
  adminConfigured: boolean;
  residentConfigured: boolean;
  adminEnvManaged: boolean;
  residentEnvManaged: boolean;
  ephemeralRuntime?: boolean;
  cloudStoreActive?: boolean;
  siteConfig?: SiteConfig;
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
