import { useId } from 'react';

interface AlfanixLogoProps {
  size?: number;
  showWordmark?: boolean;
  forceLightText?: boolean;
  className?: string;
}

export function AlfanixLogo({
  size = 32,
  showWordmark = false,
  forceLightText = false,
  className = '',
}: AlfanixLogoProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="ALFINIX AI logo"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={`alfinix-teal-${uid}`} x1="10" y1="54" x2="36" y2="8" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D9488" />
            <stop offset="55%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <linearGradient id={`alfinix-amber-${uid}`} x1="28" y1="8" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
          <linearGradient id={`alfinix-core-${uid}`} x1="18" y1="39" x2="46" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" />
            <stop offset="50%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#0B131E" stroke="rgba(20,184,166,0.32)" strokeWidth="1.5" />
        <path d="M32 10L13 50H23.5L32 30.5V10Z" fill={`url(#alfinix-teal-${uid})`} />
        <path d="M32 10L51 50H40.5L32 30.5V10Z" fill={`url(#alfinix-amber-${uid})`} />
        <path d="M20.5 39.5L32 33L43.5 39.5L32 45L20.5 39.5Z" fill={`url(#alfinix-core-${uid})`} />
        <path d="M32 18L36 25.5L32 29L28 25.5L32 18Z" fill="#F8FAFC" fillOpacity="0.95" />
      </svg>
      {showWordmark && (
        <span
          className={`font-display text-[1.08rem] font-bold tracking-tight whitespace-nowrap shrink-0 ${
            forceLightText ? 'text-white' : 'text-slate-900 dark:text-slate-50'
          }`}
        >
          ALFINIX{' '}
          <span
            className={`bg-clip-text text-transparent ${
              forceLightText
                ? 'bg-gradient-to-r from-teal-300 via-sky-300 to-amber-300'
                : 'bg-gradient-to-r from-teal-600 via-sky-600 to-amber-500 dark:from-teal-400 dark:via-sky-400 dark:to-amber-300'
            }`}
          >
            AI
          </span>
        </span>
      )}
    </span>
  );
}
