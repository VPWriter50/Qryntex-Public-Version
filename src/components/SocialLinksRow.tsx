import React from 'react';
import { Send } from 'lucide-react';
import type { SocialLinksConfig } from '../types';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';

interface SocialLinksRowProps {
  socialLinks: SocialLinksConfig;
  compact?: boolean;
}

export const SocialLinksRow: React.FC<SocialLinksRowProps> = ({
  socialLinks,
  compact = false,
}) => {
  const linkClass = compact
    ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0'
    : 'inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0';

  const xUrl = sanitizeExternalUrl(socialLinks.xUrl);
  const telegramUrl = sanitizeExternalUrl(socialLinks.telegramUrl);
  const linkedinUrl = sanitizeExternalUrl(socialLinks.linkedinUrl);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={xUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => openExternalUrl(e, xUrl)}
        className={linkClass}
        aria-label="Follow Qryntex on X"
      >
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
        <span>@QryntexHQ</span>
      </a>

      <a
        href={telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => openExternalUrl(e, telegramUrl)}
        className={linkClass}
        aria-label="Join Qryntex on Telegram"
      >
        <Send className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
        <span>Telegram</span>
      </a>

      <a
        href={linkedinUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => openExternalUrl(e, linkedinUrl)}
        className={linkClass}
        aria-label="Follow Qryntex on LinkedIn"
      >
        <svg className="w-3.5 h-3.5 fill-current text-[#0052FF] dark:text-[#38BDF8]" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
        <span>LinkedIn</span>
      </a>
    </div>
  );
};
