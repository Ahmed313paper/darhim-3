import React, { useId, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AppSettings,
  CycleRecord,
  PotAccent,
  SavingsPot,
} from '../types/dirham';
import { COPY } from '../utils/i18n';
import {
  calculateTotalSavings,
  formatAmount,
  parseIsoDate,
} from '../utils/cycleEngine';
import { AmountInput } from './AmountInput';
import { CategoryIcon, POT_ICON_KEYS } from './CategoryIcon';
import { ConfirmModal, CustomModal } from './CustomModal';

interface SavingsTabProps {
  settings: AppSettings;
  pots: SavingsPot[];
  activeCycle: CycleRecord | null;
  todayIso: string;
  onSavePot: (pot: Omit<SavingsPot, 'id' | 'createdAt' | 'updatedAt' | 'entries'> & { id?: string }) => void;
  onDeletePot: (potId: string) => void;
  onDepositPot: (potId: string, amount: number, note: string) => void;
  onWithdrawPot: (
    potId: string,
    amount: number,
    note: string,
    options: { transferToToday: boolean; remindReplenish: boolean }
  ) => void;
  onNotify: (msg: string) => void;
}

const ACCENT_STYLES: Record<
  PotAccent,
  { badgeBg: string; badgeText: string; bar: string; dot: string }
> = {
  copper: {
    badgeBg: 'bg-[#C87D3B]/18',
    badgeText: 'text-[#D98A3C]',
    bar: 'from-[#9A4D18] to-[#D98A3C]',
    dot: 'bg-[#C87D3B]',
  },
  espresso: {
    badgeBg: 'bg-[#52270A]/30 dark:bg-[#52270A]/65',
    badgeText: 'text-[#C87D3B] dark:text-[#F5EAE0]',
    bar: 'from-[#52270A] to-[#9A4D18]',
    dot: 'bg-[#52270A]',
  },
  emerald: {
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-600 dark:text-emerald-400',
    bar: 'from-emerald-700 to-emerald-500',
    dot: 'bg-emerald-500',
  },
  amber: {
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-700 dark:text-amber-400',
    bar: 'from-amber-700 to-amber-500',
    dot: 'bg-amber-500',
  },
};

export const SavingsTab: React.FC<SavingsTabProps> = ({
  settings,
  pots,
  activeCycle,
  todayIso,
  onSavePot,
  onDeletePot,
  onDepositPot,
  onWithdrawPot,
  onNotify,
}) => {
  const t = COPY[settings.language];
  const sv = t.savings;
  const td = t.today;
  const uid = useId();
  const masked = settings.privacyHidden;
  const maskValue = (val: string) => (masked ? '•••••' : val);

  const totalSavings = useMemo(() => calculateTotalSavings(pots), [pots]);

  // Create / Edit Pot Modal
  const [potModalOpen, setPotModalOpen] = useState(false);
  const [editingPot, setEditingPot] = useState<SavingsPot | null>(null);
  const [potName, setPotName] = useState('');
  const [potTarget, setPotTarget] = useState<number>(0);
  const [potIcon, setPotIcon] = useState<string>('shield');
  const [potAccent, setPotAccent] = useState<PotAccent>('copper');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Deposit / Withdraw Modal
  const [txPot, setTxPot] = useState<SavingsPot | null>(null);
  const [txMode, setTxMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [txAmount, setTxAmount] = useState<number>(0);
  const [txNote, setTxNote] = useState<string>('');
  const [transferToToday, setTransferToToday] = useState<boolean>(false);
  const [remindReplenish, setRemindReplenish] = useState<boolean>(false);

  // History Drawer Modal
  const [historyPotId, setHistoryPotId] = useState<string | null>(null);
  const historyPot = useMemo(
    () => pots.find((p) => p.id === historyPotId) || null,
    [pots, historyPotId]
  );

  const openCreatePot = () => {
    setEditingPot(null);
    setPotName('');
    setPotTarget(0);
    setPotIcon('shield');
    setPotAccent('copper');
    setPotModalOpen(true);
  };

  const openEditPot = (pot: SavingsPot) => {
    setEditingPot(pot);
    setPotName(pot.name);
    setPotTarget(pot.targetAmount || 0);
    setPotIcon(pot.icon);
    setPotAccent(pot.accent || 'copper');
    setPotModalOpen(true);
  };

  const handleSubmitPot = () => {
    const cleanName = potName.trim();
    if (!cleanName) {
      onNotify(sv.enterPotName);
      return;
    }
    onSavePot({
      id: editingPot?.id,
      name: cleanName,
      targetAmount: potTarget > 0 ? Math.round(potTarget) : undefined,
      balance: editingPot ? editingPot.balance : 0,
      icon: potIcon,
      accent: potAccent,
    });
    setPotModalOpen(false);
    onNotify(sv.savedPotToast);
  };

  const openTxModal = (pot: SavingsPot, mode: 'deposit' | 'withdraw') => {
    setTxPot(pot);
    setTxMode(mode);
    setTxAmount(0);
    setTxNote('');
    setTransferToToday(false);
    setRemindReplenish(false);
  };

  const handleSubmitTx = () => {
    if (!txPot) return;
    if (txAmount <= 0) {
      onNotify(td.enterValidAmount);
      return;
    }
    if (txMode === 'deposit') {
      onDepositPot(txPot.id, Math.round(txAmount), txNote.trim());
      setTxPot(null);
      onNotify(sv.depositDoneToast);
      return;
    }

    if (txAmount > txPot.balance) {
      onNotify(sv.insufficientPot);
      return;
    }

    onWithdrawPot(txPot.id, Math.round(txAmount), txNote.trim(), {
      transferToToday: transferToToday && activeCycle !== null,
      remindReplenish: transferToToday && remindReplenish && activeCycle !== null,
    });
    setTxPot(null);
    onNotify(transferToToday ? td.bridgeDoneToast : sv.withdrawDoneToast);
  };

  const formatEntryDate = (iso: string) => {
    if (iso === todayIso) return td.todayGroup;
    const d = parseIsoDate(iso);
    return new Intl.DateTimeFormat(settings.language === 'ar' ? 'ar-IQ' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(d);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Total Savings Hero Card */}
      <section className="relative overflow-hidden rounded-3xl bg-[#52270A] text-white p-5 sm:p-6 border border-[#C87D3B]/35 shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 -end-14 w-44 h-44 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -start-12 w-40 h-40 rounded-full border border-white/8"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#F5EAE0]/80">
              {sv.totalSavedLabel}
            </div>
            <div className="flex items-baseline gap-2">
              <span
                dir="ltr"
                className="mivra-mono text-3xl sm:text-4xl font-bold tracking-tight text-white"
              >
                {maskValue(formatAmount(totalSavings))}
              </span>
              <span className="text-sm font-bold text-[#D98A3C]">
                {settings.currencySymbol}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#F5EAE0]/85 pt-0.5">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#D98A3C]" />
                <span>{sv.isolatedBadge}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <span className="mivra-mono">{pots.length}</span> {sv.activePotsLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreatePot}
            className="min-h-[48px] px-5 rounded-2xl bg-[#D98A3C] hover:bg-[#C87D3B] active:scale-[0.98] text-[#140C07] font-bold text-sm flex items-center justify-center gap-2 shrink-0 transition-all shadow-sm"
          >
            <Plus size={18} strokeWidth={2.5} />
            <span>{sv.addPotCta}</span>
          </button>
        </div>
      </section>

      {/* Savings Pots Grid or Empty State */}
      {pots.length === 0 ? (
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-7 text-center space-y-3 max-w-xl mx-auto">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--mivra-copper-bright)] flex items-center justify-center">
            <ShieldCheck size={26} />
          </div>
          <h2 className="mivra-display text-base font-bold text-[var(--text-primary)]">
            {sv.emptyTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {sv.emptyBody}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {pots.map((pot) => {
            const style = ACCENT_STYLES[pot.accent || 'copper'];
            const hasTarget = Boolean(pot.targetAmount && pot.targetAmount > 0);
            const pct =
              hasTarget && pot.targetAmount
                ? Math.min(100, Math.round((pot.balance / pot.targetAmount) * 100))
                : 0;

            return (
              <article
                key={pot.id}
                className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top row: Icon + Name + Edit/History */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${style.badgeBg} ${style.badgeText}`}
                      >
                        <CategoryIcon iconKey={pot.icon} size={20} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="mivra-display text-base font-bold text-[var(--text-primary)] truncate">
                          {pot.name}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {hasTarget && pot.targetAmount
                            ? `${sv.targetLabel} ${maskValue(formatAmount(pot.targetAmount))} ${
                                settings.currencySymbol
                              } · ${pct}%`
                            : sv.openEndedLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryPotId(pot.id)}
                        aria-label={`${sv.historyCta} ${pot.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors"
                      >
                        <History size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditPot(pot)}
                        aria-label={`${td.edit} ${pot.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors"
                      >
                        <Pencil size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Balance Display */}
                  <div className="flex items-baseline gap-1.5">
                    <span
                      dir="ltr"
                      className="mivra-mono text-2xl sm:text-3xl font-bold text-[var(--text-primary)]"
                    >
                      {maskValue(formatAmount(pot.balance))}
                    </span>
                    <span className="text-xs font-bold text-[var(--mivra-copper-bright)]">
                      {settings.currencySymbol}
                    </span>
                  </div>

                  {/* Optional Target Progress Bar */}
                  {hasTarget && (
                    <div className="h-2 w-full rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${style.bar} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Pot Action Buttons */}
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openTxModal(pot, 'deposit')}
                    className="flex-1 min-h-[46px] px-3 rounded-2xl bg-[#52270A] hover:bg-[#6A3410] active:scale-[0.98] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 border border-[#C87D3B]/35 transition-all"
                  >
                    <Plus size={16} />
                    <span>{sv.depositCta}</span>
                  </button>
                  <button
                    type="button"
                    disabled={pot.balance <= 0}
                    onClick={() => openTxModal(pot, 'withdraw')}
                    className="flex-1 min-h-[46px] px-3 rounded-2xl bg-[var(--bg-surface-alt)] hover:border-[#C87D3B] border border-[var(--border-strong)] text-[var(--text-primary)] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors"
                  >
                    <ArrowUpRight size={16} className="text-[var(--mivra-copper-bright)]" />
                    <span>{sv.withdrawCta}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Pot Modal */}
      <CustomModal
        isOpen={potModalOpen}
        onClose={() => setPotModalOpen(false)}
        title={editingPot ? sv.editPotTitle : sv.newPotTitle}
        footer={
          <div className="flex items-center gap-2.5">
            {editingPot && (
              <button
                type="button"
                onClick={() => setDeleteTargetId(editingPot.id)}
                aria-label={sv.deletePotCta}
                className="min-h-[48px] min-w-[48px] px-3.5 rounded-2xl bg-red-500/12 text-red-500 hover:bg-red-500/20 flex items-center justify-center transition-colors"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPotModalOpen(false)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmitPot}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {td.save}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`vault_title_${uid}`}
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {sv.potNameLabel}
            </label>
            <input
              id={`vault_title_${uid}`}
              name={`dirham_vault_field_${uid.replace(/:/g, '')}`}
              type="text"
              value={potName}
              onChange={(e) => setPotName(e.target.value)}
              placeholder={sv.potNamePlaceholder}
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

          <div className="space-y-1">
            <AmountInput
              label={sv.targetOptionalLabel}
              value={potTarget}
              onChange={setPotTarget}
              currencySymbol={settings.currencySymbol}
              placeholder="0"
            />
            <p className="text-[11px] text-[var(--text-muted)]">{sv.targetOptionalHint}</p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {sv.iconLabel}
            </span>
            <div className="grid grid-cols-5 gap-2">
              {POT_ICON_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPotIcon(key)}
                  aria-label={key}
                  className={`min-h-[44px] rounded-xl flex items-center justify-center border transition-colors ${
                    potIcon === key
                      ? 'bg-[#52270A] text-white border-[#C87D3B]'
                      : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <CategoryIcon iconKey={key} size={18} />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              {sv.accentLabel}
            </span>
            <div className="grid grid-cols-4 gap-2">
              {(['copper', 'espresso', 'emerald', 'amber'] as PotAccent[]).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setPotAccent(acc)}
                  className={`min-h-[42px] px-2 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                    potAccent === acc
                      ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${ACCENT_STYLES[acc].dot}`} />
                  <span className="truncate">{sv.accents[acc]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </CustomModal>

      {/* Deposit / Withdraw Sheet */}
      <CustomModal
        isOpen={txPot !== null}
        onClose={() => setTxPot(null)}
        title={txMode === 'deposit' ? sv.depositModalTitle : sv.withdrawModalTitle}
        subtitle={
          txPot
            ? `${txPot.name} · ${maskValue(formatAmount(txPot.balance))} ${settings.currencySymbol}`
            : undefined
        }
        footer={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setTxPot(null)}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--border-strong)] text-sm font-semibold"
            >
              {td.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmitTx}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#52270A] hover:bg-[#6A3410] text-white text-sm font-bold border border-[#C87D3B]/40"
            >
              {txMode === 'deposit' ? sv.depositCta : sv.withdrawCta}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <AmountInput
            label={td.amount}
            value={txAmount}
            onChange={setTxAmount}
            currencySymbol={settings.currencySymbol}
            autoFocus
          />

          {txMode === 'withdraw' && activeCycle && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setTransferToToday(false)}
                  className={`min-h-[46px] px-3.5 py-2.5 rounded-2xl border text-start text-xs font-bold transition-colors ${
                    !transferToToday
                      ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                  }`}
                >
                  {sv.withdrawDirectLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setTransferToToday(true)}
                  className={`min-h-[54px] px-3.5 py-2.5 rounded-2xl border text-start transition-colors ${
                    transferToToday
                      ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="text-xs font-bold">{sv.withdrawToTodayLabel}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {sv.withdrawToTodayHint}
                  </div>
                </button>
              </div>

              {transferToToday && (
                <button
                  type="button"
                  onClick={() => setRemindReplenish((v) => !v)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-[var(--bg-surface-alt)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-start"
                >
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {td.bridgeReminderToggle}
                  </span>
                  <span
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                      remindReplenish
                        ? 'bg-[#C87D3B] justify-end'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-strong)] justify-start'
                    }`}
                  >
                    <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor={`sv_note_${uid}`}
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {sv.noteLabel}
            </label>
            <input
              id={`sv_note_${uid}`}
              name={`dirham_svnote_${uid.replace(/:/g, '')}`}
              type="text"
              value={txNote}
              onChange={(e) => setTxNote(e.target.value)}
              placeholder={sv.notePlaceholder}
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

      {/* Pot Transaction History Drawer */}
      <CustomModal
        isOpen={historyPot !== null}
        onClose={() => setHistoryPotId(null)}
        title={sv.historyTitle}
        subtitle={
          historyPot
            ? `${historyPot.name} · ${maskValue(formatAmount(historyPot.balance))} ${
                settings.currencySymbol
              }`
            : undefined
        }
        footer={
          <button
            type="button"
            onClick={() => setHistoryPotId(null)}
            className="w-full min-h-[46px] rounded-2xl bg-[#52270A] text-white text-sm font-bold"
          >
            {td.close}
          </button>
        }
      >
        {!historyPot || historyPot.entries.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] text-center py-6">
            {sv.emptyHistory}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {historyPot.entries.map((entry) => {
              const isDep = entry.type === 'deposit';
              return (
                <div
                  key={entry.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isDep
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-[#C87D3B]/18 text-[var(--mivra-copper-bright)]'
                      }`}
                    >
                      {isDep ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                        {entry.note ||
                          (isDep
                            ? sv.manualDepositDefaultNote
                            : sv.manualWithdrawDefaultNote)}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {formatEntryDate(entry.date)}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`mivra-mono text-xs sm:text-sm font-bold flex items-center gap-1 shrink-0 ${
                      isDep ? 'text-emerald-500' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    <span dir="ltr">
                      {isDep ? '+' : '-'}
                      {maskValue(formatAmount(entry.amount))}
                    </span>
                    <span>{settings.currencySymbol}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CustomModal>

      {/* Delete Pot Confirmation */}
      <ConfirmModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) {
            onDeletePot(deleteTargetId);
            setPotModalOpen(false);
          }
        }}
        title={sv.deletePotTitle}
        message={sv.deletePotBody}
        confirmLabel={td.delete}
        cancelLabel={td.cancel}
        destructive
      />
    </div>
  );
};
