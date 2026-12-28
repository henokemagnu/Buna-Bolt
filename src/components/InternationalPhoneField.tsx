import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import {
  filterPhoneCountries,
  formatSubscriberDigits,
  type PhoneCountryTemplate,
} from '../services/phoneFormat';

export type PhoneAvailabilityState = 'idle' | 'checking' | 'available' | 'taken';

interface CountryDialCodeOverlayProps {
  selectedIso: string;
  onSelectTemplate: (template: PhoneCountryTemplate) => void;
  onClose: () => void;
  title?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  testIdPrefix?: string;
}

export function CountryDialCodeOverlay({
  selectedIso,
  onSelectTemplate,
  onClose,
  title = 'Select Country',
  searchPlaceholder = 'Search country, ISO, or +code',
  emptyLabel = 'No matching countries found',
  testIdPrefix = 'auth-phone-country',
}: CountryDialCodeOverlayProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const filteredCountries = useMemo(
    () => filterPhoneCountries(searchQuery),
    [searchQuery],
  );

  useEffect(() => {
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      data-testid={`${testIdPrefix}-overlay`}
      className="flex flex-col h-full min-h-0 gap-3"
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to phone entry"
          data-testid={`${testIdPrefix}-back-btn`}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] text-[#fde68a] flex items-center justify-center cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <h2 className="font-laser uppercase text-xl text-[#fde047] leading-none whitespace-nowrap">
          {title}
        </h2>

        <div className="w-11 h-11 shrink-0" />
      </div>

      {/* Search Input */}
      <div className="relative shrink-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#fde68a]/55"
        />
        <input
          ref={searchInputRef}
          type="text"
          inputMode="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-testid={`${testIdPrefix}-search`}
          aria-label="Search country, ISO code, or dial code"
          placeholder={searchPlaceholder}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full h-[46px] rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none pl-9 pr-11 text-sm font-semibold text-[#fff8eb] placeholder:text-[#fde68a]/40"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              searchInputRef.current?.focus();
            }}
            aria-label="Clear search"
            data-testid={`${testIdPrefix}-search-clear`}
            className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 min-w-[40px] min-h-[40px] rounded-lg text-[#fde68a]/65 hover:text-[#fde047] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable 230+ Country List */}
      <ul
        role="listbox"
        aria-label="Select country dial code"
        data-testid={`${testIdPrefix}-list`}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1 space-y-1"
      >
        {filteredCountries.length === 0 ? (
          <li
            data-testid={`${testIdPrefix}-empty`}
            className="py-10 px-4 text-center text-sm font-semibold text-[#fde68a]/65"
          >
            {emptyLabel}
          </li>
        ) : (
          filteredCountries.map((tpl) => {
            const isSelected = tpl.iso === selectedIso;
            return (
              <li key={tpl.iso} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-opt-${tpl.iso}`}
                  onClick={() => onSelectTemplate(tpl)}
                  className={`w-full min-h-[46px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#381d0e] border border-[#f59e0b]/70 text-[#fde047]'
                      : 'border border-transparent text-[#fef3c7] hover:bg-[#1a0d05]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span aria-hidden="true" className="text-lg leading-none shrink-0">
                      {tpl.flag}
                    </span>
                    <span className="text-sm font-semibold truncate">{tpl.name}</span>
                    <span className="text-[11px] font-medium text-[#fde68a]/45 uppercase shrink-0">
                      {tpl.iso}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-[#fcd34d] shrink-0">
                    +{tpl.dialCode}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

interface InternationalPhoneFieldProps {
  id: string;
  label: React.ReactNode;
  required?: boolean;
  template: PhoneCountryTemplate;
  value: string;
  onChange: (formattedSubscriberDigits: string) => void;
  onBlur?: () => void;
  onOpenCountryPicker: () => void;
  countryPickerExpanded?: boolean;
  disabled?: boolean;
  error?: string | null;
  availability?: PhoneAvailabilityState;
  checkingLabel?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  labelClassName?: string;
  countryBtnTestId: string;
  inputTestId: string;
  errorTestId?: string;
  availableTestId?: string;
  autoComplete?: string;
}

export function InternationalPhoneField({
  id,
  label,
  required = true,
  template,
  value,
  onChange,
  onBlur,
  onOpenCountryPicker,
  countryPickerExpanded = false,
  disabled = false,
  error = null,
  availability = 'idle',
  checkingLabel = 'Checking...',
  inputRef,
  labelClassName = 'block text-xs font-bold text-[#fcd34d]',
  countryBtnTestId,
  inputTestId,
  errorTestId,
  availableTestId,
  autoComplete = 'tel-national',
}: InternationalPhoneFieldProps) {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatSubscriberDigits(e.target.value, template);
    onChange(formatted);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label htmlFor={id} className={labelClassName}>
          {label}
          {required && (
            <>
              {' '}
              <span aria-hidden="true" className="text-[#fbbf24]">
                *
              </span>
            </>
          )}
        </label>
        {availability === 'checking' && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#fde68a]/70">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>{checkingLabel}</span>
          </span>
        )}
        {availability === 'available' && !error && (
          <span
            data-testid={availableTestId}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4ade80]"
          >
            <CheckCircle2 className="w-3 h-3" />
          </span>
        )}
      </div>

      <div className="relative flex items-stretch gap-2">
        <button
          type="button"
          disabled={disabled}
          data-testid={countryBtnTestId}
          aria-haspopup="listbox"
          aria-expanded={countryPickerExpanded}
          aria-label={`Selected country code ${template.name} +${template.dialCode}`}
          onClick={onOpenCountryPicker}
          className={`shrink-0 h-[46px] px-2.5 rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border ${
            error
              ? 'border-[#f87171]'
              : 'border-[#78350f] focus:border-[#f59e0b]'
          } focus:outline-none flex items-center gap-1.5 text-sm font-bold text-[#fff8eb] tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-60`}
        >
          <span aria-hidden="true" className="text-base leading-none">
            {template.flag}
          </span>
          <span>+{template.dialCode}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#fde68a]/70" />
        </button>

        <input
          ref={inputRef}
          id={id}
          data-testid={inputTestId}
          type="tel"
          required={required}
          inputMode="tel"
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          placeholder={template.placeholder}
          value={value}
          onChange={handleInputChange}
          onBlur={onBlur}
          disabled={disabled}
          className={`flex-1 min-w-0 h-[46px] rounded-xl bg-[#1a0d05] border ${
            error
              ? 'border-[#f87171] focus:border-[#f87171]'
              : 'border-[#78350f] focus:border-[#f59e0b]'
          } focus:outline-none px-3 font-mono text-base font-bold tracking-wide text-[#fff8eb] placeholder:text-[#fde68a]/30 tabular-nums`}
        />
      </div>

      <div className="mt-1 text-[11px] font-medium text-[#fde68a]/65 tabular-nums">
        +{template.dialCode} {template.placeholder}
      </div>

      {error && (
        <div role="alert" data-testid={errorTestId} className="mt-1">
          <p className="flex items-start gap-1.5 text-xs font-bold text-[#f87171] leading-snug">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </p>
        </div>
      )}
    </div>
  );
}
