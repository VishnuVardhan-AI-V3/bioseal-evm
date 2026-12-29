import type { PartyOption } from '../types';

interface PartySymbolProps {
  symbol: PartyOption['symbol'];
  color: string;
  size?: number;
}

export function PartySymbol({ symbol, color, size = 36 }: PartySymbolProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="20" cy="20" r="18" stroke={color} strokeWidth="1.5" fill={`${color}12`} />
      {symbol === 'leaf' && (
        <path
          d="M12 27C12 18 19 12 28 12C28 21 22 27 12 27ZM12 27L21 18"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {symbol === 'bridge' && (
        <g stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 26H31" />
          <path d="M11 26C11 19 15 15 20 15C25 15 29 19 29 26" />
          <path d="M16 17V26M20 15V26M24 17V26" />
        </g>
      )}
      {symbol === 'beacon' && (
        <g stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 28L18.5 16H21.5L23 28H17Z" />
          <circle cx="20" cy="12.5" r="2.2" fill={color} />
          <path d="M12 12H14M26 12H28M14 28H26" />
        </g>
      )}
      {symbol === 'wheel' && (
        <g stroke={color} strokeWidth="1.7" strokeLinecap="round">
          <circle cx="20" cy="20" r="8.5" />
          <circle cx="20" cy="20" r="2.2" fill={color} />
          <path d="M20 11.5V28.5M11.5 20H28.5M14 14L26 26M26 14L14 26" />
        </g>
      )}
      {symbol === 'lamp' && (
        <g stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 23C11 26 15 28 20 28C25 28 29 26 29 23H11Z" />
          <path d="M20 11C22.5 14 23 16.5 20 19C17 16.5 17.5 14 20 11Z" fill={`${color}35`} />
        </g>
      )}
      {symbol === 'nota' && (
        <g stroke={color} strokeWidth="1.8" strokeLinecap="round">
          <circle cx="20" cy="20" r="8.5" />
          <path d="M14 26L26 14" />
        </g>
      )}
    </svg>
  );
}
