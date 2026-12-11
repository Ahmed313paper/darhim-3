import {
  AppSettings,
  BackupPayload,
  CategoryItem,
  CycleAnalytics,
  CycleCategoryShare,
  CycleRecord,
  CycleWindowInfo,
  DebtRecord,
  Language,
  ThemeMode,
  Transaction,
} from '../types/dirham';

export function normalizeThemeMode(raw: unknown): ThemeMode {
  if (raw === 'oled') return 'oled';
  if (raw === 'light') return 'light';
  return 'espresso';
}

export function getThemeColorHex(theme: ThemeMode): string {
  if (theme === 'oled') return '#000000';
  if (theme === 'light') return '#FAF6F2';
  return '#140C07';
}

/**
 * Format numeric values with standard thousands separators (e.g. 25,000)
 */
export function formatAmount(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = decimals > 0 ? Number(value.toFixed(decimals)) : Math.round(value);
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  }).format(rounded);
}

/**
 * Normalize Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) and strip non-numeric chars
 */
export function parseAmountInput(raw: string): number {
  const normalized = raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/,/g, '')
    .replace(/[^\d.]/g, '');

  if (!normalized) return 0;
  const parts = normalized.split('.');
  const clean = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
  const num = Number(clean);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/**
 * Rule 8: Quick `000` button behavior.
 * Typing `5` + tapping `000` -> 5,000. Capped safely to avoid absurd overflow.
 */
export function appendThreeZeros(currentRaw: string): string {
  const parsed = parseAmountInput(currentRaw);
  if (parsed <= 0) return '';
  const multiplied = Math.round(parsed * 1000);
  if (multiplied > 999_999_999_999) return formatAmount(parsed);
  return formatAmount(multiplied);
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function clampDayOfMonth(year: number, monthIndex0: number, targetDay: number): Date {
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const clamped = Math.min(Math.max(1, Math.floor(targetDay)), lastDay);
  return new Date(year, monthIndex0, clamped);
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  const msPerDay = 24 * 60 * 60 * 1000;
  const diff = Math.round((end.getTime() - start.getTime()) / msPerDay);
  return Math.max(1, diff + 1);
}

export function getPeriodKeyForDate(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

/**
 * Computes the current cycle boundaries, remaining days, safe daily limit
 * (accounting for unpaid Reserved Cycle Bills), Side Burns, Daily Surplus Sweep,
 * and whether the Smart Allowance Arrival Banner should appear.
 */
export function computeCycleWindowInfo(
  settings: AppSettings,
  activeCycle: CycleRecord | null,
  transactions: Transaction[],
  todayIso: string = formatIsoDate(new Date())
): CycleWindowInfo {
  const today = parseIsoDate(todayIso);
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDay = today.getDate();

  const startDay =
    settings.scheduleMode === 'fixed'
      ? settings.fixedDay
      : Math.min(settings.windowStartDay, settings.windowEndDay);
  const endDay =
    settings.scheduleMode === 'fixed'
      ? settings.fixedDay
      : Math.max(settings.windowStartDay, settings.windowEndDay);

  const currentMonthStart = clampDayOfMonth(todayYear, todayMonth, startDay);
  const currentMonthEnd = clampDayOfMonth(todayYear, todayMonth, endDay);
  const currentPeriodKey = getPeriodKeyForDate(todayYear, todayMonth);

  const inCurrentMonthWindow =
    today.getTime() >= currentMonthStart.getTime() &&
    today.getTime() <= currentMonthEnd.getTime();

  const alreadyConfirmedCurrentPeriod =
    activeCycle !== null && activeCycle.periodKey === currentPeriodKey;

  const isArrivalWindowActive =
    settings.isConfigured && inCurrentMonthWindow && !alreadyConfirmedCurrentPeriod;

  let targetEndDateObj: Date;
  if (
    today.getTime() <= currentMonthEnd.getTime() &&
    !alreadyConfirmedCurrentPeriod
  ) {
    targetEndDateObj = currentMonthEnd;
  } else {
    const nextMonthYear = todayMonth === 11 ? todayYear + 1 : todayYear;
    const nextMonthIndex = (todayMonth + 1) % 12;
    targetEndDateObj = clampDayOfMonth(nextMonthYear, nextMonthIndex, endDay);
  }

  let remainingDays = 1;
  const nextEndIso = formatIsoDate(targetEndDateObj);
  if (settings.scheduleMode === 'fixed') {
    const msDiff = Math.round(
      (targetEndDateObj.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)
    );
    remainingDays = Math.max(1, msDiff);
    if (todayDay === startDay && !alreadyConfirmedCurrentPeriod) {
      remainingDays = 1;
    }
  } else {
    remainingDays = diffDaysInclusive(todayIso, nextEndIso);
  }

  const cycleTx = activeCycle
    ? transactions.filter((t) => t.cycleId === activeCycle.id)
    : [];

  // Expenses deducted from the active cycle balance (excludes pot-absorbed side burns)
  const cycleExpenses = cycleTx.filter((t) => t.type === 'expense' && !t.absorbedBySavings);

  const totalSpent = cycleExpenses.reduce((sum, t) => sum + t.amount, 0);

  const sideBurnCycleSpent = cycleExpenses
    .filter((t) => Boolean(t.isSideBurn))
    .reduce((sum, t) => sum + t.amount, 0);

  const sideBurnSpent = cycleTx
    .filter((t) => t.type === 'expense' && Boolean(t.isSideBurn))
    .reduce((sum, t) => sum + t.amount, 0);

  const normalSpent = cycleExpenses
    .filter((t) => !t.isSideBurn && !t.isSurplusSweep)
    .reduce((sum, t) => sum + t.amount, 0);

  const extraIncome = cycleTx
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const unpaidReservedTotal = (settings.reservedBills || [])
    .filter((bill) => !bill.isPaid)
    .reduce((sum, bill) => sum + Math.max(0, bill.amount), 0);

  const startingAmount = activeCycle ? activeCycle.startingAmount : 0;
  const totalBudget = startingAmount + extraIncome;
  const remainingBalance = totalBudget - totalSpent;
  const spendableRemaining = remainingBalance - unpaidReservedTotal;

  const safeDailyLimit =
    spendableRemaining > 0 ? Math.floor(spendableRemaining / remainingDays) : 0;

  const todaySpent = cycleExpenses
    .filter((t) => t.date === todayIso)
    .reduce((sum, t) => sum + t.amount, 0);

  const spendableAtStartOfToday = spendableRemaining + todaySpent;
  const baselineDailySafeLimit =
    spendableAtStartOfToday > 0 ? Math.floor(spendableAtStartOfToday / remainingDays) : 0;

  const rawSurplus = Math.max(0, Math.floor(baselineDailySafeLimit - todaySpent));
  const todaySurplus =
    activeCycle && remainingBalance > 0 && spendableRemaining > 0
      ? Math.min(rawSurplus, Math.max(0, spendableRemaining))
      : 0;

  const progressRatio =
    totalBudget > 0 ? Math.min(1, Math.max(0, totalSpent / totalBudget)) : 0;

  return {
    totalBudget,
    startingAmount,
    extraIncome,
    totalSpent,
    normalSpent,
    sideBurnSpent,
    sideBurnCycleSpent,
    unpaidReservedTotal,
    remainingBalance,
    spendableRemaining,
    progressRatio,
    remainingDays,
    safeDailyLimit,
    baselineDailySafeLimit,
    todaySpent,
    todaySurplus,
    nextCycleEndDate: nextEndIso,
    isArrivalWindowActive,
    arrivalPeriodKey: currentPeriodKey,
  };
}

export function computeCycleAnalytics(
  activeCycle: CycleRecord | null,
  transactions: Transaction[],
  categories: CategoryItem[],
  safeDailyLimit: number
): CycleAnalytics {
  const cycleTx = activeCycle
    ? transactions.filter(
        (tx) => tx.cycleId === activeCycle.id && tx.type === 'expense' && !tx.isSurplusSweep
      )
    : [];

  const normalSpent = cycleTx
    .filter((tx) => !tx.isSideBurn)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const sideBurnSpent = cycleTx
    .filter((tx) => Boolean(tx.isSideBurn))
    .reduce((sum, tx) => sum + tx.amount, 0);

  const combinedSpent = normalSpent + sideBurnSpent;
  const normalPercent = combinedSpent > 0 ? Math.round((normalSpent / combinedSpent) * 100) : 0;
  const sideBurnPercent = combinedSpent > 0 ? 100 - normalPercent : 0;

  const catMap = new Map<string, number>();
  for (const tx of cycleTx) {
    catMap.set(tx.categoryId, (catMap.get(tx.categoryId) || 0) + tx.amount);
  }

  const allCategories: CycleCategoryShare[] = Array.from(catMap.entries())
    .map(([catId, total]) => ({
      catId,
      category: categories.find((c) => c.id === catId),
      total,
      ratio: combinedSpent > 0 ? total / combinedSpent : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const activeSpendDays = new Set(cycleTx.map((x) => x.date)).size;
  const dailyAverageSpend =
    combinedSpent > 0 ? Math.round(combinedSpent / Math.max(1, activeSpendDays)) : 0;

  return {
    normalSpent,
    sideBurnSpent,
    combinedSpent,
    normalPercent,
    sideBurnPercent,
    top3Categories: allCategories.slice(0, 3),
    allCategories,
    dailyAverageSpend,
    safeDailyLimit,
    isWithinSafeLimit: dailyAverageSpend <= safeDailyLimit,
  };
}

export function determineInitialPeriodKey(
  settings: AppSettings,
  todayIso: string = formatIsoDate(new Date())
): string {
  const today = parseIsoDate(todayIso);
  const startDay =
    settings.scheduleMode === 'fixed'
      ? settings.fixedDay
      : Math.min(settings.windowStartDay, settings.windowEndDay);

  if (today.getDate() >= startDay) {
    return getPeriodKeyForDate(today.getFullYear(), today.getMonth());
  }
  const prevMonthYear = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();
  const prevMonthIndex = (today.getMonth() + 11) % 12;
  return getPeriodKeyForDate(prevMonthYear, prevMonthIndex);
}

export function convertSecondaryToPrimary(amount: number, rate: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || amount <= 0 || rate <= 0) {
    return 0;
  }
  return Math.round(amount * rate);
}

export function validateBackupPayload(raw: unknown): raw is BackupPayload {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'dirham-mivra') return false;
  if (!obj.settings || typeof obj.settings !== 'object') return false;
  if (!Array.isArray(obj.cycles) || !Array.isArray(obj.transactions)) return false;
  return true;
}

export function calculateTotalSavings(pots: { balance: number }[]): number {
  return pots.reduce((sum, pot) => sum + (Number.isFinite(pot.balance) ? pot.balance : 0), 0);
}

/**
 * Displays calm "Withdraw from My Savings" bridge when remaining balance is 0
 * or drops strictly below 10% of the configured monthly allowance.
 */
export function shouldShowEmergencyBridge(
  remainingBalance: number,
  allowanceAmount: number
): boolean {
  if (remainingBalance <= 0) return true;
  if (allowanceAmount > 0 && remainingBalance < allowanceAmount * 0.1) return true;
  return false;
}

export interface DebtSummaryTotals {
  owedToMe: number; // لي (دائن) - active remaining
  iOwe: number; // عليّ (مديون) - active remaining
  activeCreditorCount: number;
  activeDebtorCount: number;
  settledCount: number;
}

export function calculateDebtTotals(debts: DebtRecord[]): DebtSummaryTotals {
  let owedToMe = 0;
  let iOwe = 0;
  let activeCreditorCount = 0;
  let activeDebtorCount = 0;
  let settledCount = 0;

  for (const debt of debts) {
    const rem = Math.max(0, Number.isFinite(debt.remainingAmount) ? debt.remainingAmount : 0);
    if (rem <= 0) {
      settledCount += 1;
      continue;
    }
    if (debt.type === 'creditor') {
      owedToMe += rem;
      activeCreditorCount += 1;
    } else {
      iOwe += rem;
      activeDebtorCount += 1;
    }
  }

  return { owedToMe, iOwe, activeCreditorCount, activeDebtorCount, settledCount };
}

export interface CycleComparisonInfo {
  hasPrevious: boolean;
  previousSpent: number;
  currentSpent: number;
  diffAmount: number; // current - previous
  diffPercent: number | null; // rounded %
}

export function computeCycleComparison(
  activeCycle: CycleRecord | null,
  cycles: CycleRecord[],
  transactions: Transaction[]
): CycleComparisonInfo {
  if (!activeCycle) {
    return {
      hasPrevious: false,
      previousSpent: 0,
      currentSpent: 0,
      diffAmount: 0,
      diffPercent: null,
    };
  }

  const currentSpent = transactions
    .filter((tx) => tx.cycleId === activeCycle.id && tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const ordered = [...cycles].sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));
  const idx = ordered.findIndex((c) => c.id === activeCycle.id);
  const prevCycle = idx >= 0 && idx + 1 < ordered.length ? ordered[idx + 1] : null;

  if (!prevCycle) {
    return {
      hasPrevious: false,
      previousSpent: 0,
      currentSpent,
      diffAmount: 0,
      diffPercent: null,
    };
  }

  const previousSpent = transactions
    .filter((tx) => tx.cycleId === prevCycle.id && tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const diffAmount = currentSpent - previousSpent;
  const diffPercent =
    previousSpent > 0 ? Math.round((diffAmount / previousSpent) * 100) : null;

  return {
    hasPrevious: true,
    previousSpent,
    currentSpent,
    diffAmount,
    diffPercent,
  };
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function buildCycleCsvContent(
  cycle: CycleRecord,
  transactions: Transaction[],
  categories: CategoryItem[],
  language: Language,
  currencySymbol: string
): string {
  const cycleTx = transactions
    .filter((tx) => tx.cycleId === cycle.id)
    .sort((a, b) => a.date.localeCompare(b.date));

  const headers =
    language === 'ar'
      ? ['التاريخ', 'النوع', 'الفئة', 'الملاحظة', `المبلغ (${currencySymbol})`]
      : ['Date', 'Type', 'Category', 'Note', `Amount (${currencySymbol})`];

  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const tx of cycleTx) {
    const cat = categories.find((c) => c.id === tx.categoryId);
    const catName = cat
      ? language === 'ar'
        ? cat.nameAr
        : cat.nameEn
      : language === 'ar'
      ? 'أخرى'
      : 'Other';
    const typeLabel =
      tx.type === 'income'
        ? language === 'ar'
          ? 'دخل إضافي'
          : 'Extra Income'
        : language === 'ar'
        ? 'مصروف'
        : 'Expense';
    rows.push(
      [
        tx.date,
        typeLabel,
        tx.type === 'income' ? (language === 'ar' ? 'دخل' : 'Income') : catName,
        tx.note || '',
        String(tx.amount),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `\uFEFF${rows.join('\n')}`;
}


