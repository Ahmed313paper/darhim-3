import React, { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Download,
  Flame,
  Landmark,
  Plus,
  Printer,
  Receipt,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  AppSettings,
  CycleRecord,
  CycleWindowInfo,
  PinnedShortcut,
  SavingsPot,
  Transaction,
  TransactionType,
} from '../types/dirham';
import {
  COPY,
  getCategoryName,
  getShortcutLabel,
} from '../utils/i18n';
import {
  buildCycleCsvContent,
  computeCycleAnalytics,
  computeCycleComparison,
  convertSecondaryToPrimary,
  formatAmount,
  formatIsoDate,
  parseIsoDate,
  shouldShowEmergencyBridge,
} from '../utils/cycleEngine';
import { AmountInput } from './AmountInput';
import { CategoryIcon } from './CategoryIcon';
import { ConfirmModal, CustomModal } from './CustomModal';
import { DirhamIcon } from './BrandMarks';

export type SurplusChoice =
  | { mode: 'none' }
  | { mode: 'to_savings'; potId?: string; newPotName?: string }
  | { mode: 'merge' };

export interface NotifyOptions {
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

interface TodayTabProps {
  settings: AppSettings;
  activeCycle: CycleRecord | null;
  cycles: CycleRecord[];
  cycleInfo: CycleWindowInfo;
  transactions: Transaction[];
  savings: SavingsPot[];
  todayIso: string;
  onNavigateToSettings: () => void;
  onNavigateToSavings: () => void;
  onStartNewCycle: (choice: SurplusChoice) => CycleRecord | undefined;
  onReplenishFromCycle: (targetCycleId: string) => void;
  onDismissReplenishments: () => void;
  onEmergencyWithdraw: (potId: string, amount: number, remind: boolean) => void;
  onSaveTransaction: (
    tx: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }
  ) => Transaction | void;
  onDeleteTransaction: (id: string) => void;
  onLogSideBurn: (payload: {
    amount: number;
    reasonKey: string;
    reasonLabel: string;
    note: string;
    source: 'today' | 'savings';
    potId?: string;
    date: string;
  }) => void;
  onSweepDailySurplus: (payload: {
    amount: number;
    potId?: string;
    newPotName?: string;
  }) => void;
  onPayReservedBill: (billId: string) => void;
  onNotify: (msg: string, options?: NotifyOptions) => void;
  summaryOpen: boolean;
  onCloseSummary: () => void;
}

const SIDE_BURN_REASON_KEYS = [
  { key: 'emergency', categoryId: 'other' },
  { key: 'study', categoryId: 'study' },
  { key: 'outing', categoryId: 'food' },
  { key: 'maintenance', categoryId: 'other' },
  { key: 'other', categoryId: 'other' },
] as const;

export const TodayTab: React.FC<TodayTabProps> = ({
  settings,
  activeCycle,
  cycles,
  cycleInfo,
  transactions,
  savings,
  todayIso,
  onNavigateToSettings,
  onNavigateToSavings,
  onStartNewCycle,
  onReplenishFromCycle,
  onDismissReplenishments,
  onEmergencyWithdraw,
  onSaveTransaction,
  onDeleteTransaction,
  onLogSideBurn,
  onSweepDailySurplus,
  onPayReservedBill,
  onNotify,
  summaryOpen,
  onCloseSummary,
}) => {
  const t = COPY[settings.language];
  const td = t.today;
  const sv = t.savings;
  const uid = useId();
  const masked = settings.privacyHidden;

  const maskValue = (formatted: string) => (masked ? '•••••' : formatted);

  // Entry Modal State
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<TransactionType>('expense');
  const [entryAmount, setEntryAmount] = useState<number>(0);
  const [useSecondaryCurrency, setUseSecondaryCurrency] = useState<boolean>(false);
  const [entryCategoryId, setEntryCategoryId] = useState<string>(
    settings.categories[0]?.id || 'other'
  );
  const [entryNote, setEntryNote] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(todayIso);

  // Side Burn Modal State
  const [sideBurnOpen, setSideBurnOpen] = useState(false);
  const [burnAmount, setBurnAmount] = useState<number>(0);
  const [burnReasonKey, setBurnReasonKey] = useState<string>('emergency');
  const [burnNote, setBurnNote] = useState<string>('');
  const [burnSource, setBurnSource] = useState<'today' | 'savings'>('today');
  const [burnPotId, setBurnPotId] = useState<string>('');

  // Daily Surplus Sweep Modal State
  const [sweepOpen, setSweepOpen] = useState(false);
  const [sweepAmount, setSweepAmount] = useState<number>(0);
  const [sweepPotId, setSweepPotId] = useState<string>('');
  const [sweepNewPotName, setSweepNewPotName] = useState<string>('');

  // Reserved Cycle Bills Sheet State
  const [reservedSheetOpen, setReservedSheetOpen] = useState(false);

  // Custom Date Picker Modal
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  // Delete Confirm Modal
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Surplus Carryover Modal, Emergency Bridge Sheet & Replenishment Prompt
  const [carryoverOpen, setCarryoverOpen] = useState(false);
  const [carryoverPotId, setCarryoverPotId] = useState<string>('');
  const [carryoverNewPotName, setCarryoverNewPotName] = useState<string>('');
  const [replenishCycleId, setReplenishCycleId] = useState<string | null>(null);

  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgePotId, setBridgePotId] = useState<string>('');
  const [bridgeAmount, setBridgeAmount] = useState<number>(0);
  const [bridgeRemind, setBridgeRemind] = useState<boolean>(true);

  const cycleTransactions = useMemo(() => {
    if (!activeCycle) return [];
    return transactions.filter((tx) => tx.cycleId === activeCycle.id);
  }, [activeCycle, transactions]);

  const todayTransactions = useMemo(
    () => cycleTransactions.filter((tx) => tx.date === todayIso),
    [cycleTransactions, todayIso]
  );

  const earlierTransactions = useMemo(
    () => cycleTransactions.filter((tx) => tx.date !== todayIso),
    [cycleTransactions, todayIso]
  );

  const analytics = useMemo(
    () =>
      computeCycleAnalytics(
        activeCycle,
        transactions,
        settings.categories,
        cycleInfo.safeDailyLimit
      ),
    [activeCycle, transactions, settings.categories, cycleInfo.safeDailyLimit]
  );

  const cycleComparison = useMemo(
    () => computeCycleComparison(activeCycle, cycles, transactions),
    [activeCycle, cycles, transactions]
  );

  const handleExportCycleCsv = () => {
    if (!activeCycle) return;
    const csv = buildCycleCsvContent(
      activeCycle,
      transactions,
      settings.categories,
      settings.language,
      settings.currencySymbol
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dirham-cycle-${activeCycle.startDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(td.summaryCsvDone);
  };

  const handlePrintSummary = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const openNewEntry = (type: TransactionType) => {
    setEditingTxId(null);
    setEntryType(type);
    setEntryAmount(0);
    setUseSecondaryCurrency(false);
    setEntryCategoryId(settings.categories[0]?.id || 'other');
    setEntryNote('');
    setEntryDate(todayIso);
    setEntryModalOpen(true);
  };

  const openEditEntry = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setEntryType(tx.type);
    setEntryAmount(tx.amount);
    setUseSecondaryCurrency(false);
    setEntryCategoryId(tx.categoryId);
    setEntryNote(tx.note);
    setEntryDate(tx.date);
    setEntryModalOpen(true);
  };

  const openSideBurnModal = () => {
    setBurnAmount(0);
    setBurnReasonKey('emergency');
    setBurnNote('');
    setBurnSource('today');
    const firstFunded = savings.find((p) => p.balance > 0) || savings[0];
    setBurnPotId(firstFunded?.id || '');
    setSideBurnOpen(true);
  };

  const handleSubmitSideBurn = () => {
    if (!activeCycle) return;
    if (burnAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }
    if (burnSource === 'savings') {
      const pot = savings.find((p) => p.id === burnPotId);
      if (!pot || pot.balance <= 0) {
        onNotify(td.sideBurnNoPotsHint);
        return;
      }
      if (burnAmount > pot.balance) {
        onNotify(td.bridgeExceedsBalance);
        return;
      }
    }
    const reasonLabel =
      td.sideBurnReasons[burnReasonKey as keyof typeof td.sideBurnReasons] ||
      td.sideBurnReasons.other;
    onLogSideBurn({
      amount: Math.round(burnAmount),
      reasonKey: burnReasonKey,
      reasonLabel,
      note: burnNote.trim(),
      source: burnSource,
      potId: burnSource === 'savings' ? burnPotId : undefined,
      date: todayIso,
    });
    setSideBurnOpen(false);
    onNotify(td.loggedToast);
  };

  const openSweepModal = () => {
    setSweepAmount(cycleInfo.todaySurplus);
    setSweepPotId(savings[0]?.id || '');
    setSweepNewPotName('');
    setSweepOpen(true);
  };

  const handleSubmitSweep = () => {
    if (sweepAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }
    if (sweepAmount > cycleInfo.todaySurplus) {
      onNotify(td.dailySurplusExceeds);
      return;
    }
    const cleanNewName = sweepNewPotName.trim();
    if (!cleanNewName && !sweepPotId) {
      onNotify(sv.enterPotName);
      return;
    }
    onSweepDailySurplus({
      amount: Math.round(sweepAmount),
      potId: cleanNewName ? undefined : sweepPotId,
      newPotName: cleanNewName || undefined,
    });
    setSweepOpen(false);
    onNotify(td.dailySurplusDoneToast);
  };

  // Feature 2: 4-second instant Undo Toast for 1-Tap Shortcuts
  const handleShortcutTap = (sc: PinnedShortcut) => {
    if (!activeCycle) return;
    const label = getShortcutLabel(sc, settings.categories, settings.language);
    const created = onSaveTransaction({
      cycleId: activeCycle.id,
      type: 'expense',
      amount: sc.amount,
      categoryId: sc.categoryId,
      note: label,
      date: todayIso,
    });
    const createdId = created && 'id' in created ? created.id : undefined;
    onNotify(
      `${td.shortcutLoggedPrefix} ${label} • ${formatAmount(sc.amount)} ${settings.currencySymbol}`,
      createdId
        ? {
            durationMs: 4000,
            actionLabel: td.undoBtn,
            onAction: () => {
              onDeleteTransaction(createdId);
              onNotify(td.undoneToast);
            },
          }
        : undefined
    );
  };

  const handleSubmitEntry = () => {
    if (!activeCycle) return;
    if (entryAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }

    const finalAmount =
      useSecondaryCurrency && settings.secondaryCurrencyEnabled
        ? convertSecondaryToPrimary(entryAmount, settings.secondaryExchangeRate)
        : Math.round(entryAmount);

    if (finalAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }

    onSaveTransaction({
      id: editingTxId || undefined,
      cycleId: activeCycle.id,
      type: entryType,
      amount: finalAmount,
      originalAmount:
        useSecondaryCurrency && settings.secondaryCurrencyEnabled ? entryAmount : undefined,
      originalCurrency:
        useSecondaryCurrency && settings.secondaryCurrencyEnabled
          ? settings.secondaryCurrencySymbol
          : undefined,
      categoryId: entryType === 'income' ? 'other' : entryCategoryId,
      note: entryNote.trim(),
      date: entryDate,
    });

    setEntryModalOpen(false);
    onNotify(td.loggedToast);
  };

  const formatDisplayDate = (iso: string) => {
    if (iso === todayIso) return td.todayGroup;
    const d = parseIsoDate(iso);
    return new Intl.DateTimeFormat(settings.language === 'ar' ? 'ar-IQ' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(d);
  };

  const currentMonthDates = useMemo(() => {
    const today = parseIsoDate(todayIso);
    const y = today.getFullYear();
    const m = today.getMonth();
    const totalDays = new Date(y, m + 1, 0).getDate();
    return Array.from({ length: totalDays }, (_, i) => {
      const iso = formatIsoDate(new Date(y, m, i + 1));
      return { day: i + 1, iso };
    });
  }, [todayIso]);

  const yesterdayIso = useMemo(() => {
    const d = parseIsoDate(todayIso);
    d.setDate(d.getDate() - 1);
    return formatIsoDate(d);
  }, [todayIso]);

  // Empty / Unconfigured Launch State (Rule 2: Zero Fake Seed Data)
  if (!settings.isConfigured || !activeCycle) {
    return (
      <div className="py-4">
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 sm:p-8 flex flex-col items-center text-center space-y-5 max-w-xl mx-auto">
          <div className="rounded-2xl shadow-md overflow-hidden ring-1 ring-[#C87D3B]/30">
            <DirhamIcon size={64} />
          </div>
          <div className="space-y-2">
            <h2 className="mivra-display text-xl font-bold text-[var(--text-primary)]">
              {td.setupTitle}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-md">
              {td.setupBody}
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToSettings}
            className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#52270A] hover:bg-[#6A3410] active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-2.5 border border-[#C87D3B]/40 transition-all"
          >
            <SlidersHorizontal size={17} />
            <span>{td.setupCta}</span>
          </button>
        </section>
      </div>
    );
  }

  const finalizeNewCycleStart = (choice: SurplusChoice, fromCarryover = false) => {
    const newCycle = onStartNewCycle(choice);
    const hasReminders = (settings.pendingReplenishments?.length || 0) > 0;
    if (fromCarryover) {
      setCarryoverOpen(false);
      if (newCycle && hasReminders) {
        window.setTimeout(() => setReplenishCycleId(newCycle.id), 90);
      }
    } else if (newCycle && hasReminders) {
      setReplenishCycleId(newCycle.id);
    }
  };

  const triggerNewCycleFlow = (fromSummary = false) => {
    const launch = () => {
      if (cycleInfo.remainingBalance > 0) {
        setCarryoverPotId(savings[0]?.id || '');
        setCarryoverNewPotName('');
        setCarryoverOpen(true);
      } else {
        finalizeNewCycleStart({ mode: 'none' }, false);
      }
    };
    if (fromSummary) {
      onCloseSummary();
      window.setTimeout(launch, 90);
    } else {
      launch();
    }
  };

  const openBridgeSheet = () => {
    const firstFundedPot = savings.find((p) => p.balance > 0) || savings[0];
    setBridgePotId(firstFundedPot?.id || '');
    setBridgeAmount(0);
    setBridgeRemind(true);
    setBridgeOpen(true);
  };

  const handleConfirmCarryoverToSavings = () => {
    const cleanNewName = carryoverNewPotName.trim();
    if (cleanNewName) {
      finalizeNewCycleStart({ mode: 'to_savings', newPotName: cleanNewName }, true);
      return;
    }
    if (carryoverPotId) {
      finalizeNewCycleStart({ mode: 'to_savings', potId: carryoverPotId }, true);
      return;
    }
    onNotify(sv.enterPotName);
  };

  const handleConfirmBridgeTransfer = () => {
    const selectedPot = savings.find((p) => p.id === bridgePotId);
    if (!selectedPot || selectedPot.balance <= 0) {
      onNotify(td.bridgeNoFundsHint);
      return;
    }
    if (bridgeAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }
    if (bridgeAmount > selectedPot.balance) {
      onNotify(td.bridgeExceedsBalance);
      return;
    }
    onEmergencyWithdraw(selectedPot.id, Math.round(bridgeAmount), bridgeRemind);
    setBridgeOpen(false);
    onNotify(td.bridgeDoneToast);
  };

  const showEmergencyBridge = shouldShowEmergencyBridge(
    cycleInfo.remainingBalance,
    settings.allowanceAmount
  );
  const fundedPots = savings.filter((p) => p.balance > 0);
  const selectedBridgePot = savings.find((p) => p.id === bridgePotId) || null;
  const selectedBurnPot = savings.find((p) => p.id === burnPotId) || null;
  const pendingReplenishments = settings.pendingReplenishments || [];
  const reservedBills = settings.reservedBills || [];

  const endDayLabel =
    settings.scheduleMode === 'window'
      ? Math.max(settings.windowStartDay, settings.windowEndDay)
      : settings.fixedDay;

  const renderTransactionRow = (tx: Transaction, includeDate: boolean) => {
    const cat = settings.categories.find((c) => c.id === tx.categoryId);
    const isIncome = tx.type === 'income';
    const isBurn = Boolean(tx.isSideBurn);
    const potName = tx.sourcePotId
      ? savings.find((p) => p.id === tx.sourcePotId)?.name
      : undefined;

    return (
      <button
        key={tx.id}
        type="button"
        onClick={() => openEditEntry(tx)}
        className="w-full min-h-[62px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/60 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              isIncome
                ? 'bg-emerald-500/15 text-emerald-500'
                : isBurn
                ? 'bg-[#D48C46]/20 text-[#D48C46]'
                : 'bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)]'
            }`}
          >
            {isIncome ? (
              <ArrowDownLeft size={18} />
            ) : isBurn ? (
              <Flame size={18} />
            ) : (
              <CategoryIcon iconKey={cat?.icon || 'layers'} size={18} />
            )}
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {tx.note ||
                  (isIncome
                    ? td.incomeTag
                    : isBurn
                    ? tx.burnReason || td.sideBurnBadge
                    : getCategoryName(cat, settings.language))}
              </span>
              {isBurn && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#D48C46]/18 text-[#9A4D18] dark:text-[#F5B06B] text-[10px] font-bold whitespace-nowrap shrink-0">
                  <Flame size={10} />
                  <span>{td.sideBurnBadge}</span>
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--text-secondary)] truncate">
              {isIncome
                ? td.incomeTag
                : isBurn
                ? tx.absorbedBySavings && potName
                  ? `${td.sideBurnFromPotNote} ${potName}`
                  : tx.burnReason || td.sideBurnBadge
                : getCategoryName(cat, settings.language)}
              {tx.originalAmount && tx.originalCurrency
                ? ` · ${formatAmount(tx.originalAmount, 2)} ${tx.originalCurrency}`
                : ''}
              {includeDate ? ` · ${formatDisplayDate(tx.date)}` : ''}
            </div>
          </div>
        </div>

        <div className="text-end shrink-0">
          <div
            className={`mivra-mono text-sm font-bold flex items-center gap-1 justify-end ${
              isIncome
                ? 'text-emerald-500'
                : isBurn
                ? 'text-[#C67C3E] dark:text-[#F5B06B]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            <span dir="ltr">
              {isIncome ? '+' : '-'}
              {maskValue(formatAmount(tx.amount))}
            </span>
            <span>{settings.currencySymbol}</span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Smart Allowance Arrival Banner */}
      {cycleInfo.isArrivalWindowActive && (
        <section className="rounded-3xl bg-[#52270A] text-white p-4 sm:p-5 border border-[#D98A3C]/45 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="mivra-display text-sm sm:text-base font-bold">
              {td.arrivalTitle}
            </div>
            <p className="text-xs text-[#F5EAE0]/85">
              {settings.scheduleMode === 'fixed'
                ? td.arrivalSubtitleFixed
                : td.arrivalSubtitleWindow}
              {' · '}
              {td.arrivalActionHint}
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerNewCycleFlow(false)}
            className="min-h-[44px] px-4 rounded-2xl bg-[#D98A3C] hover:bg-[#C87D3B] text-[#140C07] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <CheckCircle2 size={16} />
            <span>{td.arrivalConfirm}</span>
          </button>
        </section>
      )}

      {/* Desktop 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Main Balance Card + 2-Row Actions + Shortcuts */}
        <div className="lg:col-span-5 space-y-4">
          {/* Main Balance & Safe Daily Limit Card */}
          <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text-secondary)]">
                  {td.remainingBalance}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    dir="ltr"
                    className={`mivra-mono text-3xl sm:text-4xl font-bold tracking-tight ${
                      cycleInfo.remainingBalance < 0
                        ? 'text-red-500'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {maskValue(formatAmount(cycleInfo.remainingBalance))}
                  </span>
                  <span className="text-sm font-bold text-[var(--mivra-copper-bright)]">
                    {settings.currencySymbol}
                  </span>
                </div>
              </div>

              <div className="text-end">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {td.daysLeft}
                </div>
                <div className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                  <span className="mivra-mono">{cycleInfo.remainingDays}</span> {td.dayUnit}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {td.cycleEndPrefix} {endDayLabel}
                </div>
              </div>
            </div>

            {/* Copper Progress Bar + Side Burns Sub-Row + Reserved Bills Indicator */}
            <div className="space-y-2">
              <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#9A4D18] to-[#D98A3C] transition-all duration-300"
                  style={{ width: `${Math.round(cycleInfo.progressRatio * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] gap-2">
                <span>
                  {td.spentThisMonth}:{' '}
                  <strong className="mivra-mono text-[var(--text-primary)]">
                    {maskValue(formatAmount(cycleInfo.totalSpent))} {settings.currencySymbol}
                  </strong>
                </span>
                <span>
                  {td.budgetLabel}:{' '}
                  <strong className="mivra-mono text-[var(--text-primary)]">
                    {maskValue(formatAmount(cycleInfo.totalBudget))} {settings.currencySymbol}
                  </strong>
                </span>
              </div>

              {/* Subtle Side Burns & Reserved Bills compact sub-row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    cycleInfo.sideBurnSpent > 0
                      ? 'text-[#9A4D18] dark:text-[#F5B06B]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Flame size={12} />
                  <span>{td.sideBurnIndicatorLabel}:</span>
                  <strong className="mivra-mono">
                    {maskValue(formatAmount(cycleInfo.sideBurnSpent))} {settings.currencySymbol}
                  </strong>
                </span>

                {cycleInfo.unpaidReservedTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setReservedSheetOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[11px] font-bold text-[var(--mivra-copper-bright)] hover:bg-[#C87D3B]/25 transition-colors"
                  >
                    <Receipt size={11} />
                    <span>
                      {td.reservedChipLabel}:{' '}
                      <span className="mivra-mono">
                        {maskValue(formatAmount(cycleInfo.unpaidReservedTotal))}{' '}
                        {settings.currencySymbol}
                      </span>
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Safe Daily Limit Highlight */}
            <div className="rounded-2xl bg-[#52270A]/12 dark:bg-[#52270A]/45 border border-[#C87D3B]/25 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text-secondary)]">
                  {td.safeDailyLimit}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {td.perDay}
                </div>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="mivra-mono text-xl font-bold text-[var(--mivra-copper-bright)]">
                  {maskValue(formatAmount(cycleInfo.safeDailyLimit))}
                </span>
                <span className="text-xs font-bold text-[var(--mivra-copper-bright)]">
                  {settings.currencySymbol}
                </span>
              </div>
            </div>

            {/* Feature 1: Daily Surplus Sweep Strip */}
            {cycleInfo.todaySurplus > 0 &&
              cycleInfo.remainingBalance > 0 &&
              cycleInfo.spendableRemaining > 0 && (
                <button
                  type="button"
                  onClick={openSweepModal}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#D48C46]/12 hover:bg-[#D48C46]/20 border border-[#D48C46]/35 flex items-center justify-between gap-2 text-start transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Landmark size={15} className="text-[var(--mivra-copper-bright)] shrink-0" />
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {td.dailySurplusStrip}{' '}
                      <strong className="mivra-mono text-[var(--mivra-copper-bright)]">
                        {maskValue(formatAmount(cycleInfo.todaySurplus))} {settings.currencySymbol}
                      </strong>{' '}
                      — {td.dailySurplusCta}
                    </span>
                  </div>
                  <ArrowUpRight size={15} className="text-[var(--mivra-copper-bright)] shrink-0" />
                </button>
              )}

            {/* Calm Emergency Withdrawal Bridge Pill */}
            {showEmergencyBridge && (
              <button
                type="button"
                onClick={openBridgeSheet}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#C87D3B]/40 bg-[#52270A]/10 dark:bg-[#C87D3B]/12 hover:border-[#C87D3B] text-xs sm:text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowDownLeft size={16} className="text-[var(--mivra-copper-bright)]" />
                <span>{td.withdrawFromSavingsBtn}</span>
              </button>
            )}
          </section>

          {/* Clean 2-Row Action Layout */}
          <div className="space-y-2.5">
            {/* Row 1 (Full Width): Primary Add Expense */}
            <button
              type="button"
              onClick={() => openNewEntry('expense')}
              className="w-full min-h-[52px] px-4 rounded-2xl bg-[#D48C46] hover:bg-[#C67C3E] active:scale-[0.98] text-[#140C07] font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <Plus size={18} strokeWidth={2.5} />
              <span>{td.addExpense}</span>
            </button>

            {/* Row 2 (2 Equal-Width Buttons): Side Burn & Extra Income */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={openSideBurnModal}
                className="min-h-[48px] px-3 rounded-2xl bg-[#FFF3E6] dark:bg-[#2A1308] hover:border-[#D48C46] border border-[#D48C46]/50 text-[#9A4D18] dark:text-[#F5B06B] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              >
                <Flame size={16} className="shrink-0" />
                <span className="truncate">{td.sideBurnBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => openNewEntry('income')}
                className="min-h-[48px] px-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-400 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowDownLeft size={16} className="shrink-0" />
                <span className="truncate">{td.addIncome}</span>
              </button>
            </div>
          </div>

          {/* 1-Tap Pinned Shortcuts Row */}
          {settings.pinnedShortcuts.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 px-1 text-xs font-semibold text-[var(--text-secondary)]">
                <Zap size={13} className="text-[var(--mivra-copper-bright)]" />
                <span>{td.pinnedShortcuts}</span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {settings.pinnedShortcuts.map((sc) => {
                  const cat = settings.categories.find((c) => c.id === sc.categoryId);
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => handleShortcutTap(sc)}
                      className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[var(--bg-surface)] hover:bg-[#52270A]/15 dark:hover:bg-[#C87D3B]/15 border border-[var(--border-subtle)] hover:border-[#C87D3B] active:scale-[0.97] flex items-center gap-2 shrink-0 transition-all"
                    >
                      <CategoryIcon
                        iconKey={cat?.icon || 'layers'}
                        size={15}
                        className="text-[var(--mivra-copper-bright)]"
                      />
                      <span className="text-xs font-bold text-[var(--text-primary)] whitespace-nowrap">
                        {getShortcutLabel(sc, settings.categories, settings.language)}
                      </span>
                      <span className="text-xs mivra-mono font-semibold text-[var(--mivra-copper-bright)] whitespace-nowrap">
                        {formatAmount(sc.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Today & Cycle Transactions */}
        <div className="lg:col-span-7 space-y-4">
          {cycleTransactions.length === 0 ? (
            <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {td.emptyTransactions}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {td.emptyTransactionsHint}
              </p>
            </section>
          ) : (
            <>
              {todayTransactions.length > 0 && (
                <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <h3 className="mivra-display text-sm font-bold text-[var(--text-primary)]">
                      {td.todayGroup}
                    </h3>
                    <span className="text-xs mivra-mono text-[var(--text-secondary)]">
                      {todayTransactions.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {todayTransactions.map((tx) => renderTransactionRow(tx, false))}
                  </div>
                </section>
              )}

              {earlierTransactions.length > 0 && (
                <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <h3 className="mivra-display text-sm font-bold text-[var(--text-primary)]">
                      {td.earlierGroup}
                    </h3>
                    <span className="text-xs mivra-mono text-[var(--text-secondary)]">
                      {earlierTransactions.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {earlierTransactions.map((tx) => renderTransactionRow(tx, true))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>

      {/* Fast Expense / Extra Income Bottom Sheet */}
      <CustomModal
        isOpen={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        title={
          editingTxId
            ? td.editTransaction
            : entryType === 'income'
            ? td.newIncome
            : td.newExpense
        }
        footer={
          <div className="flex items-center gap-2.5">
            {editingTxId && (
              <button
                type="button"
                onClick={() => setDeleteTargetId(editingTxId)}
                aria-label={td.delete}
                className="min-h-[48px] min-w-[48px] px-3.5 rounded-2xl bg-red-500/12 text-red-500 hover:bg-red-500/20 flex items-center justify-center transition-colors"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setEntryModalOpen(false)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmitEntry}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {td.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--bg-surface-alt)]">
            <button
              type="button"
              onClick={() => setEntryType('expense')}
              className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                entryType === 'expense'
                  ? 'bg-[#52270A] text-white shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <ArrowUpRight size={15} />
              <span>{td.addExpense}</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryType('income')}
              className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                entryType === 'income'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <ArrowDownLeft size={15} />
              <span>{td.addIncome}</span>
            </button>
          </div>

          <AmountInput
            label={td.amount}
            value={entryAmount}
            onChange={setEntryAmount}
            currencySymbol={
              useSecondaryCurrency && settings.secondaryCurrencyEnabled
                ? settings.secondaryCurrencySymbol
                : settings.currencySymbol
            }
            allowDecimal={useSecondaryCurrency && settings.secondaryCurrencyEnabled}
            autoFocus
          />

          {settings.secondaryCurrencyEnabled && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setUseSecondaryCurrency((v) => !v)}
                className="min-h-[36px] flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                <span
                  className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                    useSecondaryCurrency
                      ? 'bg-[#C87D3B] border-[#C87D3B] text-white'
                      : 'border-[var(--border-strong)]'
                  }`}
                >
                  {useSecondaryCurrency && '✓'}
                </span>
                <span>
                  {td.payInSecondary} ({settings.secondaryCurrencySymbol})
                </span>
              </button>
              {useSecondaryCurrency && entryAmount > 0 && (
                <span className="text-xs mivra-mono font-bold text-[var(--mivra-copper-bright)]">
                  ≈ {formatAmount(convertSecondaryToPrimary(entryAmount, settings.secondaryExchangeRate))}{' '}
                  {settings.currencySymbol}
                </span>
              )}
            </div>
          )}

          {entryType === 'expense' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                {td.category}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {settings.categories.map((cat) => {
                  const selected = entryCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setEntryCategoryId(cat.id)}
                      className={`min-h-[52px] px-2.5 py-2 rounded-2xl border flex flex-col items-center justify-center gap-1 text-center transition-colors ${
                        selected
                          ? 'bg-[#52270A] text-white border-[#C87D3B]'
                          : 'bg-[var(--bg-surface-alt)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[#C87D3B]/60'
                      }`}
                    >
                      <CategoryIcon iconKey={cat.icon} size={16} />
                      <span className="text-[11px] font-semibold truncate max-w-full">
                        {getCategoryName(cat, settings.language)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor={`note_${uid}`}
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {td.note}
              </label>
              <input
                id={`note_${uid}`}
                name={`dirham_note_${uid.replace(/:/g, '')}`}
                type="text"
                value={entryNote}
                onChange={(e) => setEntryNote(e.target.value)}
                placeholder={td.notePlaceholder}
                autoComplete="one-time-code"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-autocomplete="none"
                data-lpignore="true"
                data-form-type="other"
                className="w-full min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#C87D3B]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                {td.date}
              </span>
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className="w-full min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] flex items-center justify-between text-sm font-semibold text-[var(--text-primary)] hover:border-[#C87D3B] transition-colors"
              >
                <span>{formatDisplayDate(entryDate)}</span>
                <CalendarDays size={16} className="text-[var(--mivra-copper-bright)]" />
              </button>
            </div>
          </div>
        </div>
      </CustomModal>

      {/* Fast Side-Burn Entry Modal (Rule 3 + Rule 12) */}
      <CustomModal
        isOpen={sideBurnOpen}
        onClose={() => setSideBurnOpen(false)}
        title={td.sideBurnModalTitle}
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSideBurnOpen(false)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmitSideBurn}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#D48C46] hover:bg-[#C67C3E] text-[#140C07] text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Flame size={16} />
              <span>{td.save}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <AmountInput
            label={td.amount}
            value={burnAmount}
            onChange={setBurnAmount}
            currencySymbol={settings.currencySymbol}
            autoFocus
          />

          {/* 1-Tap Reason Chips */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {td.sideBurnReasonLabel}
            </span>
            <div className="flex flex-wrap gap-2">
              {SIDE_BURN_REASON_KEYS.map((item) => {
                const label =
                  td.sideBurnReasons[item.key as keyof typeof td.sideBurnReasons];
                const active = burnReasonKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setBurnReasonKey(item.key)}
                    className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#52270A] text-white border-[#D48C46]'
                        : 'bg-[var(--bg-surface-alt)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[#D48C46]/60'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Short Note (Rule 12 autofill-suppressed) */}
          <div className="space-y-1.5">
            <label
              htmlFor={`burn_note_${uid}`}
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {td.note}
            </label>
            <input
              id={`burn_note_${uid}`}
              name={`dirham_burnnote_${uid.replace(/:/g, '')}`}
              type="text"
              value={burnNote}
              onChange={(e) => setBurnNote(e.target.value)}
              placeholder={td.notePlaceholder}
              autoComplete="one-time-code"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-autocomplete="none"
              data-lpignore="true"
              data-form-type="other"
              className="w-full min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#C87D3B]"
            />
          </div>

          {/* Deduction Source Selector (2 Pills) */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {td.sideBurnSourceLabel}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBurnSource('today')}
                className={`min-h-[60px] p-3 rounded-2xl border text-start transition-colors ${
                  burnSource === 'today'
                    ? 'border-[#D48C46] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {td.sideBurnSourceToday}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  {td.sideBurnSourceTodayDesc}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBurnSource('savings');
                  if (!burnPotId && fundedPots[0]) {
                    setBurnPotId(fundedPots[0].id);
                  }
                }}
                className={`min-h-[60px] p-3 rounded-2xl border text-start transition-colors ${
                  burnSource === 'savings'
                    ? 'border-[#D48C46] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {td.sideBurnSourceSavings}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  {td.sideBurnSourceSavingsDesc}
                </div>
              </button>
            </div>

            {burnSource === 'savings' && (
              <div className="space-y-1.5 pt-1">
                {fundedPots.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] px-1">
                    {td.sideBurnNoPotsHint}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {savings.map((pot) => {
                      const disabled = pot.balance <= 0;
                      const selected = pot.id === burnPotId;
                      return (
                        <button
                          key={pot.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => setBurnPotId(pot.id)}
                          className={`w-full min-h-[46px] px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2 text-start transition-colors disabled:opacity-40 ${
                            selected
                              ? 'border-[#D48C46] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CategoryIcon
                              iconKey={pot.icon}
                              size={15}
                              className="text-[var(--mivra-copper-bright)] shrink-0"
                            />
                            <span className="text-xs font-semibold truncate text-[var(--text-primary)]">
                              {pot.name}
                            </span>
                          </div>
                          <span className="text-xs mivra-mono font-bold shrink-0 text-[var(--text-primary)]">
                            {maskValue(formatAmount(pot.balance))} {settings.currencySymbol}
                          </span>
                        </button>
                      );
                    })}
                    {selectedBurnPot && burnAmount > selectedBurnPot.balance && (
                      <p className="text-xs font-semibold text-red-500">
                        {td.bridgeExceedsBalance}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </CustomModal>

      {/* Feature 1: Daily Surplus Sweep Modal */}
      <CustomModal
        isOpen={sweepOpen}
        onClose={() => setSweepOpen(false)}
        title={td.dailySurplusModalTitle}
        subtitle={td.dailySurplusModalSubtitle}
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setSweepOpen(false)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmitSweep}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {td.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSweepAmount(cycleInfo.todaySurplus)}
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[#D48C46]/45 bg-[#52270A]/12 dark:bg-[#C87D3B]/15 hover:border-[#D48C46] text-xs font-bold text-[var(--text-primary)] flex items-center justify-between transition-colors"
          >
            <span>{td.dailySurplusAllBtn}</span>
            <span className="mivra-mono text-[var(--mivra-copper-bright)]">
              {maskValue(formatAmount(cycleInfo.todaySurplus))} {settings.currencySymbol}
            </span>
          </button>

          <AmountInput
            label={td.dailySurplusAvailableLabel}
            value={sweepAmount}
            onChange={setSweepAmount}
            currencySymbol={settings.currencySymbol}
            autoFocus
          />

          {sweepAmount > cycleInfo.todaySurplus && (
            <p className="text-xs font-semibold text-red-500">{td.dailySurplusExceeds}</p>
          )}

          {savings.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                {td.carryoverChoosePot}
              </span>
              <div className="space-y-1.5">
                {savings.map((pot) => {
                  const selected = sweepNewPotName.trim() === '' && sweepPotId === pot.id;
                  return (
                    <button
                      key={pot.id}
                      type="button"
                      onClick={() => {
                        setSweepPotId(pot.id);
                        setSweepNewPotName('');
                      }}
                      className={`w-full min-h-[46px] px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-3 text-start transition-colors ${
                        selected
                          ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CategoryIcon
                          iconKey={pot.icon}
                          size={15}
                          className="text-[var(--mivra-copper-bright)] shrink-0"
                        />
                        <span className="text-sm font-semibold truncate text-[var(--text-primary)]">
                          {pot.name}
                        </span>
                      </div>
                      <span className="text-xs mivra-mono font-bold shrink-0 text-[var(--text-secondary)]">
                        {maskValue(formatAmount(pot.balance))} {settings.currencySymbol}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={`sweep_new_pot_${uid}`}
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {savings.length > 0 ? td.carryoverCreatePotQuick : sv.potNameLabel}
            </label>
            <input
              id={`sweep_new_pot_${uid}`}
              name={`dirham_sweep_pot_${uid.replace(/:/g, '')}`}
              type="text"
              value={sweepNewPotName}
              onChange={(e) => setSweepNewPotName(e.target.value)}
              placeholder={td.carryoverPotNamePlaceholder}
              autoComplete="one-time-code"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-autocomplete="none"
              data-lpignore="true"
              data-form-type="other"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#C87D3B]"
            />
          </div>
        </div>
      </CustomModal>

      {/* Feature 4: Reserved Cycle Bills Quick-Pay Sheet */}
      <CustomModal
        isOpen={reservedSheetOpen}
        onClose={() => setReservedSheetOpen(false)}
        title={td.reservedSheetTitle}
        footer={
          <button
            type="button"
            onClick={() => setReservedSheetOpen(false)}
            className="w-full min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
          >
            {td.close}
          </button>
        }
      >
        <div className="space-y-2.5">
          {reservedBills.map((bill) => (
            <div
              key={bill.id}
              className="px-3.5 py-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {bill.title}
                </div>
                <div className="text-xs mivra-mono font-semibold text-[var(--mivra-copper-bright)]">
                  {maskValue(formatAmount(bill.amount))} {settings.currencySymbol}
                </div>
              </div>

              {bill.isPaid ? (
                <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold shrink-0">
                  {td.reservedPaidBadge}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onPayReservedBill(bill.id)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#52270A] hover:bg-[#6A3410] text-white text-xs font-bold border border-[#C87D3B]/40 shrink-0 transition-colors"
                >
                  {td.reservedConfirmPayBtn}
                </button>
              )}
            </div>
          ))}
        </div>
      </CustomModal>

      {/* Custom Date Picker Modal */}
      <CustomModal
        isOpen={datePickerOpen}
        onClose={() => setDatePickerOpen(false)}
        title={td.date}
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setEntryDate(todayIso);
                setDatePickerOpen(false);
              }}
              className={`min-h-[44px] rounded-2xl text-xs font-bold border ${
                entryDate === todayIso
                  ? 'bg-[#52270A] text-white border-[#C87D3B]'
                  : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)]'
              }`}
            >
              {td.todayGroup}
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryDate(yesterdayIso);
                setDatePickerOpen(false);
              }}
              className={`min-h-[44px] rounded-2xl text-xs font-bold border ${
                entryDate === yesterdayIso
                  ? 'bg-[#52270A] text-white border-[#C87D3B]'
                  : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)]'
              }`}
            >
              {settings.language === 'ar' ? 'أمس' : 'Yesterday'}
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {currentMonthDates.map((d) => (
              <button
                key={d.iso}
                type="button"
                onClick={() => {
                  setEntryDate(d.iso);
                  setDatePickerOpen(false);
                }}
                className={`min-h-[40px] rounded-xl text-xs font-bold mivra-mono transition-colors ${
                  entryDate === d.iso
                    ? 'bg-[#52270A] text-white ring-2 ring-[#C87D3B]'
                    : 'bg-[var(--bg-surface-alt)] text-[var(--text-primary)] hover:bg-[#52270A]/20'
                }`}
              >
                {d.day}
              </button>
            ))}
          </div>
        </div>
      </CustomModal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) {
            onDeleteTransaction(deleteTargetId);
            setEntryModalOpen(false);
          }
        }}
        title={td.deleteConfirmTitle}
        message={td.deleteConfirmBody}
        confirmLabel={td.delete}
        cancelLabel={td.cancel}
        destructive
      />

      {/* Feature 5: Quick Analytics Bottom Sheet (Top-Left Chart Icon) */}
      <CustomModal
        isOpen={summaryOpen}
        onClose={onCloseSummary}
        title={td.summaryTitle}
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => triggerNewCycleFlow(true)}
              className="flex-1 min-h-[46px] px-3 rounded-2xl border border-[#C87D3B]/45 bg-[#52270A]/12 dark:bg-[#C87D3B]/15 hover:border-[#C87D3B] text-[var(--text-primary)] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <CheckCircle2 size={16} className="text-[var(--mivra-copper-bright)]" />
              <span>{td.startNewCycleAction}</span>
            </button>
            <button
              type="button"
              onClick={onCloseSummary}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
            >
              {td.close}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Previous Cycle Comparison Banner */}
          {cycleComparison.hasPrevious && cycleComparison.diffPercent !== null && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)] font-medium">
                {td.summaryVsPrevPrefix}
              </span>
              <span
                className={`font-bold flex items-center gap-1 ${
                  cycleComparison.diffPercent < 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : cycleComparison.diffPercent > 0
                    ? 'text-[var(--mivra-copper-bright)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {cycleComparison.diffPercent < 0 ? (
                  <>
                    <TrendingDown size={14} />
                    <span>
                      {td.summaryLowerBy}{' '}
                      <span className="mivra-mono">{Math.abs(cycleComparison.diffPercent)}%</span>
                    </span>
                  </>
                ) : cycleComparison.diffPercent > 0 ? (
                  <>
                    <TrendingUp size={14} />
                    <span>
                      {td.summaryHigherBy}{' '}
                      <span className="mivra-mono">{cycleComparison.diffPercent}%</span>
                    </span>
                  </>
                ) : (
                  <span>{td.summarySameAsPrev}</span>
                )}
              </span>
            </div>
          )}

          {/* Compact Key Metrics */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                {td.summaryTotalBudget}
              </div>
              <div className="mt-1 mivra-mono text-sm font-bold text-[var(--text-primary)] truncate">
                {maskValue(formatAmount(cycleInfo.totalBudget))} {settings.currencySymbol}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                {td.summaryTotalSpent}
              </div>
              <div className="mt-1 mivra-mono text-sm font-bold text-[var(--mivra-copper-bright)] truncate">
                {maskValue(formatAmount(cycleInfo.totalSpent))} {settings.currencySymbol}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                {td.summaryRemaining}
              </div>
              <div className="mt-1 mivra-mono text-sm font-bold text-[var(--text-primary)] truncate">
                {maskValue(formatAmount(cycleInfo.remainingBalance))} {settings.currencySymbol}
              </div>
            </div>
          </div>

          {/* Insight 1: Normal Expenses vs. Side Burns */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] space-y-2.5">
            <h4 className="text-xs font-bold text-[var(--text-primary)]">
              {td.analyticsNormalVsBurnTitle}
            </h4>
            <div className="h-3 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden flex">
              {analytics.combinedSpent > 0 ? (
                <>
                  <div
                    className="h-full bg-[#8C7260] transition-all duration-300"
                    style={{ width: `${analytics.normalPercent}%` }}
                  />
                  <div
                    className="h-full bg-[#EA7B2D] transition-all duration-300"
                    style={{ width: `${analytics.sideBurnPercent}%` }}
                  />
                </>
              ) : (
                <div className="h-full w-full bg-[var(--border-subtle)]" />
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#8C7260] shrink-0" />
                  <span>{td.analyticsNormalLabel}</span>
                </span>
                <span className="mivra-mono font-bold text-[var(--text-primary)]">
                  {maskValue(formatAmount(analytics.normalSpent))} ({analytics.normalPercent}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#EA7B2D] shrink-0" />
                  <span>{td.analyticsBurnLabel}</span>
                </span>
                <span className="mivra-mono font-bold text-[#C67C3E] dark:text-[#F5B06B]">
                  {maskValue(formatAmount(analytics.sideBurnSpent))} ({analytics.sideBurnPercent}%)
                </span>
              </div>
            </div>
          </div>

          {/* Insight 2: Top 3 Spending Categories */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] space-y-2.5">
            <h4 className="text-xs font-bold text-[var(--text-primary)]">
              {td.summaryTop3Title}
            </h4>
            {analytics.top3Categories.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">{td.summaryNoSpending}</p>
            ) : (
              <div className="space-y-2.5">
                {analytics.top3Categories.map((row, idx) => (
                  <div key={row.catId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 font-semibold min-w-0">
                        <span className="mivra-mono text-[11px] font-bold text-[var(--mivra-copper-bright)]">
                          #{idx + 1}
                        </span>
                        <CategoryIcon
                          iconKey={row.category?.icon || 'layers'}
                          size={14}
                          className="text-[var(--mivra-copper-bright)] shrink-0"
                        />
                        <span className="truncate">
                          {getCategoryName(row.category, settings.language)}
                        </span>
                      </div>
                      <span className="mivra-mono font-bold shrink-0">
                        {maskValue(formatAmount(row.total))} {settings.currencySymbol} (
                        {Math.round(row.ratio * 100)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#9A4D18] to-[#D98A3C]"
                        style={{ width: `${Math.round(row.ratio * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Insight 3: Daily Spending Pace vs Safe Daily Limit */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[var(--text-primary)]">
                {td.analyticsPaceTitle}
              </h4>
              <span
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                  analytics.isWithinSafeLimit
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                }`}
              >
                {analytics.isWithinSafeLimit
                  ? td.analyticsWithinLimit
                  : td.analyticsOverLimit}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {td.analyticsPaceActual}
                </div>
                <div className="mivra-mono text-sm font-bold text-[var(--text-primary)] mt-0.5">
                  {maskValue(formatAmount(analytics.dailyAverageSpend))} {settings.currencySymbol}
                </div>
              </div>
              <div className="text-end">
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {td.analyticsPaceLimit}
                </div>
                <div className="mivra-mono text-sm font-bold text-[var(--mivra-copper-bright)] mt-0.5">
                  {maskValue(formatAmount(analytics.safeDailyLimit))} {settings.currencySymbol}
                </div>
              </div>
            </div>
          </div>

          {/* Report Export Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleExportCycleCsv}
              className="min-h-[44px] px-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] text-xs font-bold text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download size={15} className="text-[var(--mivra-copper-bright)]" />
              <span>{td.summaryExportCsv}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSummary}
              className="min-h-[44px] px-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] text-xs font-bold text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors"
            >
              <Printer size={15} className="text-[var(--mivra-copper-bright)]" />
              <span>{td.summaryPrintView}</span>
            </button>
          </div>
        </div>
      </CustomModal>

      {/* Surplus Carryover Modal */}
      <CustomModal
        isOpen={carryoverOpen}
        onClose={() => setCarryoverOpen(false)}
        title={td.carryoverTitle}
        footer={
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleConfirmCarryoverToSavings}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/45 flex items-center justify-center gap-2 transition-colors"
            >
              <span>{td.carryoverToSavingsCta}</span>
              <span className="px-2 py-0.5 rounded-lg bg-[#D98A3C] text-[#140C07] text-[10px] font-bold">
                {td.carryoverRecommended}
              </span>
            </button>
            <button
              type="button"
              onClick={() => finalizeNewCycleStart({ mode: 'merge' }, true)}
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] text-[var(--text-primary)] text-xs sm:text-sm font-semibold transition-colors"
            >
              {td.carryoverMergeCta}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#52270A] text-white p-4 border border-[#C87D3B]/35 space-y-1">
            <p className="text-xs text-[#F5EAE0]/80">{td.carryoverBody}</p>
            <div className="flex items-baseline gap-1.5">
              <span dir="ltr" className="mivra-mono text-2xl font-bold">
                {maskValue(formatAmount(cycleInfo.remainingBalance))}
              </span>
              <span className="text-xs font-bold text-[#D98A3C]">
                {settings.currencySymbol}
              </span>
            </div>
          </div>

          {savings.length > 0 && (
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                {td.carryoverChoosePot}
              </span>
              <div className="space-y-1.5">
                {savings.map((pot) => {
                  const selected =
                    carryoverNewPotName.trim() === '' && carryoverPotId === pot.id;
                  return (
                    <button
                      key={pot.id}
                      type="button"
                      onClick={() => {
                        setCarryoverPotId(pot.id);
                        setCarryoverNewPotName('');
                      }}
                      className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-start transition-colors ${
                        selected
                          ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryIcon
                          iconKey={pot.icon}
                          size={16}
                          className="text-[var(--mivra-copper-bright)] shrink-0"
                        />
                        <span className="text-sm font-semibold truncate text-[var(--text-primary)]">
                          {pot.name}
                        </span>
                      </div>
                      <span className="text-xs mivra-mono font-bold text-[var(--text-secondary)] shrink-0">
                        {maskValue(formatAmount(pot.balance))} {settings.currencySymbol}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={`carryover_new_pot_${uid}`}
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {savings.length > 0 ? td.carryoverCreatePotQuick : sv.potNameLabel}
            </label>
            <input
              id={`carryover_new_pot_${uid}`}
              name={`dirham_carryover_pot_${uid.replace(/:/g, '')}`}
              type="text"
              value={carryoverNewPotName}
              onChange={(e) => setCarryoverNewPotName(e.target.value)}
              placeholder={td.carryoverPotNamePlaceholder}
              autoComplete="one-time-code"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-autocomplete="none"
              data-lpignore="true"
              data-form-type="other"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#C87D3B]"
            />
          </div>
        </div>
      </CustomModal>

      {/* Emergency Withdrawal Bridge Modal */}
      <CustomModal
        isOpen={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        title={td.bridgeTitle}
        subtitle={td.bridgeSubtitle}
        footer={
          fundedPots.length === 0 ? (
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setBridgeOpen(false)}
                className="flex-1 min-h-[46px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
              >
                {td.close}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBridgeOpen(false);
                  onNavigateToSavings();
                }}
                className="flex-1 min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold border border-[#C87D3B]/40"
              >
                {td.bridgeGoToSavings}
              </button>
            </div>
          ) : (
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setBridgeOpen(false)}
                className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
              >
                {td.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmBridgeTransfer}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
              >
                {td.bridgeConfirmCta}
              </button>
            </div>
          )
        }
      >
        {fundedPots.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-3">
            {td.bridgeNoFundsHint}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                {td.bridgeSelectPot}
              </span>
              <div className="space-y-1.5">
                {savings.map((pot) => {
                  const disabled = pot.balance <= 0;
                  const selected = pot.id === bridgePotId;
                  return (
                    <button
                      key={pot.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setBridgePotId(pot.id)}
                      className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-start transition-colors disabled:opacity-40 ${
                        selected
                          ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryIcon
                          iconKey={pot.icon}
                          size={16}
                          className="text-[var(--mivra-copper-bright)] shrink-0"
                        />
                        <span className="text-sm font-semibold truncate text-[var(--text-primary)]">
                          {pot.name}
                        </span>
                      </div>
                      <span className="text-xs mivra-mono font-bold shrink-0 text-[var(--text-primary)]">
                        {maskValue(formatAmount(pot.balance))} {settings.currencySymbol}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AmountInput
              label={td.amount}
              value={bridgeAmount}
              onChange={setBridgeAmount}
              currencySymbol={settings.currencySymbol}
              autoFocus
            />

            {selectedBridgePot && bridgeAmount > selectedBridgePot.balance && (
              <p className="text-xs font-semibold text-red-500">
                {td.bridgeExceedsBalance}
              </p>
            )}

            <button
              type="button"
              onClick={() => setBridgeRemind((v) => !v)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-start"
            >
              <span className="text-xs font-medium text-[var(--text-primary)]">
                {td.bridgeReminderToggle}
              </span>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  bridgeRemind
                    ? 'bg-[#C87D3B] justify-end'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-strong)] justify-start'
                }`}
              >
                <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>
        )}
      </CustomModal>

      {/* Replenishment Reminder Modal */}
      <CustomModal
        isOpen={replenishCycleId !== null && pendingReplenishments.length > 0}
        onClose={() => {
          setReplenishCycleId(null);
          onDismissReplenishments();
        }}
        title={td.replenishTitle}
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                setReplenishCycleId(null);
                onDismissReplenishments();
              }}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.replenishSkipCta}
            </button>
            <button
              type="button"
              onClick={() => {
                if (replenishCycleId) {
                  onReplenishFromCycle(replenishCycleId);
                }
                setReplenishCycleId(null);
              }}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {td.replenishNowCta}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {td.replenishBody}
          </p>
          <div className="space-y-2">
            {pendingReplenishments.map((rem) => (
              <div
                key={rem.id}
                className="px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
              >
                <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                  {rem.potName}
                </span>
                <span className="mivra-mono text-sm font-bold text-[var(--mivra-copper-bright)] shrink-0">
                  {maskValue(formatAmount(rem.amount))} {settings.currencySymbol}
                </span>
              </div>
            ))}
          </div>
        </div>
      </CustomModal>

      {/* Print-Only Summary Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="dirham-print-summary" dir={settings.language === 'ar' ? 'rtl' : 'ltr'}>
            <div style={{ borderBottom: '2px solid #52270A', paddingBottom: '12px', marginBottom: '16px' }}>
              <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>
                {t.appName} — {td.summaryTitle}
              </h1>
              <p style={{ fontSize: '12px', color: '#555', margin: '4px 0 0' }}>
                {activeCycle.startDate} · {t.versionBadge}
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
              <div style={{ border: '1px solid #ddd', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: '#555' }}>{td.summaryTotalBudget}</div>
                <div style={{ fontSize: '15px', fontWeight: 700 }}>
                  {formatAmount(cycleInfo.totalBudget)} {settings.currencySymbol}
                </div>
              </div>
              <div style={{ border: '1px solid #ddd', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: '#555' }}>{td.summaryTotalSpent}</div>
                <div style={{ fontSize: '15px', fontWeight: 700 }}>
                  {formatAmount(cycleInfo.totalSpent)} {settings.currencySymbol}
                </div>
              </div>
              <div style={{ border: '1px solid #ddd', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: '#555' }}>{td.summaryRemaining}</div>
                <div style={{ fontSize: '15px', fontWeight: 700 }}>
                  {formatAmount(cycleInfo.remainingBalance)} {settings.currencySymbol}
                </div>
              </div>
              <div style={{ border: '1px solid #ddd', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: '#555' }}>{td.summaryDailyAvg}</div>
                <div style={{ fontSize: '15px', fontWeight: 700 }}>
                  {formatAmount(analytics.dailyAverageSpend)} {settings.currencySymbol}
                </div>
              </div>
            </div>
            {analytics.top3Categories.length > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <h2 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>
                  {td.summaryTop3Title}
                </h2>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <tbody>
                    {analytics.top3Categories.map((row, idx) => (
                      <tr key={row.catId} style={{ borderBottom: '1px solid #eee' }}>
                        <td style={{ padding: '6px 0' }}>
                          #{idx + 1} {getCategoryName(row.category, settings.language)}
                        </td>
                        <td style={{ padding: '6px 0', textAlign: 'end', fontWeight: 700 }}>
                          {formatAmount(row.total)} {settings.currencySymbol} ({Math.round(row.ratio * 100)}%)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {cycleTransactions.length > 0 && (
              <div>
                <h2 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>
                  {td.earlierGroup}
                </h2>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <tbody>
                    {cycleTransactions.map((tx) => {
                      const cat = settings.categories.find((c) => c.id === tx.categoryId);
                      return (
                        <tr key={tx.id} style={{ borderBottom: '1px solid #eee' }}>
                          <td style={{ padding: '5px 0' }}>{tx.date}</td>
                          <td style={{ padding: '5px 0' }}>
                            {tx.note ||
                              (tx.type === 'income'
                                ? td.incomeTag
                                : getCategoryName(cat, settings.language))}
                          </td>
                          <td style={{ padding: '5px 0', textAlign: 'end', fontWeight: 700 }}>
                            {tx.type === 'income' ? '+' : '-'}
                            {formatAmount(tx.amount)} {settings.currencySymbol}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
