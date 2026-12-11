import React, { useEffect } from 'react';
import { X, Check } from 'lucide-react';
import { useHistoryBackGuard } from '../hooks/useHistoryBackGuard';

interface CustomModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Rule 7 & Rule 3: 100% Custom MIVRA Bottom Sheet (mobile) / Dialog (desktop)
 * Wired with Multi-Step Android Back Guard.
 */
export const CustomModal: React.FC<CustomModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'sm:max-w-lg',
}) => {
  useHistoryBackGuard(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[var(--text-muted)]/35" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="min-w-0">
            <h2 className="mivra-display text-base sm:text-lg font-bold truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={title ? `Close ${title}` : 'Close'}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {children}
        </div>

        {/* Pinned footer */}
        {footer && (
          <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
}) => {
  return (
    <CustomModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidthClass="sm:max-w-md"
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[46px] rounded-2xl border border-[var(--border-strong)] font-semibold text-sm text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`flex-1 min-h-[46px] rounded-2xl font-semibold text-sm text-white transition-colors ${
              destructive
                ? 'bg-red-700 hover:bg-red-600'
                : 'bg-[#52270A] hover:bg-[#6A3410]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
        {message}
      </p>
    </CustomModal>
  );
};

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
  sublabel?: string;
}

interface CustomPickerModalProps<T extends string | number> {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  options: PickerOption<T>[];
  selectedValue: T;
  onSelect: (value: T) => void;
  columns?: 1 | 5 | 7;
}

export function CustomPickerModal<T extends string | number>({
  isOpen,
  onClose,
  title,
  options,
  selectedValue,
  onSelect,
  columns = 1,
}: CustomPickerModalProps<T>) {
  return (
    <CustomModal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="sm:max-w-md">
      {columns === 1 ? (
        <div className="space-y-2">
          {options.map((opt) => {
            const active = opt.value === selectedValue;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
                className={`w-full min-h-[50px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-start transition-colors ${
                  active
                    ? 'border-[#C87D3B] bg-[#52270A]/15 dark:bg-[#C87D3B]/15 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 hover:bg-[var(--bg-surface-alt)] text-[var(--text-primary)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{opt.label}</div>
                  {opt.sublabel && (
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                      {opt.sublabel}
                    </div>
                  )}
                </div>
                {active && (
                  <span className="w-6 h-6 rounded-full bg-[#C87D3B] text-white flex items-center justify-center shrink-0">
                    <Check size={14} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className={`grid gap-2 ${
            columns === 7 ? 'grid-cols-7' : 'grid-cols-5'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === selectedValue;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
                className={`min-h-[44px] rounded-xl font-semibold text-sm mivra-mono transition-colors ${
                  active
                    ? 'bg-[#52270A] text-white ring-2 ring-[#C87D3B]'
                    : 'bg-[var(--bg-surface-alt)] text-[var(--text-primary)] hover:bg-[#52270A]/20'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </CustomModal>
  );
}
