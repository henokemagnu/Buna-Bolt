import React, { useEffect, useState } from 'react';

interface CountryFlagIconProps {
  isoCode?: string | null;
  fallbackEmoji: string;
  label?: string;
  className?: string;
  emojiClassName?: string;
  testId?: string;
}

/**
 * Renders a crisp cross-platform country flag image (flagcdn) so flags display
 * in full color on Windows as well as mobile/macOS, falling back cleanly to the
 * native Unicode emoji when offline or if no ISO code applies.
 */
export function CountryFlagIcon({
  isoCode,
  fallbackEmoji,
  label,
  className = 'w-5 h-3.5 rounded-[3px] object-cover ring-1 ring-white/30 shadow-sm shrink-0',
  emojiClassName = 'text-base leading-none shrink-0',
  testId,
}: CountryFlagIconProps) {
  const cleanIso = typeof isoCode === 'string' && /^[A-Za-z]{2}$/.test(isoCode.trim())
    ? isoCode.trim().toLowerCase()
    : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [cleanIso]);

  if (cleanIso && !imgFailed) {
    return (
      <img
        src={`https://flagcdn.com/w40/${cleanIso}.png`}
        srcSet={`https://flagcdn.com/w80/${cleanIso}.png 2x`}
        alt={label ?? cleanIso.toUpperCase()}
        title={label}
        data-testid={testId}
        onError={() => setImgFailed(true)}
        loading="eager"
        decoding="async"
        className={className}
      />
    );
  }

  return (
    <span
      className={emojiClassName}
      data-testid={testId}
      title={label}
      aria-label={label ?? 'Flag'}
    >
      {fallbackEmoji}
    </span>
  );
}
