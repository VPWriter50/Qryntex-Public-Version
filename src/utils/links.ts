import type React from 'react';

export function sanitizeExternalUrl(url?: string | null): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return 'https://x.com/QryntexHQ';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^mailto:/i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function openExternalUrl(
  e: React.MouseEvent<HTMLElement> | undefined | null,
  url?: string | null
): void {
  e?.stopPropagation();
  const safeUrl = sanitizeExternalUrl(url);
  if (/^mailto:/i.test(safeUrl)) return;
  const opened = window.open(safeUrl, '_blank', 'noopener,noreferrer');
  if (opened) {
    e?.preventDefault();
  }
}
