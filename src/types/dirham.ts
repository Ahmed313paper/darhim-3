export type TabId = 'today' | 'savings' | 'debts' | 'settings';
export type Language = 'ar' | 'en';
export type ThemeMode = 'espresso' | 'oled' | 'light';
export type ScheduleMode = 'fixed' | 'window';
export type TransactionType = 'expense' | 'income';

export interface CurrencyConfig {
  code: string;
  symbol: string;
  labelAr: string;
  labelEn: string;
}

export interface CategoryItem {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: string; // lucide icon key
  isDefault?: boolean;
}

export interface PinnedShortcut {
  id: string;
  labelAr: string;
  labelEn: string;
  amount: number;
  categoryId: string;
}

export interface ReplenishmentReminder {
  id: string;
  potId: string;
  potName: string;
  amount: number;
  createdAt: string;
}

export interface ReservedBill {
  id: string;
  title: string;
  amount: number;
  isPaid: boolean;
  paidAt?: string;
  paidTxId?: string;
}

export interface AppSettings {
  id: 'main';
  language: Language;
  theme: ThemeMode;
  privacyHidden: boolean;
  isConfigured: boolean;
  allowanceAmount: number;
  currencySymbol: string;
  currencyCode: string;
  secondaryCurrencyEnabled: boolean;
  secondaryCurrencySymbol: string;
  secondaryExchangeRate: number; // 1 unit of secondary = N units of primary
  scheduleMode: ScheduleMode;
  fixedDay: number; // 1..31
  windowStartDay: number; // 1..31
  windowEndDay: number; // 1..31
  categories: CategoryItem[];
  pinnedShortcuts: PinnedShortcut[];
  pendingReplenishments?: ReplenishmentReminder[];
  reservedBills?: ReservedBill[];
  updatedAt: string;
}

export interface CycleRecord {
  id: string;
  startDate: string; // YYYY-MM-DD
  periodKey: string; // YYYY-MM identifying which receipt cycle this belongs to
  startingAmount: number;
  currencySymbol: string;
  confirmedAt: string;
}

export interface Transaction {
  id: string;
  cycleId: string;
  type: TransactionType;
  amount: number; // stored in primary currency
  originalAmount?: number;
  originalCurrency?: string;
  categoryId: string;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  sourcePotId?: string;
  isSideBurn?: boolean;
  burnReason?: string;
  absorbedBySavings?: boolean;
  isSurplusSweep?: boolean;
  reservedBillId?: string;
}

export type SavingsEntryType = 'deposit' | 'withdraw';
export type SavingsEntryKind =
  | 'manual'
  | 'surplus_carryover'
  | 'emergency_to_today'
  | 'replenishment'
  | 'daily_surplus_sweep'
  | 'side_burn_pot';

export interface SavingsEntry {
  id: string;
  type: SavingsEntryType;
  kind: SavingsEntryKind;
  amount: number;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export type PotAccent = 'copper' | 'espresso' | 'emerald' | 'amber';

export interface SavingsPot {
  id: string;
  name: string;
  targetAmount?: number;
  balance: number;
  icon: string;
  accent: PotAccent;
  entries: SavingsEntry[];
  createdAt: string;
  updatedAt: string;
}

export type DebtType = 'creditor' | 'debtor';
export type DebtRoutingTarget = 'ledger_only' | 'today' | 'savings';

export interface DebtPayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
  routing: DebtRoutingTarget;
  potId?: string;
  createdAt: string;
}

export interface DebtRecord {
  id: string;
  type: DebtType;
  personName: string;
  originalAmount: number;
  remainingAmount: number;
  date: string; // YYYY-MM-DD
  note: string;
  payments: DebtPayment[];
  createdAt: string;
  updatedAt: string;
  settledAt?: string;
}

export interface BackupPayload {
  app: 'dirham-mivra';
  version: number;
  exportedAt: string;
  settings: AppSettings;
  cycles: CycleRecord[];
  transactions: Transaction[];
  savings?: SavingsPot[];
  debts?: DebtRecord[];
}

export interface CycleWindowInfo {
  totalBudget: number; // startingAmount + extraIncome
  startingAmount: number;
  extraIncome: number;
  totalSpent: number; // cycle expenses deducted from cycle balance
  normalSpent: number; // non-side-burn cycle expenses
  sideBurnSpent: number; // all side burns (cycle + pot-absorbed)
  sideBurnCycleSpent: number; // side burns deducted from cycle balance
  unpaidReservedTotal: number;
  remainingBalance: number; // totalBudget - totalSpent
  spendableRemaining: number; // remainingBalance - unpaidReservedTotal
  progressRatio: number; // 0..1 spent / totalBudget
  remainingDays: number;
  safeDailyLimit: number;
  baselineDailySafeLimit: number;
  todaySpent: number;
  todaySurplus: number;
  nextCycleEndDate: string; // YYYY-MM-DD
  isArrivalWindowActive: boolean;
  arrivalPeriodKey: string;
}

export interface CycleCategoryShare {
  catId: string;
  category?: CategoryItem;
  total: number;
  ratio: number;
}

export interface CycleAnalytics {
  normalSpent: number;
  sideBurnSpent: number;
  combinedSpent: number;
  normalPercent: number;
  sideBurnPercent: number;
  top3Categories: CycleCategoryShare[];
  allCategories: CycleCategoryShare[];
  dailyAverageSpend: number;
  safeDailyLimit: number;
  isWithinSafeLimit: boolean;
}
