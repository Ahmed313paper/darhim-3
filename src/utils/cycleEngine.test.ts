import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendThreeZeros,
  buildCycleCsvContent,
  calculateDebtTotals,
  calculateTotalSavings,
  computeCycleAnalytics,
  computeCycleComparison,
  computeCycleWindowInfo,
  convertSecondaryToPrimary,
  formatAmount,
  getThemeColorHex,
  normalizeThemeMode,
  parseAmountInput,
  shouldShowEmergencyBridge,
  validateBackupPayload,
} from './cycleEngine';
import { AppSettings, CycleRecord, DebtRecord, Transaction } from '../types/dirham';
import { DEFAULT_CATEGORIES, DEFAULT_SHORTCUTS } from './i18n';

function createBaseSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    id: 'main',
    language: 'ar',
    theme: 'espresso',
    privacyHidden: false,
    isConfigured: true,
    allowanceAmount: 300000,
    currencySymbol: 'د.ع',
    currencyCode: 'IQD',
    secondaryCurrencyEnabled: false,
    secondaryCurrencySymbol: '$',
    secondaryExchangeRate: 1500,
    scheduleMode: 'window',
    fixedDay: 1,
    windowStartDay: 15,
    windowEndDay: 18,
    categories: DEFAULT_CATEGORIES,
    pinnedShortcuts: DEFAULT_SHORTCUTS,
    reservedBills: [],
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('formatAmount and parseAmountInput handle commas and Arabic-Indic numerals', () => {
  assert.equal(formatAmount(25000), '25,000');
  assert.equal(parseAmountInput('25,000'), 25000);
  assert.equal(parseAmountInput('٥٠٠٠'), 5000);
});

test('appendThreeZeros multiplies entered value by 1,000 immediately', () => {
  assert.equal(appendThreeZeros('5'), '5,000');
  assert.equal(appendThreeZeros('25'), '25,000');
  assert.equal(appendThreeZeros(''), '');
});

test('window schedule (15-18) calculates remaining days safely up to windowEndDay (18)', () => {
  const settings = createBaseSettings({
    scheduleMode: 'window',
    windowStartDay: 15,
    windowEndDay: 18,
  });
  const activeCycle: CycleRecord = {
    id: 'cycle-nov',
    startDate: '2026-11-16',
    periodKey: '2026-11',
    startingAmount: 300000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-16T08:00:00.000Z',
  };
  const transactions: Transaction[] = [
    {
      id: 'tx-1',
      cycleId: 'cycle-nov',
      type: 'expense',
      amount: 120000,
      categoryId: 'food',
      note: '',
      date: '2026-12-05',
      createdAt: '2026-12-05T10:00:00.000Z',
    },
  ];

  // On Dec 10, remaining days up to Dec 18 inclusive = 9 days (10..18)
  // Remaining balance = 300,000 - 120,000 = 180,000
  // Safe daily limit = 180,000 / 9 = 20,000
  const info = computeCycleWindowInfo(settings, activeCycle, transactions, '2026-12-10');
  assert.equal(info.remainingBalance, 180000);
  assert.equal(info.remainingDays, 9);
  assert.equal(info.safeDailyLimit, 20000);
  assert.equal(info.isArrivalWindowActive, false);
});

test('Smart Allowance Arrival Banner activates during approximate window 15-18 until confirmed', () => {
  const settings = createBaseSettings({
    scheduleMode: 'window',
    windowStartDay: 15,
    windowEndDay: 18,
  });
  const prevCycle: CycleRecord = {
    id: 'cycle-nov',
    startDate: '2026-11-16',
    periodKey: '2026-11',
    startingAmount: 300000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-16T08:00:00.000Z',
  };

  // Dec 15 is inside 15-18 window and cycle is still 2026-11
  const beforeConfirm = computeCycleWindowInfo(settings, prevCycle, [], '2026-12-15');
  assert.equal(beforeConfirm.isArrivalWindowActive, true);
  assert.equal(beforeConfirm.remainingDays, 4); // Dec 15, 16, 17, 18

  // After user confirms "وصل المصروف ✓" for 2026-12
  const decCycle: CycleRecord = {
    id: 'cycle-dec',
    startDate: '2026-12-15',
    periodKey: '2026-12',
    startingAmount: 300000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-12-15T09:00:00.000Z',
  };
  const afterConfirm = computeCycleWindowInfo(settings, decCycle, [], '2026-12-15');
  assert.equal(afterConfirm.isArrivalWindowActive, false);
  // Spans Dec 15 -> Jan 18 inclusive = 35 days
  assert.equal(afterConfirm.remainingDays, 35);
});

test('extra income increases total budget and safe daily limit', () => {
  const settings = createBaseSettings({
    scheduleMode: 'fixed',
    fixedDay: 20,
  });
  const activeCycle: CycleRecord = {
    id: 'cycle-nov',
    startDate: '2026-11-20',
    periodKey: '2026-11',
    startingAmount: 200000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-20T08:00:00.000Z',
  };
  const transactions: Transaction[] = [
    {
      id: 'tx-inc',
      cycleId: 'cycle-nov',
      type: 'income',
      amount: 50000,
      categoryId: 'other',
      note: 'Bonus',
      date: '2026-12-10',
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'tx-exp',
      cycleId: 'cycle-nov',
      type: 'expense',
      amount: 50000,
      categoryId: 'food',
      note: '',
      date: '2026-12-10',
      createdAt: '2026-12-10T11:00:00.000Z',
    },
  ];
  // Dec 10 -> Dec 20 = 10 days; balance = 200,000 + 50,000 - 50,000 = 200,000; daily = 20,000
  const info = computeCycleWindowInfo(settings, activeCycle, transactions, '2026-12-10');
  assert.equal(info.extraIncome, 50000);
  assert.equal(info.totalBudget, 250000);
  assert.equal(info.remainingBalance, 200000);
  assert.equal(info.remainingDays, 10);
  assert.equal(info.safeDailyLimit, 20000);
});

test('secondary currency converts cleanly and backup validator rejects malformed JSON', () => {
  assert.equal(convertSecondaryToPrimary(10, 1500), 15000);
  assert.equal(validateBackupPayload({ app: 'other' }), false);
  assert.equal(
    validateBackupPayload({
      app: 'dirham-mivra',
      version: 1,
      exportedAt: '2026-12-10',
      settings: createBaseSettings(),
      cycles: [],
      transactions: [],
    }),
    true
  );
});

test('calculateTotalSavings and shouldShowEmergencyBridge behave accurately', () => {
  assert.equal(calculateTotalSavings([{ balance: 150000 }, { balance: 75000 }]), 225000);
  assert.equal(calculateTotalSavings([]), 0);

  // Allowance = 300,000 -> 10% threshold = 30,000
  assert.equal(shouldShowEmergencyBridge(35000, 300000), false);
  assert.equal(shouldShowEmergencyBridge(30000, 300000), false);
  assert.equal(shouldShowEmergencyBridge(29999, 300000), true);
  assert.equal(shouldShowEmergencyBridge(0, 300000), true);
  assert.equal(shouldShowEmergencyBridge(-5000, 300000), true);
});

test('calculateDebtTotals separates creditor, debtor, and settled records accurately', () => {
  const debts: DebtRecord[] = [
    {
      id: 'd1',
      type: 'creditor',
      personName: 'أحمد',
      originalAmount: 50000,
      remainingAmount: 35000,
      date: '2026-12-01',
      note: 'سلفة',
      payments: [],
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 'd2',
      type: 'debtor',
      personName: 'سارة',
      originalAmount: 20000,
      remainingAmount: 20000,
      date: '2026-12-02',
      note: 'غداء',
      payments: [],
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'd3',
      type: 'creditor',
      personName: 'كريم',
      originalAmount: 10000,
      remainingAmount: 0,
      date: '2026-11-20',
      note: '',
      payments: [],
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      settledAt: '2026-12-01T10:00:00Z',
    },
  ];

  const totals = calculateDebtTotals(debts);
  assert.equal(totals.owedToMe, 35000);
  assert.equal(totals.iOwe, 20000);
  assert.equal(totals.activeCreditorCount, 1);
  assert.equal(totals.activeDebtorCount, 1);
  assert.equal(totals.settledCount, 1);
});

test('computeCycleComparison and buildCycleCsvContent compute accurate metrics and CSV rows', () => {
  const prevCycle: CycleRecord = {
    id: 'c1',
    startDate: '2026-11-15',
    periodKey: '2026-11',
    startingAmount: 300000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-15T08:00:00Z',
  };
  const currCycle: CycleRecord = {
    id: 'c2',
    startDate: '2026-12-15',
    periodKey: '2026-12',
    startingAmount: 300000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-12-15T08:00:00Z',
  };
  const txs: Transaction[] = [
    {
      id: 't1',
      cycleId: 'c1',
      type: 'expense',
      amount: 200000,
      categoryId: 'food',
      note: '',
      date: '2026-11-20',
      createdAt: '2026-11-20T10:00:00Z',
    },
    {
      id: 't2',
      cycleId: 'c2',
      type: 'expense',
      amount: 150000,
      categoryId: 'transport',
      note: 'خط "الجامعة"',
      date: '2026-12-16',
      createdAt: '2026-12-16T10:00:00Z',
    },
  ];

  const cmp = computeCycleComparison(currCycle, [currCycle, prevCycle], txs);
  assert.equal(cmp.hasPrevious, true);
  assert.equal(cmp.previousSpent, 200000);
  assert.equal(cmp.currentSpent, 150000);
  assert.equal(cmp.diffAmount, -50000);
  assert.equal(cmp.diffPercent, -25);

  const singleCmp = computeCycleComparison(currCycle, [currCycle], txs);
  assert.equal(singleCmp.hasPrevious, false);

  const csv = buildCycleCsvContent(currCycle, txs, DEFAULT_CATEGORIES, 'ar', 'د.ع');
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /"2026-12-16","مصروف","مواصلات","خط ""الجامعة""","150000"/);
});

test('normalizeThemeMode migrates legacy dark and maps 3 theme modes + meta theme-color', () => {
  assert.equal(normalizeThemeMode('dark'), 'espresso');
  assert.equal(normalizeThemeMode('espresso'), 'espresso');
  assert.equal(normalizeThemeMode('oled'), 'oled');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode(undefined), 'espresso');

  assert.equal(getThemeColorHex('espresso'), '#140C07');
  assert.equal(getThemeColorHex('oled'), '#000000');
  assert.equal(getThemeColorHex('light'), '#FAF6F2');
});

test('Reserved Cycle Bills subtract unpaid bills before Safe Daily Limit and prevent double-deduction when paid', () => {
  const settingsUnpaid = createBaseSettings({
    scheduleMode: 'fixed',
    fixedDay: 20,
    reservedBills: [
      { id: 'b1', title: 'Internet', amount: 30000, isPaid: false },
      { id: 'b2', title: 'SIM', amount: 10000, isPaid: true },
    ],
  });
  const activeCycle: CycleRecord = {
    id: 'c1',
    startDate: '2026-11-20',
    periodKey: '2026-11',
    startingAmount: 130000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-20T08:00:00Z',
  };

  // Dec 10 -> Dec 20 = 10 days; remainingBalance = 130,000; unpaidReserved = 30,000
  // spendableRemaining = 100,000 -> safeDailyLimit = 10,000
  const infoUnpaid = computeCycleWindowInfo(settingsUnpaid, activeCycle, [], '2026-12-10');
  assert.equal(infoUnpaid.unpaidReservedTotal, 30000);
  assert.equal(infoUnpaid.spendableRemaining, 100000);
  assert.equal(infoUnpaid.safeDailyLimit, 10000);

  // Now mark b1 paid and convert to an actual expense of 30,000
  const settingsPaid = createBaseSettings({
    scheduleMode: 'fixed',
    fixedDay: 20,
    reservedBills: [
      { id: 'b1', title: 'Internet', amount: 30000, isPaid: true },
      { id: 'b2', title: 'SIM', amount: 10000, isPaid: true },
    ],
  });
  const paidTx: Transaction[] = [
    {
      id: 'tx-b1',
      cycleId: 'c1',
      type: 'expense',
      amount: 30000,
      categoryId: 'bills',
      note: 'Internet',
      date: '2026-12-10',
      createdAt: '2026-12-10T09:00:00Z',
      reservedBillId: 'b1',
    },
  ];
  const infoPaid = computeCycleWindowInfo(settingsPaid, activeCycle, paidTx, '2026-12-10');
  assert.equal(infoPaid.unpaidReservedTotal, 0);
  assert.equal(infoPaid.remainingBalance, 100000);
  assert.equal(infoPaid.spendableRemaining, 100000);
  // Safe daily limit stays 10,000? Wait: on Dec 10 remainingDays=10, 100,000/10 = 10,000! No double deduction!
  assert.equal(infoPaid.safeDailyLimit, 10000);
});

test('Side Burns track separately and pot-absorbed burns do not shrink cycle remaining balance', () => {
  const settings = createBaseSettings({
    scheduleMode: 'fixed',
    fixedDay: 20,
  });
  const activeCycle: CycleRecord = {
    id: 'c1',
    startDate: '2026-11-20',
    periodKey: '2026-11',
    startingAmount: 200000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-20T08:00:00Z',
  };
  const txs: Transaction[] = [
    {
      id: 'tx-norm',
      cycleId: 'c1',
      type: 'expense',
      amount: 20000,
      categoryId: 'food',
      note: 'Lunch',
      date: '2026-12-10',
      createdAt: '2026-12-10T09:00:00Z',
    },
    {
      id: 'tx-burn-today',
      cycleId: 'c1',
      type: 'expense',
      amount: 10000,
      categoryId: 'other',
      note: 'Emergency',
      date: '2026-12-10',
      createdAt: '2026-12-10T10:00:00Z',
      isSideBurn: true,
      burnReason: 'emergency',
    },
    {
      id: 'tx-burn-pot',
      cycleId: 'c1',
      type: 'expense',
      amount: 15000,
      categoryId: 'other',
      note: 'Maintenance',
      date: '2026-12-10',
      createdAt: '2026-12-10T11:00:00Z',
      isSideBurn: true,
      burnReason: 'maintenance',
      absorbedBySavings: true,
      sourcePotId: 'pot-1',
    },
  ];

  const info = computeCycleWindowInfo(settings, activeCycle, txs, '2026-12-10');
  // Cycle balance only deducts 20,000 + 10,000 = 30,000 (pot-absorbed 15,000 does not shrink daily allowance)
  assert.equal(info.totalSpent, 30000);
  assert.equal(info.remainingBalance, 170000);
  assert.equal(info.normalSpent, 20000);
  assert.equal(info.sideBurnCycleSpent, 10000);
  assert.equal(info.sideBurnSpent, 25000);

  const analytics = computeCycleAnalytics(activeCycle, txs, DEFAULT_CATEGORIES, info.safeDailyLimit);
  assert.equal(analytics.normalSpent, 20000);
  assert.equal(analytics.sideBurnSpent, 25000);
  assert.equal(analytics.combinedSpent, 45000);
  assert.equal(analytics.normalPercent, 44);
  assert.equal(analytics.sideBurnPercent, 56);
});

test('Daily Surplus Sweep calculates remaining daily allowance and decreases after sweep', () => {
  const settings = createBaseSettings({
    scheduleMode: 'fixed',
    fixedDay: 20,
  });
  const activeCycle: CycleRecord = {
    id: 'c1',
    startDate: '2026-11-20',
    periodKey: '2026-11',
    startingAmount: 100000,
    currencySymbol: 'د.ع',
    confirmedAt: '2026-11-20T08:00:00Z',
  };
  // On Dec 10, remainingDays = 10 -> baselineDailySafeLimit = 10,000
  // User spent 4,000 today -> todaySurplus = 6,000
  const txsBeforeSweep: Transaction[] = [
    {
      id: 't1',
      cycleId: 'c1',
      type: 'expense',
      amount: 4000,
      categoryId: 'food',
      note: 'Lunch',
      date: '2026-12-10',
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];
  const info1 = computeCycleWindowInfo(settings, activeCycle, txsBeforeSweep, '2026-12-10');
  assert.equal(info1.baselineDailySafeLimit, 10000);
  assert.equal(info1.todaySpent, 4000);
  assert.equal(info1.todaySurplus, 6000);

  // User sweeps all 6,000 to savings pot
  const txsAfterSweep: Transaction[] = [
    ...txsBeforeSweep,
    {
      id: 't2',
      cycleId: 'c1',
      type: 'expense',
      amount: 6000,
      categoryId: 'other',
      note: 'Sweep',
      date: '2026-12-10',
      createdAt: '2026-12-10T20:00:00Z',
      isSurplusSweep: true,
    },
  ];
  const info2 = computeCycleWindowInfo(settings, activeCycle, txsAfterSweep, '2026-12-10');
  assert.equal(info2.remainingBalance, 90000);
  assert.equal(info2.todaySurplus, 0);
});

