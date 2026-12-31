import { useId } from 'react';

interface AlfanixLogoProps {
  size?: number;
  showWordmark?: boolean;
  showTile?: boolean;
  forceLightText?: boolean;
  className?: string;
}

export function AlfanixLogo({
  size = 32,
  showWordmark = false,
  showTile = true,
  forceLightText = false,
  className = '',
}: AlfanixLogoProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox={showTile ? '0 0 64 64' : '8 5 48 52'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="ALFINIX AI logo"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={`alfinix-left-${uid}`} x1="10" y1="54" x2="36" y2="8" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#20D6C2" />
            <stop offset="52%" stopColor="#3987FF" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>
          <linearGradient id={`alfinix-right-${uid}`} x1="28" y1="8" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3987FF" />
            <stop offset="55%" stopColor="#925CFF" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
          <linearGradient id={`alfinix-core-${uid}`} x1="18" y1="39" x2="46" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#20D6C2" />
            <stop offset="50%" stopColor="#F5F7FF" />
            <stop offset="100%" stopColor="#925CFF" />
          </linearGradient>
        </defs>
        {showTile && (
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="17"
            fill="#151B2B"
            stroke="rgba(57, 135, 255, 0.36)"
            strokeWidth="1.6"
          />
        )}
        <path d="M32 10L13 50H23.5L32 30.5V10Z" fill={`url(#alfinix-left-${uid})`} />
        <path d="M32 10L51 50H40.5L32 30.5V10Z" fill={`url(#alfinix-right-${uid})`} />
        <path d="M20.5 39.5L32 33L43.5 39.5L32 45L20.5 39.5Z" fill={`url(#alfinix-core-${uid})`} />
        <path d="M32 18L36 25.5L32 29L28 25.5L32 18Z" fill="#F5F7FF" fillOpacity="0.96" />
      </svg>
      {showWordmark && (
        <span
          className={`font-display text-[1.06rem] font-bold tracking-tight whitespace-nowrap shrink-0 ${
            forceLightText ? 'text-[#F5F7FF]' : 'text-slate-900 dark:text-[#F5F7FF]'
          }`}
        >
          ALFINIX{' '}
          <span className="bg-gradient-to-r from-[#3987FF] via-[#925CFF] to-[#20D6C2] bg-clip-text text-transparent">
            AI
          </span>
        </span>
      )}
    </span>
  );
}
