import React, { useId, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  HandCoins,
  History,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AppSettings,
  CycleRecord,
  DebtRecord,
  DebtRoutingTarget,
  DebtType,
  SavingsPot,
} from '../types/dirham';
import { COPY } from '../utils/i18n';
import {
  calculateDebtTotals,
  formatAmount,
  formatIsoDate,
  parseIsoDate,
} from '../utils/cycleEngine';
import { AmountInput } from './AmountInput';
import { CategoryIcon } from './CategoryIcon';
import { ConfirmModal, CustomModal } from './CustomModal';

interface DebtsTabProps {
  settings: AppSettings;
  debts: DebtRecord[];
  savings: SavingsPot[];
  activeCycle: CycleRecord | null;
  todayIso: string;
  onSaveDebt: (
    payload: {
      id?: string;
      type: DebtType;
      personName: string;
      originalAmount: number;
      date: string;
      note: string;
    }
  ) => void;
  onDeleteDebt: (id: string) => void;
  onSettleDebt: (
    debtId: string,
    amount: number,
    note: string,
    routing: DebtRoutingTarget,
    potId?: string
  ) => void;
  onNotify: (msg: string) => void;
}

type DebtFilterView = 'creditor' | 'debtor' | 'settled';

export const DebtsTab: React.FC<DebtsTabProps> = ({
  settings,
  debts,
  savings,
  activeCycle,
  todayIso,
  onSaveDebt,
  onDeleteDebt,
  onSettleDebt,
  onNotify,
}) => {
  const t = COPY[settings.language];
  const db = t.debts;
  const td = t.today;
  const uid = useId();
  const masked = settings.privacyHidden;
  const maskValue = (v: string) => (masked ? '•••••' : v);

  const [filterView, setFilterView] = useState<DebtFilterView>('creditor');

  // Add / Edit Debt Sheet State
  const [formOpen, setFormOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null);
  const [formType, setFormType] = useState<DebtType>('creditor');
  const [personName, setPersonName] = useState('');
  const [formAmount, setFormAmount] = useState<number>(0);
  const [formDate, setFormDate] = useState<string>(todayIso);
  const [formNote, setFormNote] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Settle / Partial Payment Sheet State
  const [settleDebtId, setSettleDebtId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleNote, setSettleNote] = useState<string>('');
  const [settleRouting, setSettleRouting] = useState<DebtRoutingTarget>('ledger_only');
  const [settlePotId, setSettlePotId] = useState<string>('');

  // Payment History Modal
  const [historyDebtId, setHistoryDebtId] = useState<string | null>(null);

  const totals = useMemo(() => calculateDebtTotals(debts), [debts]);

  const filteredDebts = useMemo(() => {
    if (filterView === 'settled') {
      return debts.filter((d) => d.remainingAmount <= 0);
    }
    return debts.filter((d) => d.remainingAmount > 0 && d.type === filterView);
  }, [debts, filterView]);

  const settleDebt = useMemo(
    () => debts.find((d) => d.id === settleDebtId) || null,
    [debts, settleDebtId]
  );

  const historyDebt = useMemo(
    () => debts.find((d) => d.id === historyDebtId) || null,
    [debts, historyDebtId]
  );

  const currentMonthDates = useMemo(() => {
    const today = parseIsoDate(todayIso);
    const y = today.getFullYear();
    const m = today.getMonth();
    const totalDays = new Date(y, m + 1, 0).getDate();
    return Array.from({ length: totalDays }, (_, i) => ({
      day: i + 1,
      iso: formatIsoDate(new Date(y, m, i + 1)),
    }));
  }, [todayIso]);

  const yesterdayIso = useMemo(() => {
    const d = parseIsoDate(todayIso);
    d.setDate(d.getDate() - 1);
    return formatIsoDate(d);
  }, [todayIso]);

  const formatDisplayDate = (iso: string) => {
    if (iso === todayIso) return td.todayGroup;
    const d = parseIsoDate(iso);
    return new Intl.DateTimeFormat(settings.language === 'ar' ? 'ar-IQ' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(d);
  };

  const openCreateDebt = () => {
    setEditingDebt(null);
    setFormType(filterView === 'debtor' ? 'debtor' : 'creditor');
    setPersonName('');
    setFormAmount(0);
    setFormDate(todayIso);
    setFormNote('');
    setFormOpen(true);
  };

  const openEditDebt = (debt: DebtRecord) => {
    setEditingDebt(debt);
    setFormType(debt.type);
    setPersonName(debt.personName);
    setFormAmount(debt.originalAmount);
    setFormDate(debt.date);
    setFormNote(debt.note);
    setFormOpen(true);
  };

  const handleSubmitDebt = () => {
    const cleanName = personName.trim();
    if (!cleanName) {
      onNotify(db.enterPersonName);
      return;
    }
    if (formAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }
    onSaveDebt({
      id: editingDebt?.id,
      type: formType,
      personName: cleanName,
      originalAmount: Math.round(formAmount),
      date: formDate,
      note: formNote.trim(),
    });
    setFormOpen(false);
    setFilterView(formType);
    onNotify(db.savedDebtToast);
  };

  const canSyncBalance = Boolean(activeCycle) || savings.length > 0;

  const openSettleModal = (debt: DebtRecord) => {
    setSettleDebtId(debt.id);
    setSettleAmount(debt.remainingAmount);
    setSettleNote('');
    const fundedPot =
      savings.find((p) => p.balance >= debt.remainingAmount) ||
      savings.find((p) => p.balance > 0);
    const defaultPot = debt.type === 'debtor' ? fundedPot || savings[0] : savings[0];
    setSettlePotId(defaultPot?.id || '');

    if (activeCycle) {
      setSettleRouting('today');
    } else if (savings.length > 0 && (debt.type === 'creditor' || Boolean(fundedPot))) {
      setSettleRouting('savings');
    } else {
      setSettleRouting('ledger_only');
    }
  };

  const handleConfirmSettle = () => {
    if (!settleDebt) return;
    if (settleAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }
    if (settleAmount > settleDebt.remainingAmount) {
      onNotify(db.exceedsDebtRemaining);
      return;
    }

    if (settleRouting === 'savings') {
      const pot = savings.find((p) => p.id === settlePotId);
      if (!pot) {
        onNotify(db.noPotsAvailable);
        return;
      }
      if (settleDebt.type === 'debtor' && settleAmount > pot.balance) {
        onNotify(db.exceedsPotBalance);
        return;
      }
    }

    onSettleDebt(
      settleDebt.id,
      Math.round(settleAmount),
      settleNote.trim(),
      settleRouting,
      settleRouting === 'savings' ? settlePotId : undefined
    );
    setSettleDebtId(null);
    onNotify(db.settledToast);
  };

  const emptyHeading =
    filterView === 'creditor'
      ? db.emptyCreditorTitle
      : filterView === 'debtor'
      ? db.emptyDebtorTitle
      : db.emptySettledTitle;

  return (
    <div className="space-y-5 pb-6">
      {/* Net Debt Summary Bar (2-Column: لي / عليّ) */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {db.owedToMeTitle}
            </span>
            <ArrowDownLeft size={16} className="text-emerald-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              dir="ltr"
              className="mivra-mono text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400"
            >
              {maskValue(formatAmount(totals.owedToMe))}
            </span>
            <span className="text-xs font-bold text-[var(--mivra-copper-bright)]">
              {settings.currencySymbol}
            </span>
          </div>
        </div>

        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {db.iOweTitle}
            </span>
            <ArrowUpRight size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              dir="ltr"
              className="mivra-mono text-2xl sm:text-3xl font-bold text-amber-700 dark:text-amber-400"
            >
              {maskValue(formatAmount(totals.iOwe))}
            </span>
            <span className="text-xs font-bold text-[var(--mivra-copper-bright)]">
              {settings.currencySymbol}
            </span>
          </div>
        </div>
      </section>

      {/* Filter Switcher + Settled Pill + Add Debt CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setFilterView('creditor')}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                filterView === 'creditor'
                  ? 'bg-[#52270A] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{db.owedToMeTitle}</span>
              <span className="mivra-mono opacity-80">({totals.activeCreditorCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterView('debtor')}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                filterView === 'debtor'
                  ? 'bg-[#52270A] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{db.iOweTitle}</span>
              <span className="mivra-mono opacity-80">({totals.activeDebtorCount})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFilterView('settled')}
            className={`min-h-[44px] px-4 rounded-2xl border text-xs font-bold whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              filterView === 'settled'
                ? 'bg-[#52270A] text-white border-[#C87D3B]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#C87D3B]/60'
            }`}
          >
            <CheckCircle2 size={14} />
            <span>{db.settledFilter}</span>
            <span className="mivra-mono opacity-80">({totals.settledCount})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateDebt}
          className="min-h-[48px] px-5 rounded-2xl bg-[#C87D3B] hover:bg-[#D98A3C] active:scale-[0.98] text-[#140C07] font-bold text-sm flex items-center justify-center gap-2 shrink-0 shadow-xs transition-all"
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>{db.addDebtCta}</span>
        </button>
      </div>

      {/* Debts List or Empty State */}
      {filteredDebts.length === 0 ? (
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-7 text-center space-y-3 max-w-xl mx-auto">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center">
            <HandCoins size={26} />
          </div>
          <h2 className="mivra-display text-base font-bold text-[var(--text-primary)]">
            {emptyHeading}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {db.emptyBody}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {filteredDebts.map((debt) => {
            const isCreditor = debt.type === 'creditor';
            const isSettled = debt.remainingAmount <= 0;
            const paidAmount = Math.max(0, debt.originalAmount - debt.remainingAmount);
            const paidPct =
              debt.originalAmount > 0
                ? Math.min(100, Math.round((paidAmount / debt.originalAmount) * 100))
                : 0;

            return (
              <article
                key={debt.id}
                className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Top Header: Person + Date + Actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                          isCreditor
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isCreditor ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                      </span>
                      <div className="min-w-0">
                        <h3 className="mivra-display text-base font-bold text-[var(--text-primary)] truncate">
                          {debt.personName}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          <span>{isCreditor ? db.owedToMeTitle : db.iOweTitle}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatDisplayDate(debt.date)}</span>
                          {debt.note ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{debt.note}</span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryDebtId(debt.id)}
                        aria-label={`${db.paymentHistoryTitle} ${debt.personName}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors"
                      >
                        <History size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDebt(debt)}
                        aria-label={`${td.edit} ${debt.personName}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors"
                      >
                        <Pencil size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Balances */}
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {isSettled ? db.settledBadge : db.remainingLabel}
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span
                          dir="ltr"
                          className={`mivra-mono text-2xl sm:text-3xl font-bold ${
                            isSettled
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {maskValue(
                            formatAmount(isSettled ? debt.originalAmount : debt.remainingAmount)
                          )}
                        </span>
                        <span className="text-xs font-bold text-[var(--mivra-copper-bright)]">
                          {settings.currencySymbol}
                        </span>
                      </div>
                    </div>

                    {!isSettled && (
                      <div className="text-end text-xs text-[var(--text-secondary)]">
                        <span>{db.originalLabel} </span>
                        <span className="mivra-mono font-semibold text-[var(--text-primary)]">
                          {maskValue(formatAmount(debt.originalAmount))} {settings.currencySymbol}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Progress bar if partially paid */}
                  {!isSettled && paidAmount > 0 && (
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isCreditor
                              ? 'bg-gradient-to-r from-emerald-700 to-emerald-500'
                              : 'bg-gradient-to-r from-[#9A4D18] to-[#D98A3C]'
                          }`}
                          style={{ width: `${paidPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>
                          {db.paidProgressLabel}{' '}
                          <span className="mivra-mono font-semibold text-[var(--text-primary)]">
                            {maskValue(formatAmount(paidAmount))} {settings.currencySymbol}
                          </span>
                        </span>
                        <span className="mivra-mono font-semibold">{paidPct}%</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                {!isSettled ? (
                  <button
                    type="button"
                    onClick={() => openSettleModal(debt)}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-[#52270A] hover:bg-[#6A3410] active:scale-[0.98] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-[#C87D3B]/35 transition-all"
                  >
                    <CheckCircle2 size={16} className="text-[#D98A3C]" />
                    <span>{db.settleAction}</span>
                  </button>
                ) : (
                  <div className="pt-1 flex items-center justify-between text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)]">
                    <span>
                      {db.settledOnLabel}{' '}
                      {debt.settledAt ? formatDisplayDate(debt.settledAt.slice(0, 10)) : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(debt.id)}
                      className="min-h-[36px] px-2.5 rounded-xl text-red-500 hover:bg-red-500/10 font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Trash2 size={14} />
                      <span>{td.delete}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Debt Bottom Sheet */}
      <CustomModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingDebt ? db.editDebtTitle : db.newDebtTitle}
        footer={
          <div className="flex items-center gap-2.5">
            {editingDebt && (
              <button
                type="button"
                onClick={() => setDeleteTargetId(editingDebt.id)}
                aria-label={td.delete}
                className="min-h-[48px] min-w-[48px] px-3.5 rounded-2xl bg-red-500/12 text-red-500 hover:bg-red-500/20 flex items-center justify-center transition-colors"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmitDebt}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {td.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Type Switcher */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {db.typeLabel}
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--bg-surface-alt)]">
              <button
                type="button"
                onClick={() => setFormType('creditor')}
                className={`min-h-[44px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  formType === 'creditor'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <ArrowDownLeft size={15} />
                <span className="truncate">{db.creditorOption}</span>
              </button>
              <button
                type="button"
                onClick={() => setFormType('debtor')}
                className={`min-h-[44px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  formType === 'debtor'
                    ? 'bg-[#52270A] text-white shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <ArrowUpRight size={15} />
                <span className="truncate">{db.debtorOption}</span>
              </button>
            </div>
          </div>

          {/* Person Name */}
          <div className="space-y-1.5">
            <label
              htmlFor={`debt_party_${uid}`}
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {db.personNameLabel}
            </label>
            <input
              id={`debt_party_${uid}`}
              name={`dirham_entry_field_${uid.replace(/:/g, '')}`}
              type="text"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder={db.personNamePlaceholder}
              autoFocus
              autoComplete="one-time-code"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-autocomplete="none"
              data-lpignore="true"
              data-form-type="other"
              className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#C87D3B]"
            />
          </div>

          <AmountInput
            label={td.amount}
            value={formAmount}
            onChange={setFormAmount}
            currencySymbol={settings.currencySymbol}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                {db.dateLabel}
              </span>
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className="w-full min-h-[46px] px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] flex items-center justify-between text-sm font-semibold text-[var(--text-primary)] hover:border-[#C87D3B] transition-colors"
              >
                <span>{formatDisplayDate(formDate)}</span>
                <CalendarDays size={16} className="text-[var(--mivra-copper-bright)]" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`debt_note_${uid}`}
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {db.noteLabel}
              </label>
              <input
                id={`debt_note_${uid}`}
                name={`dirham_debtnote_${uid.replace(/:/g, '')}`}
                type="text"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder={db.notePlaceholder}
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
          </div>
        </div>
      </CustomModal>

      {/* Custom Date Picker Modal (Stacked Back Guard) */}
      <CustomModal
        isOpen={datePickerOpen}
        onClose={() => setDatePickerOpen(false)}
        title={db.dateLabel}
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFormDate(todayIso);
                setDatePickerOpen(false);
              }}
              className={`min-h-[44px] rounded-2xl text-xs font-bold border ${
                formDate === todayIso
                  ? 'bg-[#52270A] text-white border-[#C87D3B]'
                  : 'bg-[var(--bg-surface-alt)] border-[var(--border-subtle)]'
              }`}
            >
              {td.todayGroup}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormDate(yesterdayIso);
                setDatePickerOpen(false);
              }}
              className={`min-h-[44px] rounded-2xl text-xs font-bold border ${
                formDate === yesterdayIso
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
                  setFormDate(d.iso);
                  setDatePickerOpen(false);
                }}
                className={`min-h-[40px] rounded-xl text-xs font-bold mivra-mono transition-colors ${
                  formDate === d.iso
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

      {/* Partial / Full Settlement Sheet */}
      <CustomModal
        isOpen={settleDebt !== null}
        onClose={() => setSettleDebtId(null)}
        title={db.settleModalTitle}
        subtitle={
          settleDebt
            ? `${settleDebt.personName} · ${db.remainingLabel}: ${maskValue(
                formatAmount(settleDebt.remainingAmount)
              )} ${settings.currencySymbol}`
            : undefined
        }
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setSettleDebtId(null)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleConfirmSettle}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {db.confirmSettleBtn}
            </button>
          </div>
        }
      >
        {settleDebt && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSettleAmount(settleDebt.remainingAmount)}
              className="w-full min-h-[44px] px-4 rounded-2xl border border-[#C87D3B]/45 bg-[#52270A]/12 dark:bg-[#C87D3B]/15 hover:border-[#C87D3B] text-xs font-bold text-[var(--text-primary)] flex items-center justify-between transition-colors"
            >
              <span>{db.fullSettlementBtn}</span>
              <span className="mivra-mono text-[var(--mivra-copper-bright)]">
                {maskValue(formatAmount(settleDebt.remainingAmount))} {settings.currencySymbol}
              </span>
            </button>

            <div className="space-y-1">
              <AmountInput
                label={td.amount}
                value={settleAmount}
                onChange={setSettleAmount}
                currencySymbol={settings.currencySymbol}
                autoFocus
              />
              <p className="text-[11px] text-[var(--text-muted)]">{db.partialHint}</p>
              {settleAmount > settleDebt.remainingAmount && (
                <p className="text-xs font-semibold text-red-500">
                  {db.exceedsDebtRemaining}
                </p>
              )}
            </div>

            {/* Optional Balance Sync Toggle */}
            <div className="space-y-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={settleRouting !== 'ledger_only'}
                disabled={!canSyncBalance}
                onClick={() => {
                  if (settleRouting !== 'ledger_only') {
                    setSettleRouting('ledger_only');
                  } else if (activeCycle) {
                    setSettleRouting('today');
                  } else if (savings.length > 0) {
                    setSettleRouting('savings');
                    if (!settlePotId && savings[0]) {
                      setSettlePotId(savings[0].id);
                    }
                  }
                }}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] flex items-center justify-between gap-3 text-start disabled:opacity-50 transition-colors"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-[var(--text-primary)]">
                    {db.syncToggleLabel}
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5">
                    {settleRouting === 'ledger_only'
                      ? db.routingLedgerOnly
                      : settleRouting === 'today'
                      ? settleDebt.type === 'creditor'
                        ? db.routingTodayCreditor
                        : db.routingTodayDebtor
                      : settleDebt.type === 'creditor'
                      ? db.routingSavingsCreditor
                      : db.routingSavingsDebtor}
                  </span>
                </div>
                <span
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    settleRouting !== 'ledger_only'
                      ? 'bg-[#C87D3B] justify-end'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-strong)] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </span>
              </button>

              {settleRouting !== 'ledger_only' && (
                <div className="space-y-2 pt-0.5">
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {db.syncTargetLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {activeCycle && (
                      <button
                        type="button"
                        onClick={() => setSettleRouting('today')}
                        className={`min-h-[44px] px-3 py-2 rounded-2xl border text-center text-xs font-bold transition-colors ${
                          settleRouting === 'today'
                            ? 'border-[#C87D3B] bg-[#52270A] text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {db.syncTodayChip}
                      </button>
                    )}

                    {savings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettleRouting('savings');
                          if (!settlePotId && savings[0]) {
                            setSettlePotId(savings[0].id);
                          }
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-2xl border text-center text-xs font-bold transition-colors ${
                          settleRouting === 'savings'
                            ? 'border-[#C87D3B] bg-[#52270A] text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {db.syncSavingsChip}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {settleRouting === 'savings' && (
                <div className="space-y-1.5 pt-1">
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {db.selectPotLabel}
                  </span>
                  <div className="space-y-1.5">
                    {savings.map((pot) => {
                      const insufficient =
                        settleDebt.type === 'debtor' && pot.balance < settleAmount;
                      const selected = pot.id === settlePotId;
                      return (
                        <button
                          key={pot.id}
                          type="button"
                          disabled={settleDebt.type === 'debtor' && pot.balance <= 0}
                          onClick={() => setSettlePotId(pot.id)}
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2 text-start transition-colors disabled:opacity-40 ${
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
                            <span className="text-xs font-semibold truncate text-[var(--text-primary)]">
                              {pot.name}
                            </span>
                          </div>
                          <span
                            className={`text-xs mivra-mono font-bold shrink-0 ${
                              insufficient ? 'text-red-500' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {maskValue(formatAmount(pot.balance))} {settings.currencySymbol}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Optional Note */}
            <div className="space-y-1.5">
              <label
                htmlFor={`settle_note_${uid}`}
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {db.noteLabel}
              </label>
              <input
                id={`settle_note_${uid}`}
                name={`dirham_settlenote_${uid.replace(/:/g, '')}`}
                type="text"
                value={settleNote}
                onChange={(e) => setSettleNote(e.target.value)}
                placeholder={db.notePlaceholder}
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
        )}
      </CustomModal>

      {/* Payment Log History Modal */}
      <CustomModal
        isOpen={historyDebt !== null}
        onClose={() => setHistoryDebtId(null)}
        title={db.paymentHistoryTitle}
        subtitle={
          historyDebt
            ? `${historyDebt.personName} · ${maskValue(
                formatAmount(historyDebt.originalAmount)
              )} ${settings.currencySymbol}`
            : undefined
        }
        footer={
          <button
            type="button"
            onClick={() => setHistoryDebtId(null)}
            className="w-full min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
          >
            {td.close}
          </button>
        }
      >
        {!historyDebt || historyDebt.payments.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] text-center py-6">
            {db.noPaymentsYet}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {historyDebt.payments.map((pmt) => {
              const routeLabel =
                pmt.routing === 'today'
                  ? historyDebt.type === 'creditor'
                    ? db.routingTodayCreditor
                    : db.routingTodayDebtor
                  : pmt.routing === 'savings'
                  ? historyDebt.type === 'creditor'
                    ? db.routingSavingsCreditor
                    : db.routingSavingsDebtor
                  : db.routingLedgerOnly;
              return (
                <div
                  key={pmt.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                      {pmt.note || routeLabel}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {formatDisplayDate(pmt.date)} · {routeLabel}
                    </div>
                  </div>
                  <div className="mivra-mono text-xs sm:text-sm font-bold text-emerald-500 shrink-0">
                    {maskValue(formatAmount(pmt.amount))} {settings.currencySymbol}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CustomModal>

      {/* Delete Debt Confirm Modal */}
      <ConfirmModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) {
            onDeleteDebt(deleteTargetId);
            setFormOpen(false);
          }
        }}
        title={db.deleteDebtTitle}
        message={db.deleteDebtBody}
        confirmLabel={td.delete}
        cancelLabel={td.cancel}
        destructive
      />
    </div>
  );
};
