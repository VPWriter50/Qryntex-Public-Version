import React, { useId } from 'react';

interface QryntexLogoProps {
  size?: number;
  className?: string;
}

export const QRYNTEX_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="qg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0052FF"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="#070B12"/><polygon points="32,6 54,19 54,45 32,58 10,45 10,19" fill="#0F1623" stroke="url(#qg)" stroke-width="3.5" stroke-linejoin="round"/><path d="M32 16a16 16 0 1 0 11.3 27.3l4.2 4.2-3.5 3.5-4.4-4.4A16 16 0 0 0 32 16Zm0 6.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z" fill="#F8FAFC"/><circle cx="32" cy="32" r="4" fill="#10B981"/></svg>`;

export function injectQryntexFavicon(): void {
  if (typeof document === 'undefined') return;
  const encoded = `data:image/svg+xml;utf8,${encodeURIComponent(QRYNTEX_FAVICON_SVG)}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = 'image/svg+xml';
  link.href = encoded;
}

export const QryntexLogo: React.FC<QryntexLogoProps> = ({ size = 30, className = '' }) => {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0052FF" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <polygon
        points="32,5 55,18.5 55,45.5 32,59 9,45.5 9,18.5"
        fill="#0F1623"
        stroke={`url(#${gradId})`}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M32 5 L32 14 M55 18.5 L47 23 M55 45.5 L47 41 M32 59 L32 50 M9 45.5 L17 41 M9 18.5 L17 23"
        stroke="#1E293B"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M32 16a15.5 15.5 0 1 0 11 26.5l4.5 4.5-3.6 3.6-4.6-4.6A15.5 15.5 0 0 0 32 16Zm0 6.2a9.3 9.3 0 1 1 0 18.6 9.3 9.3 0 0 1 0-18.6Z"
        fill="#F8FAFC"
      />
      <circle cx="32" cy="32" r="4.5" fill="#10B981" />
      <circle cx="32" cy="32" r="7.5" stroke="#10B981" strokeOpacity="0.35" strokeWidth="1.5" />
    </svg>
  );
};

export const QryntexWordmark: React.FC<{
  logoSize?: number;
}> = ({ logoSize = 30 }) => (
  <div className="inline-flex items-center gap-2.5">
    <QryntexLogo size={logoSize} className="shrink-0" />
    <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
      QRYNTEX
    </span>
  </div>
);
