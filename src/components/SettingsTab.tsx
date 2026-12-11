import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Database,
  Download,
  Globe,
  Moon,
  Palette,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import {
  AppSettings,
  CategoryItem,
  CycleRecord,
  Language,
  PinnedShortcut,
  ReservedBill,
  ScheduleMode,
  ThemeMode,
} from '../types/dirham';
import {
  COPY,
  PRESET_CURRENCIES,
  getCategoryName,
  getShortcutLabel,
} from '../utils/i18n';
import { formatAmount } from '../utils/cycleEngine';
import { DirhamIcon, MivraCompactSignature } from './BrandMarks';
import { AmountInput } from './AmountInput';
import { CATEGORY_ICON_KEYS, CategoryIcon } from './CategoryIcon';
import { ConfirmModal, CustomModal, CustomPickerModal, PickerOption } from './CustomModal';
import { useInstallDetector } from '../hooks/useInstallDetector';
import type { NotifyOptions } from './TodayTab';

type SettingsModalId =
  | 'allowance'
  | 'shortcuts'
  | 'theme'
  | 'language'
  | 'backup'
  | 'apps'
  | null;

interface SettingsTabProps {
  settings: AppSettings;
  activeCycle: CycleRecord | null;
  transactionsCount: number;
  savingsCount: number;
  onUpdateSettings: (next: AppSettings, options?: { markConfigured?: boolean }) => void;
  onPayReservedBill: (billId: string) => void;
  onResetCurrentCycle: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetAllData: () => void;
  onNotify: (msg: string, options?: NotifyOptions) => void;
  focusAllowanceSignal: number;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  activeCycle,
  transactionsCount,
  savingsCount,
  onUpdateSettings,
  onPayReservedBill,
  onResetCurrentCycle,
  onExportBackup,
  onImportBackup,
  onResetAllData,
  onNotify,
  focusAllowanceSignal,
}) => {
  const t = COPY[settings.language];
  const st = t.settings;
  const uid = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    version,
    apkUrl,
    isInstallable,
    isInstalled,
    isIOS,
    install,
    checkForAppUpdate,
  } = useInstallDetector();

  const [activeModal, setActiveModal] = useState<SettingsModalId>(() =>
    focusAllowanceSignal > 0 ? 'allowance' : null
  );

  useEffect(() => {
    if (focusAllowanceSignal > 0) {
      setActiveModal('allowance');
    }
  }, [focusAllowanceSignal]);

  // Sub-modals & custom pickers (Zero native <select> / alert / confirm)
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [customCurrencyMode, setCustomCurrencyMode] = useState(
    !PRESET_CURRENCIES.some((c) => c.symbol === settings.currencySymbol)
  );
  const [dayPickerTarget, setDayPickerTarget] = useState<'fixed' | 'start' | 'end' | null>(null);
  const [resetCycleConfirmOpen, setResetCycleConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  // Reserved Cycle Bills inline form inside Allowance modal
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState<number>(0);

  // Add Category Modal
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState<string>('coffee');

  // Add Shortcut Modal
  const [addShortcutOpen, setAddShortcutOpen] = useState(false);
  const [scLabel, setScLabel] = useState('');
  const [scAmount, setScAmount] = useState<number>(0);
  const [scCatId, setScCatId] = useState<string>(settings.categories[0]?.id || 'other');

  const ChevronIcon = settings.language === 'ar' ? ChevronLeft : ChevronRight;

  const dayOptions: PickerOption<number>[] = Array.from({ length: 31 }, (_, i) => ({
    value: i + 1,
    label: String(i + 1),
  }));

  const currencyOptions: PickerOption<string>[] = [
    ...PRESET_CURRENCIES.map((c) => ({
      value: c.code,
      label: settings.language === 'ar' ? c.labelAr : c.labelEn,
    })),
    {
      value: 'CUSTOM',
      label: settings.language === 'ar' ? 'عملة مخصّصة...' : 'Custom currency...',
    },
  ];

  const handleSelectCurrencyCode = (code: string) => {
    if (code === 'CUSTOM') {
      setCustomCurrencyMode(true);
      onUpdateSettings({
        ...settings,
        currencyCode: 'CUSTOM',
      });
      return;
    }
    const found = PRESET_CURRENCIES.find((c) => c.code === code);
    if (found) {
      setCustomCurrencyMode(false);
      onUpdateSettings({
        ...settings,
        currencyCode: found.code,
        currencySymbol: found.symbol,
      });
    }
  };

  const handleSaveAllowance = () => {
    if (settings.allowanceAmount <= 0) {
      onNotify(t.today.enterValidAmount);
      return;
    }
    const start = Math.min(settings.windowStartDay, settings.windowEndDay);
    const end = Math.max(settings.windowStartDay, settings.windowEndDay);
    onUpdateSettings(
      {
        ...settings,
        windowStartDay: start,
        windowEndDay: end,
        isConfigured: true,
      },
      { markConfigured: true }
    );
    setActiveModal(null);
    onNotify(st.savedSuccess);
  };

  const handleSelectDay = (day: number) => {
    if (dayPickerTarget === 'fixed') {
      onUpdateSettings({ ...settings, fixedDay: day });
    } else if (dayPickerTarget === 'start') {
      const nextEnd = Math.max(day, settings.windowEndDay);
      onUpdateSettings({ ...settings, windowStartDay: day, windowEndDay: nextEnd });
    } else if (dayPickerTarget === 'end') {
      const nextStart = Math.min(settings.windowStartDay, day);
      onUpdateSettings({ ...settings, windowStartDay: nextStart, windowEndDay: day });
    }
  };

  const handleAddReservedBill = () => {
    const cleanTitle = billTitle.trim();
    if (!cleanTitle || billAmount <= 0) {
      onNotify(t.today.enterValidAmount);
      return;
    }
    const nextBill: ReservedBill = {
      id: `bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      amount: Math.round(billAmount),
      isPaid: false,
    };
    onUpdateSettings({
      ...settings,
      reservedBills: [...(settings.reservedBills || []), nextBill],
    });
    setBillTitle('');
    setBillAmount(0);
  };

  const handleDeleteReservedBill = (billId: string) => {
    onUpdateSettings({
      ...settings,
      reservedBills: (settings.reservedBills || []).filter((b) => b.id !== billId),
    });
  };

  const handleAddCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const nextCat: CategoryItem = {
      id: `cat_${Date.now()}`,
      nameAr: trimmed,
      nameEn: trimmed,
      icon: newCatIcon,
    };
    onUpdateSettings({
      ...settings,
      categories: [...settings.categories, nextCat],
    });
    setNewCatName('');
    setAddCatOpen(false);
  };

  const handleDeleteCategory = (id: string) => {
    if (settings.categories.length <= 1) return;
    const remaining = settings.categories.filter((c) => c.id !== id);
    const fallbackId = remaining[0].id;
    onUpdateSettings({
      ...settings,
      categories: remaining,
      pinnedShortcuts: settings.pinnedShortcuts.map((s) =>
        s.categoryId === id ? { ...s, categoryId: fallbackId } : s
      ),
    });
  };

  const handleAddShortcut = () => {
    if (settings.pinnedShortcuts.length >= 4) return;
    if (scAmount <= 0) {
      onNotify(t.today.enterValidAmount);
      return;
    }
    const cat = settings.categories.find((c) => c.id === scCatId);
    const labelFallbackAr = cat ? cat.nameAr : 'مصروف';
    const labelFallbackEn = cat ? cat.nameEn : 'Expense';
    const nextShortcut: PinnedShortcut = {
      id: `sc_${Date.now()}`,
      labelAr: scLabel.trim() || labelFallbackAr,
      labelEn: scLabel.trim() || labelFallbackEn,
      amount: scAmount,
      categoryId: scCatId,
    };
    onUpdateSettings({
      ...settings,
      pinnedShortcuts: [...settings.pinnedShortcuts, nextShortcut],
    });
    setScLabel('');
    setScAmount(0);
    setAddShortcutOpen(false);
  };

  const handleDeleteShortcut = (id: string) => {
    onUpdateSettings({
      ...settings,
      pinnedShortcuts: settings.pinnedShortcuts.filter((s) => s.id !== id),
    });
  };

  const toggleLanguage = (lang: Language) => {
    onUpdateSettings({ ...settings, language: lang });
  };

  const toggleTheme = (theme: ThemeMode) => {
    onUpdateSettings({ ...settings, theme });
  };

  const toggleScheduleMode = (mode: ScheduleMode) => {
    onUpdateSettings({ ...settings, scheduleMode: mode });
  };

  const handleCheckUpdateNow = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    onNotify(st.updateCheckingToast);
    await checkForAppUpdate();
    setCheckingUpdate(false);
    onNotify(st.updateDoneToast);
  };

  // Row dynamic value summaries
  const scheduleCompact =
    settings.scheduleMode === 'fixed'
      ? `${st.dayPrefix} ${settings.fixedDay}`
      : `${Math.min(settings.windowStartDay, settings.windowEndDay)}–${Math.max(
          settings.windowStartDay,
          settings.windowEndDay
        )}`;

  const allowanceAmountText =
    settings.allowanceAmount > 0
      ? `${formatAmount(settings.allowanceAmount)} ${settings.currencySymbol}`
      : st.allowanceNotSet;

  const shortcutsSummary = `${settings.pinnedShortcuts.length} ${st.shortcutsActiveSuffix} • ${settings.categories.length} ${st.categoriesCountSuffix}`;

  const activeThemeLabel =
    settings.theme === 'oled'
      ? st.oledTheme
      : settings.theme === 'light'
      ? st.lightTheme
      : st.espressoTheme;

  const activeLanguageLabel = settings.language === 'ar' ? st.arabicLang : st.englishLang;

  const themeOptions: {
    id: ThemeMode;
    label: string;
    desc: string;
    icon: React.ReactNode;
    swatchClass: string;
  }[] = [
    {
      id: 'espresso',
      label: st.espressoTheme,
      desc: settings.language === 'ar' ? 'تباين دافئ ومريح للعين' : 'Warm espresso contrast',
      icon: <Moon size={16} />,
      swatchClass: 'bg-[#140C07] ring-1 ring-[#C87D3B]/70',
    },
    {
      id: 'oled',
      label: st.oledTheme,
      desc: settings.language === 'ar' ? 'أسود نقي #000000 لتوفير الطاقة' : 'True #000000 pure black',
      icon: <Contrast size={16} />,
      swatchClass: 'bg-[#000000] ring-1 ring-[#D98A3C]/80',
    },
    {
      id: 'light',
      label: st.lightTheme,
      desc: settings.language === 'ar' ? 'خلفية ورقية ساطعة للقراءة' : 'Crisp paper daylight palette',
      icon: <Sun size={16} />,
      swatchClass: 'bg-[#FAF6F2] ring-1 ring-[#52270A]/45',
    },
  ];

  const reservedBills = settings.reservedBills || [];

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 pb-12">
      {/* 1. Compact Horizontal Hero Banner (~96px-104px) */}
      <section
        className="relative overflow-hidden rounded-2xl px-4 py-3.5 sm:px-5 min-h-[96px] flex items-center gap-3.5 text-white shadow-md"
        style={{
          background: 'linear-gradient(135deg, #6E3610 0%, #3E1C06 100%)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
        }}
      >
        <div
          className="rounded-xl p-1.5 shrink-0 flex items-center justify-center"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.12)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
          }}
        >
          <DirhamIcon size={54} className="rounded-lg" />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2">
            <h1
              className="mivra-display text-[24px] sm:text-[26px] font-extrabold text-white leading-tight tracking-normal"
              style={{ fontWeight: 800 }}
            >
              {t.appName}
            </h1>
          </div>
          <p className="text-xs font-medium text-white/88 truncate">
            {t.versionBadge}
          </p>
        </div>
      </section>

      {/* 2. Settings Section Header + Local Privacy Assurance Card */}
      <section className="space-y-3 pt-0.5">
        <div className="space-y-1 px-0.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="mivra-display text-[20px] font-bold text-[var(--text-primary)] leading-tight">
              {st.pageTitle}
            </h2>
            <span className="mivra-mono text-xs font-semibold text-[var(--text-muted)]">
              {version}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {st.pageSubtitle}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
            <ShieldCheck size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
              {st.privacyCardTitle}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5 tabular-nums">
              {transactionsCount} {st.privacyOpsSuffix} • {savingsCount} {st.privacyPotsSuffix}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Grouped Inset List Cards (STRICTLY Dirham's 3 Essential Groups) */}
      {/* Group 1: Finance & Shortcuts */}
      <section className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--text-secondary)] px-1">
          {st.groupFinanceTitle}
        </h3>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveModal('allowance')}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <Calendar size={17} />
              </span>
              <span className="text-[13px] sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowAllowanceTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 max-w-[46%]">
              <span className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate tabular-nums">
                <bdi>{allowanceAmountText}</bdi> • <bdi>{scheduleCompact}</bdi>
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('shortcuts')}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <Zap size={17} />
              </span>
              <span className="text-[13px] sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowShortcutsTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 max-w-[44%]">
              <span className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate tabular-nums">
                {shortcutsSummary}
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>
        </div>
      </section>

      {/* Group 2: Appearance & Language */}
      <section className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--text-secondary)] px-1">
          {st.groupAppearanceTitle}
        </h3>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveModal('theme')}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <Palette size={17} />
              </span>
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowThemeTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs text-[var(--text-secondary)]">
                {activeThemeLabel}
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('language')}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <Globe size={17} />
              </span>
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowLanguageTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs text-[var(--text-secondary)]">
                {activeLanguageLabel}
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>
        </div>
      </section>

      {/* Group 3: Data & System */}
      <section className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--text-secondary)] px-1">
          {st.groupSystemTitle}
        </h3>
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setActiveModal('backup')}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <Database size={17} />
              </span>
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowBackupTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="px-2 py-0.5 rounded-md bg-[#52270A]/15 dark:bg-[#C87D3B]/20 text-[var(--mivra-copper-bright)] text-[11px] font-bold mivra-mono">
                JSON
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('apps')}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <Smartphone size={17} />
              </span>
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowAppsTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="mivra-mono text-xs text-[var(--text-secondary)]">
                {version}
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleCheckUpdateNow()}
            disabled={checkingUpdate}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-[var(--bg-surface-alt)]/55 transition-colors disabled:opacity-60"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-[34px] h-[34px] rounded-xl bg-[#52270A]/12 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center shrink-0">
                <RefreshCw size={17} className={checkingUpdate ? 'animate-spin' : ''} />
              </span>
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {st.rowCheckUpdateTitle}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-semibold text-[var(--mivra-copper-bright)]">
                {st.rowCheckUpdateAction}
              </span>
              <ChevronIcon size={16} className="text-[var(--text-muted)] shrink-0" />
            </div>
          </button>
        </div>
      </section>

      {/* 4. Compact & Un-Clipped MIVRA Espresso Footer Card */}
      <footer
        className={`rounded-2xl border px-4 py-4 ${
          settings.theme === 'oled'
            ? 'bg-[#0B0908] border-[#C87D3B]/25'
            : 'bg-[#140C07] border-[#C87D3B]/25 shadow-md'
        }`}
      >
        <div className="flex items-start gap-3">
          <DirhamIcon size={40} className="rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-[#D48C46] leading-tight">
              {st.footerAppTitle}
            </div>
            <p className="text-xs text-[#B8A394] leading-relaxed mt-1">
              {st.footerCaption}
            </p>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-white/10 flex justify-center">
          <MivraCompactSignature />
        </div>
      </footer>

      {/* ================= MODALS & PICKERS (Rule 3 & Rule 7) ================= */}

      {/* Modal 1: Allowance, Currency, Schedule & Reserved Cycle Bills */}
      <CustomModal
        isOpen={activeModal === 'allowance'}
        onClose={() => setActiveModal(null)}
        title={st.rowAllowanceTitle}
        footer={
          <button
            type="button"
            onClick={handleSaveAllowance}
            className="w-full min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white font-bold text-sm flex items-center justify-center gap-2 border border-[#C87D3B]/35"
          >
            <Check size={17} />
            <span>{st.saveAllowance}</span>
          </button>
        }
      >
        <div className="space-y-4">
          <AmountInput
            label={st.allowanceAmountLabel}
            value={settings.allowanceAmount}
            onChange={(val) => onUpdateSettings({ ...settings, allowanceAmount: val })}
            currencySymbol={settings.currencySymbol}
            placeholder="300,000"
          />

          {/* Primary Currency Custom Picker */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {st.primaryCurrencyLabel}
            </span>
            <button
              type="button"
              onClick={() => setCurrencyPickerOpen(true)}
              className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] flex items-center justify-between text-sm font-semibold text-[var(--text-primary)] hover:border-[#C87D3B] transition-colors"
            >
              <span>
                {customCurrencyMode
                  ? settings.currencySymbol || st.customCurrencyLabel
                  : (() => {
                      const found = PRESET_CURRENCIES.find(
                        (c) => c.code === settings.currencyCode
                      );
                      return found
                        ? settings.language === 'ar'
                          ? found.labelAr
                          : found.labelEn
                        : settings.currencySymbol;
                    })()}
              </span>
              <span className="text-xs font-bold text-[var(--mivra-copper-bright)]">
                {settings.currencySymbol}
              </span>
            </button>
          </div>

          {customCurrencyMode && (
            <div className="space-y-1.5">
              <label
                htmlFor={`custom_curr_${uid}`}
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {st.customCurrencyLabel}
              </label>
              <input
                id={`custom_curr_${uid}`}
                name={`dirham_curr_${uid.replace(/:/g, '')}`}
                type="text"
                maxLength={6}
                value={settings.currencySymbol}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    currencyCode: 'CUSTOM',
                    currencySymbol: e.target.value,
                  })
                }
                placeholder={st.customCurrencyPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[#C87D3B]"
              />
            </div>
          )}

          {/* Optional Secondary Currency Conversion */}
          <div className="pt-2 space-y-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  secondaryCurrencyEnabled: !settings.secondaryCurrencyEnabled,
                })
              }
              className="w-full min-h-[44px] flex items-center justify-between gap-3 text-start"
            >
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {st.secondaryCurrencyToggle}
              </span>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  settings.secondaryCurrencyEnabled
                    ? 'bg-[#C87D3B] justify-end'
                    : 'bg-[var(--bg-surface-alt)] border border-[var(--border-strong)] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            {settings.secondaryCurrencyEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`sec_sym_${uid}`}
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {st.secondarySymbolLabel}
                  </label>
                  <input
                    id={`sec_sym_${uid}`}
                    name={`dirham_secsym_${uid.replace(/:/g, '')}`}
                    type="text"
                    maxLength={4}
                    value={settings.secondaryCurrencySymbol}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        secondaryCurrencySymbol: e.target.value || '$',
                      })
                    }
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="w-full min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm font-bold mivra-mono text-[var(--text-primary)] focus:outline-none focus:border-[#C87D3B]"
                  />
                </div>
                <AmountInput
                  label={st.secondaryRateLabel}
                  value={settings.secondaryExchangeRate}
                  onChange={(rate) =>
                    onUpdateSettings({ ...settings, secondaryExchangeRate: rate })
                  }
                  currencySymbol={settings.currencySymbol}
                  placeholder="1,500"
                />
              </div>
            )}
          </div>

          {/* Receipt Schedule Mode */}
          <div className="pt-2 space-y-3 border-t border-[var(--border-subtle)]">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {st.scheduleModeLabel}
            </span>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => toggleScheduleMode('fixed')}
                className={`min-h-[60px] p-3 rounded-2xl border text-start transition-colors ${
                  settings.scheduleMode === 'fixed'
                    ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 hover:bg-[var(--bg-surface-alt)]'
                }`}
              >
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  {st.fixedModeTitle}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {st.fixedModeDesc}
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleScheduleMode('window')}
                className={`min-h-[60px] p-3 rounded-2xl border text-start transition-colors ${
                  settings.scheduleMode === 'window'
                    ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 hover:bg-[var(--bg-surface-alt)]'
                }`}
              >
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  {st.windowModeTitle}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {st.windowModeDesc}
                </div>
              </button>
            </div>

            {settings.scheduleMode === 'fixed' ? (
              <button
                type="button"
                onClick={() => setDayPickerTarget('fixed')}
                className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] flex items-center justify-between text-sm font-semibold hover:border-[#C87D3B] transition-colors"
              >
                <span>{st.fixedDayLabel}</span>
                <span className="mivra-mono font-bold text-[var(--mivra-copper-bright)]">
                  {st.dayPrefix} {settings.fixedDay}
                </span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDayPickerTarget('start')}
                  className="min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] flex items-center justify-between text-xs sm:text-sm font-semibold hover:border-[#C87D3B] transition-colors"
                >
                  <span>{st.windowStartLabel}</span>
                  <span className="mivra-mono font-bold text-[var(--mivra-copper-bright)]">
                    {settings.windowStartDay}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDayPickerTarget('end')}
                  className="min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] flex items-center justify-between text-xs sm:text-sm font-semibold hover:border-[#C87D3B] transition-colors"
                >
                  <span>{st.windowEndLabel}</span>
                  <span className="mivra-mono font-bold text-[var(--mivra-copper-bright)]">
                    {settings.windowEndDay}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Reserved Cycle Bills Section */}
          <div className="pt-3 space-y-3 border-t border-[var(--border-subtle)]">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <Receipt size={14} className="text-[var(--mivra-copper-bright)]" />
                <span>{st.reservedBillsTitle}</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {st.reservedBillsHint}
              </p>
            </div>

            {reservedBills.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-1">{st.noReservedBills}</p>
            ) : (
              <div className="space-y-2">
                {reservedBills.map((bill) => (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {bill.title}
                      </div>
                      <div className="text-xs mivra-mono text-[var(--mivra-copper-bright)]">
                        {formatAmount(bill.amount)} {settings.currencySymbol}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {bill.isPaid ? (
                        <span className="px-2 py-1 rounded-xl bg-emerald-500/15 text-emerald-500 text-[11px] font-bold">
                          {t.today.reservedPaidBadge}
                        </span>
                      ) : activeCycle ? (
                        <button
                          type="button"
                          onClick={() => onPayReservedBill(bill.id)}
                          className="min-h-[34px] px-2.5 rounded-xl bg-[#52270A] text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 size={12} />
                          <span>{t.today.reservedConfirmPayBtn}</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => handleDeleteReservedBill(bill.id)}
                        aria-label={`${t.today.delete} ${bill.title}`}
                        className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add Reserved Bill Inline Row */}
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)] space-y-2.5">
              <input
                name={`dirham_billtitle_${uid.replace(/:/g, '')}`}
                type="text"
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                placeholder={st.reservedBillNamePlaceholder}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#C87D3B]"
              />
              <AmountInput
                label={t.today.amount}
                value={billAmount}
                onChange={setBillAmount}
                currencySymbol={settings.currencySymbol}
              />
              <button
                type="button"
                onClick={handleAddReservedBill}
                className="w-full min-h-[40px] rounded-xl bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#C87D3B]/25 transition-colors"
              >
                <Plus size={14} />
                <span>{st.addReservedBill}</span>
              </button>
            </div>
          </div>
        </div>
      </CustomModal>

      {/* Modal 2: Quick Shortcuts & Categories */}
      <CustomModal
        isOpen={activeModal === 'shortcuts'}
        onClose={() => setActiveModal(null)}
        title={st.rowShortcutsTitle}
        footer={
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="w-full min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
          >
            {t.today.close}
          </button>
        }
      >
        <div className="space-y-5">
          {/* Pinned 1-Tap Shortcuts (Max 4) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {st.shortcutsTitle}
              </span>
              <button
                type="button"
                disabled={settings.pinnedShortcuts.length >= 4}
                onClick={() => {
                  setScCatId(settings.categories[0]?.id || 'other');
                  setAddShortcutOpen(true);
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] text-xs font-bold flex items-center gap-1 disabled:opacity-40 hover:bg-[#C87D3B]/25 transition-colors"
              >
                <Plus size={14} />
                <span>{st.addShortcut}</span>
              </button>
            </div>

            <div className="space-y-2">
              {settings.pinnedShortcuts.map((sc) => {
                const cat = settings.categories.find((c) => c.id === sc.categoryId);
                return (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-[#52270A] text-white flex items-center justify-center shrink-0">
                        <CategoryIcon iconKey={cat?.icon || 'layers'} size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {getShortcutLabel(sc, settings.categories, settings.language)}
                        </div>
                        <div className="text-xs mivra-mono text-[var(--mivra-copper-bright)]">
                          {formatAmount(sc.amount)} {settings.currencySymbol}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteShortcut(sc.id)}
                      aria-label={`Delete shortcut ${getShortcutLabel(
                        sc,
                        settings.categories,
                        settings.language
                      )}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Categories Manager */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {st.categoriesTitle}
              </span>
              <button
                type="button"
                onClick={() => setAddCatOpen(true)}
                className="min-h-[36px] px-3 rounded-xl bg-[var(--bg-surface-alt)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-1 hover:border-[#C87D3B] transition-colors"
              >
                <Plus size={14} />
                <span>{st.addCategory}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {settings.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-surface-alt)]/70 border border-[var(--border-subtle)]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CategoryIcon
                      iconKey={cat.icon}
                      size={15}
                      className="text-[var(--mivra-copper-bright)] shrink-0"
                    />
                    <span className="text-xs font-semibold truncate">
                      {getCategoryName(cat, settings.language)}
                    </span>
                  </div>
                  {settings.categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      aria-label={`Delete category ${getCategoryName(cat, settings.language)}`}
                      className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-red-500 transition-colors shrink-0"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </CustomModal>

      {/* Modal 3: 3-Mode Theme Picker */}
      <CustomModal
        isOpen={activeModal === 'theme'}
        onClose={() => setActiveModal(null)}
        title={st.rowThemeTitle}
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-2.5">
          {themeOptions.map((opt) => {
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  toggleTheme(opt.id);
                  setActiveModal(null);
                }}
                className={`w-full min-h-[58px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-start transition-all ${
                  active
                    ? 'border-[var(--mivra-copper-bright)] bg-[#52270A] text-white shadow-sm'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-primary)] hover:border-[var(--mivra-copper-bright)]/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-full shrink-0 ${opt.swatchClass}`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      {opt.icon}
                      <span>{opt.label}</span>
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? 'text-white/80' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </div>
                </div>
                {active && <Check size={18} className="text-[#D48C46] shrink-0" />}
              </button>
            );
          })}
        </div>
      </CustomModal>

      {/* Modal 4: Interface Language Picker */}
      <CustomModal
        isOpen={activeModal === 'language'}
        onClose={() => setActiveModal(null)}
        title={st.rowLanguageTitle}
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-2.5">
          {(['ar', 'en'] as Language[]).map((lang) => {
            const active = settings.language === lang;
            return (
              <button
                key={lang}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  toggleLanguage(lang);
                  setActiveModal(null);
                }}
                className={`w-full min-h-[54px] px-4 rounded-2xl border flex items-center justify-between gap-3 text-sm font-bold transition-colors ${
                  active
                    ? 'border-[#C87D3B] bg-[#52270A] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-primary)]'
                }`}
              >
                <span>{lang === 'ar' ? st.arabicLang : st.englishLang}</span>
                {active && <Check size={18} className="text-[#D48C46]" />}
              </button>
            );
          })}
        </div>
      </CustomModal>

      {/* Modal 5: Backup, Restore & Reset */}
      <CustomModal
        isOpen={activeModal === 'backup'}
        onClose={() => setActiveModal(null)}
        title={st.rowBackupTitle}
        subtitle={st.backupSubtitle}
        maxWidthClass="sm:max-w-md"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-[48px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition-colors"
            >
              <Download size={16} className="text-[var(--mivra-copper-bright)]" />
              <span>{st.exportJson}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition-colors"
            >
              <Upload size={16} className="text-[var(--mivra-copper-bright)]" />
              <span>{st.importJson}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.target.value = '';
              }}
            />
          </div>

          {activeCycle && (
            <button
              type="button"
              onClick={() => setResetCycleConfirmOpen(true)}
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[#C87D3B]/35 bg-[#52270A]/12 dark:bg-[#C87D3B]/15 hover:border-[#C87D3B] text-[var(--text-primary)] flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-colors"
            >
              <RotateCcw size={15} className="text-[var(--mivra-copper-bright)]" />
              <span>{st.resetCycleOnly}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="w-full min-h-[46px] px-4 rounded-2xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-colors"
          >
            <Trash2 size={15} />
            <span>{st.resetAll}</span>
          </button>
        </div>
      </CustomModal>

      {/* Modal 6: Smart Download & Install Center */}
      <CustomModal
        isOpen={activeModal === 'apps'}
        onClose={() => setActiveModal(null)}
        title={st.downloadCenterTitle}
        subtitle={st.downloadCenterSubtitle}
        maxWidthClass="sm:max-w-md"
        footer={
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className="w-full min-h-[46px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
          >
            {t.today.close}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <DirhamIcon size={40} className="rounded-xl" />
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  {st.footerAppTitle}
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {t.versionBadge}
                </div>
              </div>
            </div>
            <span className="mivra-mono text-xs font-bold px-2.5 py-1 rounded-xl bg-[#52270A] text-[#D48C46]">
              {version}
            </span>
          </div>

          {apkUrl && (
            <a
              href={apkUrl}
              download
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#D48C46] hover:bg-[#C67C3E] text-[#140C07] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Download size={17} />
              <span>{st.downloadApkCta}</span>
            </a>
          )}

          {isInstalled ? (
            <div className="min-h-[44px] px-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-500 text-xs font-bold flex items-center justify-center gap-2">
              <CheckCircle2 size={16} />
              <span>{st.alreadyInstalledBadge}</span>
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold flex items-center justify-center gap-2 border border-[#C87D3B]/35 transition-colors"
            >
              <Smartphone size={17} />
              <span>{st.installApp}</span>
            </button>
          ) : isIOS ? (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
              {st.iosInstallHint}
            </p>
          ) : !apkUrl ? (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed p-3 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)]">
              {st.downloadApkUnavailable}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => void handleCheckUpdateNow()}
            disabled={checkingUpdate}
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] text-xs sm:text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <RefreshCw size={15} className={checkingUpdate ? 'animate-spin' : ''} />
            <span>{st.rowCheckUpdateTitle}</span>
          </button>
        </div>
      </CustomModal>

      {/* Stacked Sub-Pickers & Confirmation Modals */}
      <CustomPickerModal
        isOpen={currencyPickerOpen}
        onClose={() => setCurrencyPickerOpen(false)}
        title={st.selectCurrency}
        options={currencyOptions}
        selectedValue={customCurrencyMode ? 'CUSTOM' : settings.currencyCode}
        onSelect={handleSelectCurrencyCode}
      />

      <CustomPickerModal
        isOpen={dayPickerTarget !== null}
        onClose={() => setDayPickerTarget(null)}
        title={st.selectDay}
        options={dayOptions}
        selectedValue={
          dayPickerTarget === 'fixed'
            ? settings.fixedDay
            : dayPickerTarget === 'start'
            ? settings.windowStartDay
            : settings.windowEndDay
        }
        onSelect={handleSelectDay}
        columns={7}
      />

      <ConfirmModal
        isOpen={resetCycleConfirmOpen}
        onClose={() => setResetCycleConfirmOpen(false)}
        onConfirm={() => {
          onResetCurrentCycle();
          setActiveModal(null);
        }}
        title={st.resetCycleConfirmTitle}
        message={st.resetCycleConfirmBody}
        confirmLabel={st.resetCycleConfirmAction}
        cancelLabel={t.today.cancel}
        destructive
      />

      <ConfirmModal
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          setActiveModal(null);
          onResetAllData();
        }}
        title={st.resetConfirmTitle}
        message={st.resetConfirmBody}
        confirmLabel={st.resetConfirmAction}
        cancelLabel={t.today.cancel}
        destructive
      />

      {/* Add Category Modal */}
      <CustomModal
        isOpen={addCatOpen}
        onClose={() => setAddCatOpen(false)}
        title={st.addCategory}
        maxWidthClass="sm:max-w-md"
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setAddCatOpen(false)}
              className="flex-1 min-h-[46px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {t.today.cancel}
            </button>
            <button
              type="button"
              onClick={handleAddCategory}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
            >
              {t.today.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <input
            name={`dirham_cat_${uid.replace(/:/g, '')}`}
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder={st.categoryNamePlaceholder}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm font-semibold focus:outline-none focus:border-[#C87D3B]"
          />
          <div className="grid grid-cols-6 gap-2">
            {CATEGORY_ICON_KEYS.map((iconKey) => (
              <button
                key={iconKey}
                type="button"
                onClick={() => setNewCatIcon(iconKey)}
                aria-label={iconKey}
                className={`min-h-[44px] rounded-xl flex items-center justify-center border transition-colors ${
                  newCatIcon === iconKey
                    ? 'bg-[#52270A] text-white border-[#C87D3B]'
                    : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                <CategoryIcon iconKey={iconKey} size={18} />
              </button>
            ))}
          </div>
        </div>
      </CustomModal>

      {/* Add Pinned Shortcut Modal */}
      <CustomModal
        isOpen={addShortcutOpen}
        onClose={() => setAddShortcutOpen(false)}
        title={st.addShortcut}
        maxWidthClass="sm:max-w-md"
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setAddShortcutOpen(false)}
              className="flex-1 min-h-[46px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {t.today.cancel}
            </button>
            <button
              type="button"
              onClick={handleAddShortcut}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
            >
              {t.today.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <AmountInput
            label={t.today.amount}
            value={scAmount}
            onChange={setScAmount}
            currencySymbol={settings.currencySymbol}
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              {t.today.note}
            </label>
            <input
              name={`dirham_sc_${uid.replace(/:/g, '')}`}
              type="text"
              value={scLabel}
              onChange={(e) => setScLabel(e.target.value)}
              placeholder={settings.language === 'ar' ? 'مثال: خط الجامعة' : 'e.g. Commute'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm font-semibold focus:outline-none focus:border-[#C87D3B]"
            />
          </div>
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {t.today.category}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {settings.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setScCatId(cat.id)}
                  className={`min-h-[44px] px-3 rounded-2xl border flex items-center gap-2 text-xs font-semibold transition-colors ${
                    scCatId === cat.id
                      ? 'bg-[#52270A] text-white border-[#C87D3B]'
                      : 'bg-[var(--bg-surface-alt)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <CategoryIcon iconKey={cat.icon} size={15} />
                  <span className="truncate">{getCategoryName(cat, settings.language)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </CustomModal>
    </div>
  );
};
