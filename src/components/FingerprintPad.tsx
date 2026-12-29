interface FingerprintPadProps {
  state: 'idle' | 'scanning' | 'verified' | 'rejected' | 'disabled';
  label?: string;
  sublabel?: string;
  onClick?: () => void;
}

export function FingerprintPad({
  state,
  label = 'Optical Biometric Sensor',
  sublabel = 'Capacitive liveness verification active',
  onClick,
}: FingerprintPadProps) {
  const strokeColor =
    state === 'verified'
      ? '#1B4332'
      : state === 'rejected'
        ? '#8E2A2A'
        : state === 'scanning'
          ? '#2C4A5E'
          : state === 'disabled'
            ? '#9CA39E'
            : '#535D57';

  const frameClass =
    state === 'verified'
      ? 'border-[#1B4332] bg-[#E9F0EC]'
      : state === 'rejected'
        ? 'border-[#8E2A2A] bg-[#F6E9E9]'
        : state === 'scanning'
          ? 'border-[#2C4A5E] bg-[#EBF1F4]'
          : state === 'disabled'
            ? 'border-[#DDDAD2] bg-[#EFECE6] cursor-not-allowed'
            : 'border-[#C9C4B8] bg-[#FAF9F6] hover:border-[#1B4332] cursor-pointer';

  const content = (
    <div className="flex flex-col items-center gap-3 text-center">
      <div
        className={`relative flex h-36 w-32 items-center justify-center overflow-hidden rounded-xl border transition-colors duration-200 ${frameClass}`}
      >
        {/* Subtle ridge pattern representing an optical capacitive biometric platen */}
        <svg
          width="84"
          height="104"
          viewBox="0 0 84 104"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M22 36C22 22 31 12 42 12C53 12 62 22 62 36"
            stroke={strokeColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.45"
          />
          <path
            d="M15 44C15 24 27 6 42 6C57 6 69 24 69 44C69 62 63 80 51 94"
            stroke={strokeColor}
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.35"
          />
          <path
            d="M26 52C26 32 33 20 42 20C51 20 58 32 58 52C58 68 52 84 42 96"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M32 50C32 37 36 28 42 28C48 28 52 37 52 50C52 64 46 78 36 90"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M38 48C38 40 40 36 42 36C44 36 46 40 46 48C46 60 40 73 30 85"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M20 48C20 64 16 74 12 82"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M25 60C25 70 21 79 18 88"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M64 48C64 64 60 76 55 88"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.5"
          />
          <path
            d="M42 46C42 54 39 63 32 72"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>

        {state === 'scanning' && (
          <div
            aria-hidden="true"
            className="animate-bio-scan pointer-events-none absolute inset-x-2 h-0.5 bg-[#2C4A5E] shadow-[0_0_12px_2px_rgba(44,74,94,0.35)]"
          />
        )}
      </div>

      <div>
        <div className="text-sm font-semibold text-[#1C2421]">{label}</div>
        <div className="mt-0.5 text-xs text-[#6C756F]">{sublabel}</div>
      </div>
    </div>
  );

  if (onClick && state !== 'disabled') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-xl p-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B4332]"
      >
        {content}
      </button>
    );
  }
  return <div className="p-2">{content}</div>;
}
