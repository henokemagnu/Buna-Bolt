import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  type LanguageCode,
  type LanguageOption,
} from '../game/i18n';
import { CountryFlagIcon } from './CountryFlagIcon';

interface LanguageFlagDropdownProps {
  id?: string;
  value: LanguageCode;
  onChange: (code: LanguageCode) => void;
  ariaLabel: string;
  disabled?: boolean;
  variant?: 'compact' | 'field';
  placement?: 'bottom' | 'top';
  testId?: string;
  showGlobeIcon?: boolean;
  className?: string;
}

/**
 * Custom accessible language selector rendering crisp cross-platform country
 * flag images (with automatic offline emoji fallback) instead of native
 * <select><option> text where Windows renders monochrome letter codes.
 */
export function LanguageFlagDropdown({
  id,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  variant = 'compact',
  placement = 'bottom',
  testId,
  showGlobeIcon = true,
  className = '',
}: LanguageFlagDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const current: LanguageOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === value) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const handleSelect = (code: LanguageCode) => {
    setOpen(false);
    if (code !== value) {
      onChange(code);
    }
  };

  const isField = variant === 'field';
  const menuPositionClass =
    placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';

  return (
    <div
      ref={containerRef}
      className={`relative ${isField ? 'w-full' : 'shrink-0'} ${className}`}
    >
      <button
        id={id}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={
          isField
            ? `w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border px-2.5 text-xs font-bold text-[#fff8eb] focus:outline-none cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                open ? 'border-[#f59e0b]' : 'border-[#78350f]'
              }`
            : `flex items-center gap-1.5 rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border px-2.5 py-1.5 min-h-[38px] sm:min-h-[40px] text-xs font-bold text-[#fde68a] leading-none focus:outline-none cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                open ? 'border-[#f59e0b]' : 'border-[#78350f]'
              }`
        }
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {showGlobeIcon && !isField && (
            <Globe
              aria-hidden="true"
              className="pointer-events-none w-3.5 h-3.5 text-[#fcd34d] shrink-0"
            />
          )}
          <CountryFlagIcon
            isoCode={current.isoCode}
            fallbackEmoji={current.flag}
            label={current.englishName}
            className="w-5 h-3.5 rounded-[3px] object-cover ring-1 ring-white/30 shadow-sm shrink-0"
            emojiClassName="text-sm leading-none shrink-0"
          />
          <span className={isField ? 'truncate' : 'truncate max-w-[74px] sm:max-w-[92px]'}>
            {current.label}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`pointer-events-none w-3.5 h-3.5 text-[#fde68a]/75 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          data-testid={testId ? `${testId}-menu` : undefined}
          className={`absolute z-50 ${menuPositionClass} ${
            isField ? 'left-0 right-0' : 'right-0 min-w-[168px]'
          } max-h-[260px] overflow-y-auto rounded-2xl bg-[#1a0d05] border border-[#f59e0b]/80 p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.72)] space-y-0.5`}
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const isSelected = opt.code === value;
            return (
              <li key={opt.code} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  data-testid={testId ? `${testId}-option-${opt.code}` : undefined}
                  onClick={() => handleSelect(opt.code)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#3a1d0d] text-[#fde047] border border-[#facc15]/70'
                      : 'text-[#fff8eb] hover:bg-[#2c170b] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CountryFlagIcon
                      isoCode={opt.isoCode}
                      fallbackEmoji={opt.flag}
                      label={opt.englishName}
                      className="w-5 h-3.5 rounded-[3px] object-cover ring-1 ring-white/30 shadow-sm shrink-0"
                      emojiClassName="text-base leading-none shrink-0"
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {isSelected && (
                    <Check aria-hidden="true" className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
