export function BrandLogo({
  size = 'md',
  subtitle,
}: {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
}) {
  const iconSize = size === 'lg' ? 56 : size === 'sm' ? 24 : 30;
  const wordClass =
    size === 'lg'
      ? 'text-5xl md:text-6xl tracking-[0.28em]'
      : size === 'sm'
      ? 'text-base tracking-[0.22em]'
      : 'text-xl tracking-[0.24em]';

  return (
    <div className={`inline-flex ${size === 'lg' ? 'flex-col items-center gap-4' : 'items-center gap-3'}`}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M32 6L10 56H17.5L32 22L46.5 56H54L32 6Z"
          stroke="#C9A96E"
          strokeWidth="2.2"
          strokeLinejoin="miter"
        />
        <path
          d="M21 56C25 44 39 44 43 56"
          stroke="#C9A96E"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M17 44C25 38 39 38 47 44"
          stroke="#DFC592"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <div className={size === 'lg' ? 'text-center' : 'flex flex-col leading-none'}>
        <span className={`font-serif font-medium text-ivory ${wordClass}`}>
          AAVASA
        </span>
        {subtitle && (
          <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.26em] text-gold">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
