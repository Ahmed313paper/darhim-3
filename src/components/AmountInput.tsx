import React, { useId } from 'react';
import { appendThreeZeros, formatAmount, parseAmountInput } from '../utils/cycleEngine';

interface AmountInputProps {
  label: string;
  value: number;
  onChange: (nextAmount: number) => void;
  currencySymbol: string;
  placeholder?: string;
  autoFocus?: boolean;
  allowDecimal?: boolean;
}

/**
 * Rule 8 & Rule 12:
 * - Auto-formats thousands with commas (e.g. 25,000)
 * - Dedicated `000` quick button so typing `5` + tapping `000` enters `5,000` immediately
 * - Strict autofill/autocomplete suppression
 */
export const AmountInput: React.FC<AmountInputProps> = ({
  label,
  value,
  onChange,
  currencySymbol,
  placeholder = '0',
  autoFocus = false,
  allowDecimal = false,
}) => {
  const uid = useId();
  const displayValue = value > 0 ? formatAmount(value, allowDecimal ? 2 : 0) : '';

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw.trim()) {
      onChange(0);
      return;
    }
    const parsed = parseAmountInput(raw);
    onChange(parsed);
  };

  const handleTapThreeZeros = () => {
    const nextFormatted = appendThreeZeros(displayValue || '1');
    const parsed = parseAmountInput(nextFormatted);
    onChange(parsed);
  };

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={`amt_${uid}`}
        className="block text-xs font-semibold text-[var(--text-secondary)]"
      >
        {label}
      </label>
      <div className="flex items-stretch gap-2">
        <div className="relative flex-1 flex items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] focus-within:border-[#C87D3B] focus-within:ring-2 focus-within:ring-[#C87D3B]/25 transition-all">
          <input
            id={`amt_${uid}`}
            name={`dirham_entry_num_${uid.replace(/:/g, '')}`}
            type="text"
            inputMode={allowDecimal ? 'decimal' : 'numeric'}
            value={displayValue}
            onChange={handleTextChange}
            placeholder={placeholder}
            autoFocus={autoFocus}
            autoComplete="one-time-code"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-autocomplete="none"
            data-lpignore="true"
            data-form-type="other"
            dir="ltr"
            className="w-full min-h-[52px] px-4 bg-transparent text-lg font-bold mivra-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none text-start"
          />
          <span className="px-3.5 text-sm font-bold text-[var(--mivra-copper-bright)] shrink-0">
            {currencySymbol}
          </span>
        </div>

        <button
          type="button"
          onClick={handleTapThreeZeros}
          aria-label="Add 000"
          className="min-h-[52px] min-w-[68px] px-3 rounded-2xl bg-[#52270A] hover:bg-[#6B340F] active:scale-[0.97] text-white font-bold text-sm mivra-mono border border-[#C87D3B]/40 transition-all shrink-0"
        >
          000
        </button>
      </div>
    </div>
  );
};
