import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  Eye,
  EyeOff,
  HandCoins,
  Landmark,
  Settings,
  Wallet,
} from 'lucide-react';
import {
  AppSettings,
  CycleRecord,
  DebtPayment,
  DebtRecord,
  DebtRoutingTarget,
  DebtType,
  ReplenishmentReminder,
  SavingsEntry,
  SavingsEntryKind,
  SavingsPot,
  TabId,
  Transaction,
} from './types/dirham';
import { COPY } from './utils/i18n';
import {
  computeCycleWindowInfo,
  determineInitialPeriodKey,
  formatIsoDate,
  getThemeColorHex,
  normalizeThemeMode,
} from './utils/cycleEngine';
import {
  createDefaultSettings,
  deleteDebtFromDb,
  deleteSavingsPotFromDb,
  deleteTransactionFromDb,
  exportAllDataToJson,
  importAllDataFromJson,
  loadAllData,
  resetAllDataInDb,
  saveCycleToDb,
  saveDebtToDb,
  saveSavingsPotToDb,
  saveSettingsToDb,
  saveTransactionToDb,
} from './utils/db';
import { DIRHAM_APP_VERSION, useInstallDetector } from './hooks/useInstallDetector';
import { DirhamIconAnimated } from './components/BrandMarks';
import { SmartDownloadModal } from './components/SmartDownloadModal';
import { NotifyOptions, SurplusChoice, TodayTab } from './components/TodayTab';
import { SavingsTab } from './components/SavingsTab';
import { DebtsTab } from './components/DebtsTab';
import { SettingsTab } from './components/SettingsTab';

interface ToastState {
  msg: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function App() {
  useEffect(() => {
    const suppressAutofill = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
        el.setAttribute('autocomplete', 'one-time-code');
        el.setAttribute('autocorrect', 'off');
        el.setAttribute('autocapitalize', 'off');
        el.setAttribute('spellcheck', 'false');
        el.setAttribute('name', 'dirham_' + Math.random().toString(36).slice(2, 7));
      }
    };
    document.addEventListener('focusin', suppressAutofill);
    return () => document.removeEventListener('focusin', suppressAutofill);
  }, []);

  const [hydrated, setHydrated] = useState(false);
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('autostart') !== '1';
    } catch {
      return true;
    }
  });
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [settings, setSettings] = useState<AppSettings>(() => {
    const base = createDefaultSettings();
    try {
      const cachedTheme = window.localStorage.getItem('dirham_theme');
      if (cachedTheme) {
        return { ...base, theme: normalizeThemeMode(cachedTheme) };
      }
    } catch {
      // Ignore storage access errors
    }
    return base;
  });
  const [cycles, setCycles] = useState<CycleRecord[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [savings, setSavings] = useState<SavingsPot[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [focusAllowanceSignal, setFocusAllowanceSignal] = useState(0);
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const { isInstalledApp } = useInstallDetector();

  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const t = COPY[settings.language];

  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => {
      setShowSplash(false);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  const notify = useCallback((msg: string, options?: NotifyOptions) => {
    setToastState({
      msg,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const duration = options?.durationMs ?? 2600;
    toastTimerRef.current = window.setTimeout(() => {
      setToastState(null);
    }, duration);
  }, []);

  // Load from IndexedDB on mount
  useEffect(() => {
    let alive = true;
    loadAllData()
      .then((data) => {
        if (!alive) return;
        setSettings(data.settings);
        setCycles(data.cycles);
        setTransactions(data.transactions);
        setSavings(data.savings);
        setDebts(data.debts);
        setHydrated(true);
      })
      .catch(() => {
        if (alive) setHydrated(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Sync HTML dir, lang, theme classes (espresso / oled / light), localStorage, and theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    const theme = normalizeThemeMode(settings.theme);
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    const isDark = theme === 'espresso' || theme === 'oled';
    root.classList.toggle('dark', isDark);
    root.classList.toggle('theme-oled', theme === 'oled');
    root.setAttribute('data-theme', theme);

    try {
      window.localStorage.setItem('dirham_theme', theme);
    } catch {
      // Ignore storage access errors
    }

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', getThemeColorHex(theme));
    }
  }, [settings.language, settings.theme]);

  const activeCycle = cycles.length > 0 ? cycles[0] : null;

  const cycleInfo = useMemo(
    () => computeCycleWindowInfo(settings, activeCycle, transactions, todayIso),
    [settings, activeCycle, transactions, todayIso]
  );

  const handleUpdateSettings = useCallback(
    (next: AppSettings, options?: { markConfigured?: boolean }) => {
      setSettings(next);
      void saveSettingsToDb(next);

      if (options?.markConfigured && next.isConfigured && next.allowanceAmount > 0) {
        setCycles((prevCycles) => {
          if (prevCycles.length === 0) {
            const initialCycle: CycleRecord = {
              id: `cycle_${Date.now()}`,
              startDate: todayIso,
              periodKey: determineInitialPeriodKey(next, todayIso),
              startingAmount: next.allowanceAmount,
              currencySymbol: next.currencySymbol,
              confirmedAt: new Date().toISOString(),
            };
            void saveCycleToDb(initialCycle);
            return [initialCycle];
          }
          return prevCycles;
        });
      }
    },
    [todayIso]
  );

  const handleSaveTransaction = useCallback(
    (payload: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }): Transaction | void => {
      if (payload.id) {
        setTransactions((prev) => {
          const updatedList = prev.map((item) => {
            if (item.id !== payload.id) return item;
            const updated: Transaction = {
              ...item,
              type: payload.type,
              amount: payload.amount,
              originalAmount: payload.originalAmount,
              originalCurrency: payload.originalCurrency,
              categoryId: payload.categoryId,
              note: payload.note,
              date: payload.date,
              isSideBurn: payload.isSideBurn ?? item.isSideBurn,
              burnReason: payload.burnReason ?? item.burnReason,
              absorbedBySavings: payload.absorbedBySavings ?? item.absorbedBySavings,
              isSurplusSweep: payload.isSurplusSweep ?? item.isSurplusSweep,
              reservedBillId: payload.reservedBillId ?? item.reservedBillId,
            };
            void saveTransactionToDb(updated);
            return updated;
          });
          updatedList.sort((a, b) => {
            const dc = b.date.localeCompare(a.date);
            return dc !== 0 ? dc : b.createdAt.localeCompare(a.createdAt);
          });
          return updatedList;
        });
        return;
      }

      const created: Transaction = {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        cycleId: payload.cycleId,
        type: payload.type,
        amount: payload.amount,
        originalAmount: payload.originalAmount,
        originalCurrency: payload.originalCurrency,
        categoryId: payload.categoryId,
        note: payload.note,
        date: payload.date,
        createdAt: new Date().toISOString(),
        sourcePotId: payload.sourcePotId,
        isSideBurn: payload.isSideBurn,
        burnReason: payload.burnReason,
        absorbedBySavings: payload.absorbedBySavings,
        isSurplusSweep: payload.isSurplusSweep,
        reservedBillId: payload.reservedBillId,
      };
      void saveTransactionToDb(created);
      setTransactions((prev) => {
        const nextList = [created, ...prev];
        nextList.sort((a, b) => {
          const dc = b.date.localeCompare(a.date);
          return dc !== 0 ? dc : b.createdAt.localeCompare(a.createdAt);
        });
        return nextList;
      });
      return created;
    },
    []
  );

  const handleDeleteTransaction = useCallback(
    (id: string) => {
      const targetTx = transactions.find((tx) => tx.id === id);
      setTransactions((prev) => prev.filter((item) => item.id !== id));
      void deleteTransactionFromDb(id);

      if (targetTx?.absorbedBySavings && targetTx.sourcePotId) {
        const nowIso = new Date().toISOString();
        setSavings((prev) =>
          prev.map((pot) => {
            if (pot.id !== targetTx.sourcePotId) return pot;
            const reversalEntry: SavingsEntry = {
              id: `se_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: 'deposit',
              kind: 'manual',
              amount: targetTx.amount,
              note: targetTx.note || t.today.sideBurnBadge,
              date: todayIso,
              createdAt: nowIso,
            };
            const updated: SavingsPot = {
              ...pot,
              balance: pot.balance + targetTx.amount,
              entries: [reversalEntry, ...pot.entries],
              updatedAt: nowIso,
            };
            void saveSavingsPotToDb(updated);
            return updated;
          })
        );
      }
    },
    [t.today.sideBurnBadge, todayIso, transactions]
  );

  // Savings Pots Handlers
  const handleSavePot = useCallback(
    (payload: Omit<SavingsPot, 'id' | 'createdAt' | 'updatedAt' | 'entries'> & { id?: string }) => {
      const nowIso = new Date().toISOString();
      setSavings((prev) => {
        if (payload.id) {
          return prev.map((pot) => {
            if (pot.id !== payload.id) return pot;
            const updated: SavingsPot = {
              ...pot,
              name: payload.name,
              targetAmount: payload.targetAmount,
              icon: payload.icon,
              accent: payload.accent,
              updatedAt: nowIso,
            };
            void saveSavingsPotToDb(updated);
            return updated;
          });
        }
        const created: SavingsPot = {
          id: `pot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: payload.name,
          targetAmount: payload.targetAmount,
          balance: payload.balance || 0,
          icon: payload.icon,
          accent: payload.accent,
          entries: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        void saveSavingsPotToDb(created);
        return [...prev, created];
      });
    },
    []
  );

  const handleDeletePot = useCallback(
    (potId: string) => {
      setSavings((prev) => prev.filter((p) => p.id !== potId));
      void deleteSavingsPotFromDb(potId);
      if (settings.pendingReplenishments?.some((r) => r.potId === potId)) {
        const nextSettings: AppSettings = {
          ...settings,
          pendingReplenishments: settings.pendingReplenishments.filter(
            (r) => r.potId !== potId
          ),
        };
        setSettings(nextSettings);
        void saveSettingsToDb(nextSettings);
      }
    },
    [settings]
  );

  const handleDepositPot = useCallback(
    (potId: string, amount: number, note: string, kind: SavingsEntryKind = 'manual') => {
      const nowIso = new Date().toISOString();
      const entry: SavingsEntry = {
        id: `se_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'deposit',
        kind,
        amount,
        note: note || t.savings.manualDepositDefaultNote,
        date: todayIso,
        createdAt: nowIso,
      };
      setSavings((prev) =>
        prev.map((pot) => {
          if (pot.id !== potId) return pot;
          const updated: SavingsPot = {
            ...pot,
            balance: pot.balance + amount,
            entries: [entry, ...pot.entries],
            updatedAt: nowIso,
          };
          void saveSavingsPotToDb(updated);
          return updated;
        })
      );
    },
    [t.savings.manualDepositDefaultNote, todayIso]
  );

  const handleWithdrawPot = useCallback(
    (
      potId: string,
      amount: number,
      note: string,
      options: { transferToToday: boolean; remindReplenish: boolean }
    ) => {
      const targetPot = savings.find((p) => p.id === potId);
      if (!targetPot || amount <= 0 || amount > targetPot.balance) return;

      const nowIso = new Date().toISOString();
      const entryNote =
        note ||
        (options.transferToToday
          ? t.savings.bridgeWithdrawDefaultNote
          : t.savings.manualWithdrawDefaultNote);

      const entry: SavingsEntry = {
        id: `se_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'withdraw',
        kind: options.transferToToday ? 'emergency_to_today' : 'manual',
        amount,
        note: entryNote,
        date: todayIso,
        createdAt: nowIso,
      };

      const updatedPot: SavingsPot = {
        ...targetPot,
        balance: targetPot.balance - amount,
        entries: [entry, ...targetPot.entries],
        updatedAt: nowIso,
      };

      setSavings((prev) => prev.map((p) => (p.id === potId ? updatedPot : p)));
      void saveSavingsPotToDb(updatedPot);

      if (options.transferToToday && activeCycle) {
        handleSaveTransaction({
          cycleId: activeCycle.id,
          type: 'income',
          amount,
          categoryId: 'other',
          note: `${t.today.bridgeFromNotePrefix} ${targetPot.name}${note ? ` · ${note}` : ''}`,
          date: todayIso,
          sourcePotId: targetPot.id,
        });

        if (options.remindReplenish) {
          const reminder: ReplenishmentReminder = {
            id: `rep_${Date.now()}`,
            potId: targetPot.id,
            potName: targetPot.name,
            amount,
            createdAt: nowIso,
          };
          const nextSettings: AppSettings = {
            ...settings,
            pendingReplenishments: [...(settings.pendingReplenishments || []), reminder],
          };
          setSettings(nextSettings);
          void saveSettingsToDb(nextSettings);
        }
      }
    },
    [
      activeCycle,
      handleSaveTransaction,
      savings,
      settings,
      t.savings.bridgeWithdrawDefaultNote,
      t.savings.manualWithdrawDefaultNote,
      t.today.bridgeFromNotePrefix,
      todayIso,
    ]
  );

  const handleLogSideBurn = useCallback(
    (payload: {
      amount: number;
      reasonKey: string;
      reasonLabel: string;
      note: string;
      source: 'today' | 'savings';
      potId?: string;
      date: string;
    }) => {
      if (!activeCycle || payload.amount <= 0) return;

      const categoryId =
        payload.reasonKey === 'study'
          ? 'study'
          : payload.reasonKey === 'maintenance'
          ? 'bills'
          : 'other';

      const combinedNote = payload.note.trim()
        ? `${payload.reasonLabel} · ${payload.note.trim()}`
        : payload.reasonLabel;

      if (payload.source === 'savings' && payload.potId) {
        const targetPot = savings.find((p) => p.id === payload.potId);
        if (!targetPot || payload.amount > targetPot.balance) return;

        const nowIso = new Date().toISOString();
        const entry: SavingsEntry = {
          id: `se_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'withdraw',
          kind: 'side_burn_pot',
          amount: payload.amount,
          note: `${t.today.sideBurnBadge}: ${combinedNote}`,
          date: payload.date,
          createdAt: nowIso,
        };
        const updatedPot: SavingsPot = {
          ...targetPot,
          balance: targetPot.balance - payload.amount,
          entries: [entry, ...targetPot.entries],
          updatedAt: nowIso,
        };
        setSavings((prev) => prev.map((p) => (p.id === targetPot.id ? updatedPot : p)));
        void saveSavingsPotToDb(updatedPot);

        handleSaveTransaction({
          cycleId: activeCycle.id,
          type: 'expense',
          amount: payload.amount,
          categoryId,
          note: `${t.today.sideBurnFromPotNote} ${targetPot.name} · ${combinedNote}`,
          date: payload.date,
          sourcePotId: targetPot.id,
          isSideBurn: true,
          burnReason: payload.reasonLabel,
          absorbedBySavings: true,
        });
        return;
      }

      handleSaveTransaction({
        cycleId: activeCycle.id,
        type: 'expense',
        amount: payload.amount,
        categoryId,
        note: combinedNote,
        date: payload.date,
        isSideBurn: true,
        burnReason: payload.reasonLabel,
        absorbedBySavings: false,
      });
    },
    [
      activeCycle,
      handleSaveTransaction,
      savings,
      t.today.sideBurnBadge,
      t.today.sideBurnFromPotNote,
    ]
  );

  const handleSweepDailySurplus = useCallback(
    (payload: { amount: number; potId?: string; newPotName?: string }) => {
      if (!activeCycle || payload.amount <= 0) return;
      const nowIso = new Date().toISOString();
      let resolvedPotId = payload.potId || '';
      let resolvedPotName = '';

      if (payload.newPotName && payload.newPotName.trim()) {
        resolvedPotName = payload.newPotName.trim();
        resolvedPotId = `pot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newPot: SavingsPot = {
          id: resolvedPotId,
          name: resolvedPotName,
          balance: payload.amount,
          icon: 'shield',
          accent: 'copper',
          entries: [
            {
              id: `se_${Date.now()}`,
              type: 'deposit',
              kind: 'daily_surplus_sweep',
              amount: payload.amount,
              note: t.today.dailySurplusPotNote,
              date: todayIso,
              createdAt: nowIso,
            },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setSavings((prev) => [...prev, newPot]);
        void saveSavingsPotToDb(newPot);
      } else if (payload.potId) {
        const existing = savings.find((p) => p.id === payload.potId);
        if (!existing) return;
        resolvedPotName = existing.name;
        handleDepositPot(
          payload.potId,
          payload.amount,
          t.today.dailySurplusPotNote,
          'daily_surplus_sweep'
        );
      } else {
        return;
      }

      handleSaveTransaction({
        cycleId: activeCycle.id,
        type: 'expense',
        amount: payload.amount,
        categoryId: 'other',
        note: `${t.today.dailySurplusTxNote} ${resolvedPotName}`,
        date: todayIso,
        sourcePotId: resolvedPotId,
        isSurplusSweep: true,
      });
    },
    [
      activeCycle,
      handleDepositPot,
      handleSaveTransaction,
      savings,
      t.today.dailySurplusPotNote,
      t.today.dailySurplusTxNote,
      todayIso,
    ]
  );

  const handlePayReservedBill = useCallback(
    (billId: string) => {
      if (!activeCycle) return;
      const bills = settings.reservedBills || [];
      const target = bills.find((b) => b.id === billId);
      if (!target || target.isPaid) return;

      const nextSettings: AppSettings = {
        ...settings,
        reservedBills: bills.map((b) =>
          b.id === billId ? { ...b, isPaid: true } : b
        ),
      };
      setSettings(nextSettings);
      void saveSettingsToDb(nextSettings);

      handleSaveTransaction({
        cycleId: activeCycle.id,
        type: 'expense',
        amount: target.amount,
        categoryId: 'bills',
        note: target.title,
        date: todayIso,
        reservedBillId: target.id,
      });
      notify(t.today.reservedPaidToast);
    },
    [activeCycle, handleSaveTransaction, notify, settings, t.today.reservedPaidToast, todayIso]
  );

  const handleStartNewCycle = useCallback(
    (choice: SurplusChoice) => {
      const nowIso = new Date().toISOString();
      const leftover = cycleInfo.remainingBalance;

      const newCycle: CycleRecord = {
        id: `cycle_${Date.now()}`,
        startDate: todayIso,
        periodKey: cycleInfo.arrivalPeriodKey,
        startingAmount: settings.allowanceAmount,
        currencySymbol: settings.currencySymbol,
        confirmedAt: nowIso,
      };

      setCycles((prev) => [newCycle, ...prev]);
      void saveCycleToDb(newCycle);

      if ((settings.reservedBills || []).some((b) => b.isPaid)) {
        const resetBillsSettings: AppSettings = {
          ...settings,
          reservedBills: (settings.reservedBills || []).map((b) => ({
            ...b,
            isPaid: false,
          })),
        };
        setSettings(resetBillsSettings);
        void saveSettingsToDb(resetBillsSettings);
      }

      if (leftover > 0 && choice.mode === 'to_savings') {
        if (choice.newPotName && choice.newPotName.trim()) {
          const newPotId = `pot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const newPot: SavingsPot = {
            id: newPotId,
            name: choice.newPotName.trim(),
            balance: leftover,
            icon: 'shield',
            accent: 'copper',
            entries: [
              {
                id: `se_${Date.now()}`,
                type: 'deposit',
                kind: 'surplus_carryover',
                amount: leftover,
                note: t.today.carryoverNote,
                date: todayIso,
                createdAt: nowIso,
              },
            ],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setSavings((prev) => [...prev, newPot]);
          void saveSavingsPotToDb(newPot);
        } else if (choice.potId) {
          handleDepositPot(choice.potId, leftover, t.today.carryoverNote, 'surplus_carryover');
        }
        notify(t.today.carryoverDoneToast);
      } else if (leftover > 0 && choice.mode === 'merge') {
        handleSaveTransaction({
          cycleId: newCycle.id,
          type: 'income',
          amount: leftover,
          categoryId: 'other',
          note: t.today.carryoverMergedNote,
          date: todayIso,
        });
        notify(t.today.cycleStartedToast);
      } else {
        notify(t.today.cycleStartedToast);
      }

      return newCycle;
    },
    [
      cycleInfo.arrivalPeriodKey,
      cycleInfo.remainingBalance,
      handleDepositPot,
      handleSaveTransaction,
      notify,
      settings,
      t.today.carryoverDoneToast,
      t.today.carryoverMergedNote,
      t.today.carryoverNote,
      t.today.cycleStartedToast,
      todayIso,
    ]
  );

  const handleResetCurrentCycle = useCallback(() => {
    if (!activeCycle) return;
    const toDelete = transactions.filter((tx) => tx.cycleId === activeCycle.id);
    for (const tx of toDelete) {
      void deleteTransactionFromDb(tx.id);
    }
    setTransactions((prev) => prev.filter((tx) => tx.cycleId !== activeCycle.id));

    const nextSettings: AppSettings = {
      ...settings,
      pendingReplenishments: [],
      reservedBills: (settings.reservedBills || []).map((b) => ({
        ...b,
        isPaid: false,
      })),
    };
    setSettings(nextSettings);
    void saveSettingsToDb(nextSettings);
    notify(t.settings.resetCycleDoneToast);
  }, [activeCycle, notify, settings, t.settings.resetCycleDoneToast, transactions]);

  const handleReplenishFromCycle = useCallback(
    (targetCycleId: string) => {
      const reminders = settings.pendingReplenishments || [];
      for (const rem of reminders) {
        const exists = savings.some((p) => p.id === rem.potId);
        if (!exists) continue;
        handleDepositPot(rem.potId, rem.amount, t.today.replenishTitle, 'replenishment');
        handleSaveTransaction({
          cycleId: targetCycleId,
          type: 'expense',
          amount: rem.amount,
          categoryId: 'other',
          note: `${t.today.replenishNotePrefix} ${rem.potName}`,
          date: todayIso,
          sourcePotId: rem.potId,
        });
      }
      const nextSettings: AppSettings = {
        ...settings,
        pendingReplenishments: [],
      };
      setSettings(nextSettings);
      void saveSettingsToDb(nextSettings);
      notify(t.today.replenishDoneToast);
    },
    [
      handleDepositPot,
      handleSaveTransaction,
      notify,
      savings,
      settings,
      t.today.replenishDoneToast,
      t.today.replenishNotePrefix,
      t.today.replenishTitle,
      todayIso,
    ]
  );

  const handleDismissReplenishments = useCallback(() => {
    if (!settings.pendingReplenishments?.length) return;
    const nextSettings: AppSettings = {
      ...settings,
      pendingReplenishments: [],
    };
    setSettings(nextSettings);
    void saveSettingsToDb(nextSettings);
  }, [settings]);

  const handleExportBackup = useCallback(async () => {
    const payload = await exportAllDataToJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dirham-backup-${todayIso}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(t.settings.exportSuccess);
  }, [notify, t.settings.exportSuccess, todayIso]);

  // Debt Ledger Handlers
  const handleSaveDebt = useCallback(
    (payload: {
      id?: string;
      type: DebtType;
      personName: string;
      originalAmount: number;
      date: string;
      note: string;
    }) => {
      const nowIso = new Date().toISOString();
      setDebts((prev) => {
        if (payload.id) {
          return prev.map((item) => {
            if (item.id !== payload.id) return item;
            const totalPaid = item.payments.reduce((sum, p) => sum + p.amount, 0);
            const nextRemaining = Math.max(0, payload.originalAmount - totalPaid);
            const updated: DebtRecord = {
              ...item,
              type: payload.type,
              personName: payload.personName,
              originalAmount: payload.originalAmount,
              remainingAmount: nextRemaining,
              date: payload.date,
              note: payload.note,
              updatedAt: nowIso,
              settledAt: nextRemaining <= 0 ? item.settledAt || nowIso : undefined,
            };
            void saveDebtToDb(updated);
            return updated;
          });
        }
        const created: DebtRecord = {
          id: `debt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: payload.type,
          personName: payload.personName,
          originalAmount: payload.originalAmount,
          remainingAmount: payload.originalAmount,
          date: payload.date,
          note: payload.note,
          payments: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        void saveDebtToDb(created);
        return [created, ...prev];
      });
    },
    []
  );

  const handleDeleteDebt = useCallback((id: string) => {
    setDebts((prev) => prev.filter((item) => item.id !== id));
    void deleteDebtFromDb(id);
  }, []);

  const handleSettleDebt = useCallback(
    (
      debtId: string,
      amount: number,
      note: string,
      routing: DebtRoutingTarget,
      potId?: string
    ) => {
      const targetDebt = debts.find((d) => d.id === debtId);
      if (!targetDebt || amount <= 0 || amount > targetDebt.remainingAmount) return;

      const nowIso = new Date().toISOString();
      const payment: DebtPayment = {
        id: `dp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        amount,
        date: todayIso,
        note,
        routing,
        potId,
        createdAt: nowIso,
      };
      const nextRemaining = Math.max(0, targetDebt.remainingAmount - amount);
      const updatedDebt: DebtRecord = {
        ...targetDebt,
        remainingAmount: nextRemaining,
        payments: [payment, ...targetDebt.payments],
        updatedAt: nowIso,
        settledAt: nextRemaining <= 0 ? nowIso : undefined,
      };

      setDebts((prev) => prev.map((d) => (d.id === debtId ? updatedDebt : d)));
      void saveDebtToDb(updatedDebt);

      if (routing === 'today' && activeCycle) {
        handleSaveTransaction({
          cycleId: activeCycle.id,
          type: targetDebt.type === 'creditor' ? 'income' : 'expense',
          amount,
          categoryId: 'other',
          note:
            targetDebt.type === 'creditor'
              ? `${t.debts.todayCreditorNote} ${targetDebt.personName}${note ? ` · ${note}` : ''}`
              : `${t.debts.todayDebtorNote} ${targetDebt.personName}${note ? ` · ${note}` : ''}`,
          date: todayIso,
        });
      } else if (routing === 'savings' && potId) {
        if (targetDebt.type === 'creditor') {
          handleDepositPot(
            potId,
            amount,
            `${t.debts.savingsCreditorNote} ${targetDebt.personName}${note ? ` · ${note}` : ''}`,
            'manual'
          );
        } else {
          handleWithdrawPot(
            potId,
            amount,
            `${t.debts.savingsDebtorNote} ${targetDebt.personName}${note ? ` · ${note}` : ''}`,
            { transferToToday: false, remindReplenish: false }
          );
        }
      }
    },
    [
      activeCycle,
      debts,
      handleDepositPot,
      handleSaveTransaction,
      handleWithdrawPot,
      t.debts.savingsCreditorNote,
      t.debts.savingsDebtorNote,
      t.debts.todayCreditorNote,
      t.debts.todayDebtorNote,
      todayIso,
    ]
  );

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        await importAllDataFromJson(parsed);
        const reloaded = await loadAllData();
        setSettings(reloaded.settings);
        setCycles(reloaded.cycles);
        setTransactions(reloaded.transactions);
        setSavings(reloaded.savings);
        setDebts(reloaded.debts);
        notify(t.settings.importSuccess);
      } catch {
        notify(t.settings.importError);
      }
    },
    [notify, t.settings.importError, t.settings.importSuccess]
  );

  const handleResetAllData = useCallback(async () => {
    const fresh = await resetAllDataInDb();
    setSettings(fresh);
    setCycles([]);
    setTransactions([]);
    setSavings([]);
    setDebts([]);
    setActiveTab('today');
  }, []);

  // Rule 11: Non-selectable UI shell guard (allow selection ONLY on input/textarea)
  const shellRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const onSelectStart = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
        e.preventDefault();
      }
    };
    el.addEventListener('selectstart', onSelectStart);
    return () => el.removeEventListener('selectstart', onSelectStart);
  }, []);

  const handleRootGuard = (e: React.SyntheticEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
      e.preventDefault();
    }
  };

  const tabTitle =
    activeTab === 'today'
      ? t.tabs.today
      : activeTab === 'savings'
      ? t.tabs.savings
      : activeTab === 'debts'
      ? t.tabs.debts
      : t.tabs.settings;

  const navItems: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'today', label: t.tabs.today, icon: <Wallet size={21} /> },
    { id: 'savings', label: t.tabs.savings, icon: <Landmark size={21} /> },
    { id: 'debts', label: t.tabs.debts, icon: <HandCoins size={21} /> },
    { id: 'settings', label: t.tabs.settings, icon: <Settings size={21} /> },
  ];

  return (
    <div
      ref={shellRef}
      className="mivra-app-shell flex flex-col overflow-hidden"
      onContextMenu={handleRootGuard}
    >
      {/* 1.5s Branded Splash Screen (skipped on ?autostart=1) */}
      {showSplash && (
        <div
          aria-label="Dirham Splash Screen"
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 px-6 transition-opacity ${
            settings.theme === 'oled'
              ? 'bg-[#000000]'
              : settings.theme === 'light'
              ? 'bg-[#FAF6F2]'
              : 'bg-[#140C07]'
          }`}
        >
          <DirhamIconAnimated size={76} className="rounded-2xl shadow-lg" />
          <div className="mivra-display text-2xl font-extrabold text-[var(--text-primary)]">
            {t.appName}
          </div>
          <div className="mivra-mono text-xs font-semibold text-[#D48C46]">
            {DIRHAM_APP_VERSION}
          </div>
        </div>
      )}

      {/* Rule 4: Dynamic Tab-Aware Compact Header — Hidden completely in Settings */}
      {activeTab !== 'settings' && (
        <header
          className={`shrink-0 h-13 px-4 sm:px-6 border-b border-[var(--border-subtle)] flex items-center justify-between ${
            settings.theme === 'oled'
              ? 'bg-[#000000]'
              : 'bg-[var(--bg-canvas)]/90 backdrop-blur-md'
          }`}
        >
          <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
            <h1 className="mivra-display text-lg font-bold text-[var(--text-primary)] truncate">
              {tabTitle}
            </h1>

            {(activeTab === 'today' || activeTab === 'savings' || activeTab === 'debts') && (
              <div className="flex items-center gap-1 shrink-0">
                {activeTab === 'today' && !isInstalledApp && (
                  <button
                    type="button"
                    onClick={() => setDownloadModalOpen(true)}
                    aria-label={t.settings.smartDownloadTitle}
                    className="relative w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C87D3B] transition-colors"
                  >
                    <Download size={18} />
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-[#D48C46] ring-2 ring-[var(--bg-canvas)]"
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSettings({
                      ...settings,
                      privacyHidden: !settings.privacyHidden,
                    })
                  }
                  aria-label={t.today.privacyToggle}
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C87D3B] transition-colors"
                >
                  {settings.privacyHidden ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
                {activeTab === 'today' && (
                  <button
                    type="button"
                    onClick={() => setSummaryOpen(true)}
                    aria-label={t.today.summaryButton}
                    className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C87D3B] transition-colors"
                  >
                    <BarChart3 size={19} />
                  </button>
                )}
              </div>
            )}
          </div>
        </header>
      )}

      {/* Main Scrollable Content Region */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 pt-4">
        <div className="max-w-5xl mx-auto">
          {!hydrated ? (
            <div className="py-12 flex justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-[#C87D3B] border-t-transparent animate-spin" />
            </div>
          ) : activeTab === 'today' ? (
            <TodayTab
              settings={settings}
              activeCycle={activeCycle}
              cycles={cycles}
              cycleInfo={cycleInfo}
              transactions={transactions}
              savings={savings}
              todayIso={todayIso}
              onNavigateToSettings={() => {
                setActiveTab('settings');
                setFocusAllowanceSignal((n) => n + 1);
              }}
              onNavigateToSavings={() => setActiveTab('savings')}
              onStartNewCycle={handleStartNewCycle}
              onReplenishFromCycle={handleReplenishFromCycle}
              onDismissReplenishments={handleDismissReplenishments}
              onEmergencyWithdraw={(potId, amount, remind) =>
                handleWithdrawPot(potId, amount, '', {
                  transferToToday: true,
                  remindReplenish: remind,
                })
              }
              onSaveTransaction={handleSaveTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onLogSideBurn={handleLogSideBurn}
              onSweepDailySurplus={handleSweepDailySurplus}
              onPayReservedBill={handlePayReservedBill}
              onNotify={notify}
              summaryOpen={summaryOpen}
              onCloseSummary={() => setSummaryOpen(false)}
            />
          ) : activeTab === 'savings' ? (
            <SavingsTab
              settings={settings}
              pots={savings}
              activeCycle={activeCycle}
              todayIso={todayIso}
              onSavePot={handleSavePot}
              onDeletePot={handleDeletePot}
              onDepositPot={(potId, amount, note) => handleDepositPot(potId, amount, note, 'manual')}
              onWithdrawPot={handleWithdrawPot}
              onNotify={notify}
            />
          ) : activeTab === 'debts' ? (
            <DebtsTab
              settings={settings}
              debts={debts}
              savings={savings}
              activeCycle={activeCycle}
              todayIso={todayIso}
              onSaveDebt={handleSaveDebt}
              onDeleteDebt={handleDeleteDebt}
              onSettleDebt={handleSettleDebt}
              onNotify={notify}
            />
          ) : (
            <SettingsTab
              settings={settings}
              activeCycle={activeCycle}
              transactionsCount={transactions.length}
              savingsCount={savings.length}
              onUpdateSettings={handleUpdateSettings}
              onPayReservedBill={handlePayReservedBill}
              onResetCurrentCycle={handleResetCurrentCycle}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetAllData={handleResetAllData}
              onNotify={notify}
              focusAllowanceSignal={focusAllowanceSignal}
            />
          )}
        </div>
      </main>

      {/* Non-blocking Floating Toast with Optional Action (4s Undo) */}
      {toastState && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
        >
          <div className="pointer-events-auto px-4 py-2.5 rounded-2xl bg-[#52270A] text-white text-xs sm:text-sm font-semibold shadow-lg border border-[#D98A3C]/45 flex items-center gap-3">
            <span>{toastState.msg}</span>
            {toastState.actionLabel && toastState.onAction && (
              <button
                type="button"
                onClick={() => {
                  const fn = toastState.onAction;
                  if (toastTimerRef.current) {
                    window.clearTimeout(toastTimerRef.current);
                  }
                  setToastState(null);
                  fn?.();
                }}
                className="px-2.5 py-1 rounded-xl bg-[#D48C46] hover:bg-[#C67C3E] text-[#140C07] text-xs font-extrabold transition-colors shrink-0"
              >
                {toastState.actionLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rule 10: Strict 4-Tab Thumb-Friendly Bottom Navigation (44px+ touch targets) */}
      <nav
        aria-label="Primary Navigation"
        className={`shrink-0 h-16 border-t border-[var(--border-subtle)] px-2 ${
          settings.theme === 'oled'
            ? 'bg-[#000000]'
            : 'bg-[var(--bg-nav)]/95 backdrop-blur-md'
        }`}
      >
        <div className="max-w-5xl mx-auto h-full grid grid-cols-4 items-center gap-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'settings') {
                    setFocusAllowanceSignal(0);
                  }
                  setActiveTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[var(--mivra-copper-bright)] bg-[#52270A]/12 dark:bg-[#C87D3B]/15'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <SmartDownloadModal
        isOpen={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        language={settings.language}
        onNotify={notify}
      />
    </div>
  );
}
