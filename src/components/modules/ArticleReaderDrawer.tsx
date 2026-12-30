import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Layers,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { ProjectProfile } from '../../types';
import type { ArticleItem } from '../../types/articles';
import { buildDeterministicArticleBrief } from '../../utils/newsEngine';
import { formatTimeAgo } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';

interface ArticleReaderDrawerProps {
  article: ArticleItem | null;
  allArticles: ArticleItem[];
  projects?: ProjectProfile[];
  onClose: () => void;
  onSelectArticle: (article: ArticleItem) => void;
  onSelectProject?: (project: ProjectProfile) => void;
}

function formatUtcStamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderMarkdownBlocks(body: string): React.ReactNode {
  return body.split('\n\n').map((block, idx) => {
    const trimmed = block.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('## ')) {
      return (
        <h3
          key={`md-h2-${idx}`}
          className="text-sm font-semibold text-slate-900 dark:text-white pt-3"
        >
          {trimmed.replace(/^##\s+/, '')}
        </h3>
      );
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const lines = trimmed.split('\n').filter((l) => l.trim());
      return (
        <ul key={`md-ul-${idx}`} className="space-y-1.5 pl-4 list-disc">
          {lines.map((line, lIdx) => (
            <li
              key={`md-li-${idx}-${lIdx}`}
              className="text-sm leading-relaxed text-slate-700 dark:text-slate-300"
            >
              {line.replace(/^[-*]\s+/, '')}
            </li>
          ))}
        </ul>
      );
    }
    return (
      <p
        key={`md-p-${idx}`}
        className="text-sm leading-relaxed text-slate-700 dark:text-slate-300"
      >
        {trimmed}
      </p>
    );
  });
}

export const ArticleReaderDrawer: React.FC<ArticleReaderDrawerProps> = ({
  article,
  allArticles,
  projects = [],
  onClose,
  onSelectArticle,
  onSelectProject,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [citationCopied, setCitationCopied] = useState(false);

  const brief = useMemo(() => {
    if (!article) return null;
    return buildDeterministicArticleBrief(article, projects);
  }, [article, projects]);

  const relatedArticles = useMemo(() => {
    if (!article) return [];
    const tagSet = new Set(article.tags.map((t) => t.toLowerCase()));
    return allArticles
      .filter((other) => other.id !== article.id)
      .map((other) => {
        const overlap = other.tags.filter((t) => tagSet.has(t.toLowerCase())).length;
        const sameCat = other.category === article.category ? 1 : 0;
        return { item: other, score: overlap * 2 + sameCat };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.item);
  }, [article, allArticles]);

  const matchedProjects = useMemo(() => {
    if (!article || projects.length === 0) return [];
    const hay = `${article.headline} ${article.excerpt} ${article.tags.join(' ')}`.toLowerCase();
    return projects
      .filter(
        (p) =>
          hay.includes(p.name.toLowerCase()) ||
          (p.ticker &&
            p.ticker !== 'N/A' &&
            new RegExp(`\\b${p.ticker.toLowerCase()}\\b`).test(hay))
      )
      .slice(0, 4);
  }, [article, projects]);

  if (!article || !brief) return null;

  const safeOriginalUrl = sanitizeExternalUrl(article.originalUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={article.headline}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full bg-white dark:bg-[#0B0F17] border-l border-slate-200 dark:border-[#1E293B] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3 bg-slate-50 dark:bg-[#0F1623]">
          <div className="flex items-center gap-2.5 min-w-0 text-[13px]">
            <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0">
              {article.isExternal ? 'External Publisher' : 'Qryntex Original'}
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-600 dark:text-slate-300 truncate font-medium">
              {article.sourceName}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              <Clock className="w-3 h-3" />
              {Math.max(
                1,
                Math.round(
                  `${article.headline} ${article.excerpt} ${article.fullBody || ''}`.trim().split(/\s+/).length / 200
                )
              )}{' '}
              min read
            </span>
            <button
              type="button"
              onClick={() => {
                const text = `${article.headline} — ${article.sourceName}\n${safeOriginalUrl}\n\nSummary: ${article.excerpt}`;
                navigator.clipboard?.writeText(text).catch(() => undefined);
                setCitationCopied(true);
                window.setTimeout(() => setCitationCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B0F17] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0052FF] whitespace-nowrap"
            >
              {citationCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{citationCopied ? 'Copied' : 'Cite'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader drawer"
              className="p-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161F30]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Intelligence Brief */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {/* 1. Original Headline */}
          <header className="space-y-3">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
              {article.headline}
            </h2>

            {/* 2. Publisher Name & Attribution + 3. Publication Date vs Retrieval Timestamp */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {article.sourceName}
              </span>
              {article.author && (
                <>
                  <span>·</span>
                  <span>By {article.author}</span>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-[13px]">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 tabular-nums">
                <Calendar className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Published
                  </div>
                  <div className="font-medium">
                    {formatUtcStamp(article.publishedAt)} ({formatTimeAgo(article.publishedAt)})
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 tabular-nums">
                <Clock className="w-4 h-4 text-[#10B981] shrink-0" />
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Retrieved ({article.freshness})
                  </div>
                  <div className="font-medium">{formatUtcStamp(article.fetchedAt)}</div>
                </div>
              </div>
            </div>

            {/* 4. Original Source URL */}
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Original Source URL
                </div>
                <a
                  href={safeOriginalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeOriginalUrl)}
                  className="text-[13px] font-mono text-[#0052FF] dark:text-[#38BDF8] hover:underline truncate block"
                >
                  {safeOriginalUrl}
                </a>
              </div>
              <a
                href={safeOriginalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, safeOriginalUrl)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-[#0045D8] text-white text-[13px] font-semibold whitespace-nowrap shrink-0"
              >
                <span>Read Original Article</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </header>

          {article.thumbnailUrl && !imgFailed && (
            <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#1E293B] bg-slate-100 dark:bg-[#0F1623] max-h-56">
              <img
                src={article.thumbnailUrl}
                alt={article.headline}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-56 object-cover"
              />
            </div>
          )}

          {/* 5. Qryntex AI Summary + Explicit Disclosure */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                <Sparkles className="w-4 h-4" />
                <span>Qryntex Intelligence Summary</span>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                status: {article.summaryStatus}
              </span>
            </div>
            <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
              {brief.summaryText}
            </p>
            <p className="text-xs font-medium leading-relaxed text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
              {brief.disclosureNote}
            </p>
          </section>

          {/* Full Original Body when Qryntex Original */}
          {!article.isExternal && article.fullBody && (
            <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <BookOpen className="w-4 h-4 text-[#10B981]" />
                <span>Full Research Memorandum</span>
              </div>
              <div className="space-y-3">{renderMarkdownBlocks(article.fullBody)}</div>
            </section>
          )}

          {/* 1) Verified Facts */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#10B981]">
              1) Verified Facts (Source-Linked)
            </h3>
            <ul className="space-y-2 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              {brief.verifiedFacts.map((fact, idx) => {
                const safeFactUrl = sanitizeExternalUrl(fact.sourceUrl);
                return (
                  <li
                    key={`vf-${idx}`}
                    className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 flex items-start gap-2"
                  >
                    <span className="text-[#10B981] font-bold">•</span>
                    <span>
                      {fact.text}{' '}
                      {safeFactUrl && (
                        <a
                          href={safeFactUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeFactUrl)}
                          className="inline-flex items-center gap-0.5 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                        >
                          <span>[{fact.sourceLabel}]</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Involved Projects, Tokens & Ecosystems */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Involved Projects, Tokens &amp; Ecosystems
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {brief.involvedEntities.map((entity) => (
                <span
                  key={entity}
                  className="px-2.5 py-1 rounded bg-slate-100 dark:bg-[#161F30] border border-slate-200 dark:border-[#243247] text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  {entity}
                </span>
              ))}
            </div>
          </section>

          {/* 2) Interpretation */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              2) Interpretation
            </h3>
            <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              {brief.interpretation}
            </p>
          </section>

          {/* 3) Risks & Uncertainties */}
          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-[#F59E0B]">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>3) Risks &amp; Uncertainties</span>
            </h3>
            <ul className="space-y-1.5 p-3.5 rounded-xl bg-amber-50/70 dark:bg-[#F59E0B]/5 border border-amber-200 dark:border-[#F59E0B]/25">
              {brief.risksAndUncertainties.map((risk, idx) => (
                <li
                  key={`rq-${idx}`}
                  className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 flex items-start gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-[#F59E0B] shrink-0 mt-0.5" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 4) Further Research */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              4) Further Research
            </h3>
            <div className="space-y-1.5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              {brief.furtherResearch.map((step, idx) => {
                const safeStepUrl = sanitizeExternalUrl(step.url);
                return (
                  <div
                    key={`fr-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span>• {step.text}</span>
                    {safeStepUrl && (
                      <a
                        href={safeStepUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeStepUrl)}
                        className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] font-medium hover:underline shrink-0"
                      >
                        <span>{step.linkLabel}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Multi-Publisher Coverage Links if clustered */}
          {article.relatedCoverage && article.relatedCoverage.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Multi-Publisher Coverage of This Story
              </h3>
              <div className="space-y-1.5">
                {article.relatedCoverage.map((cov) => (
                  <a
                    key={`${cov.sourceId}-${cov.originalUrl}`}
                    href={sanitizeExternalUrl(cov.originalUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, cov.originalUrl)}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[13px]"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {cov.sourceName}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] font-medium whitespace-nowrap shrink-0">
                      Open Coverage <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* 10. Related Qryntex Articles & Project Intelligence Links */}
          {(matchedProjects.length > 0 || relatedArticles.length > 0) && (
            <section className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Layers className="w-3.5 h-3.5" />
                <span>Related Qryntex Intelligence</span>
              </h3>

              {matchedProjects.length > 0 && onSelectProject && (
                <div className="flex flex-wrap gap-2">
                  {matchedProjects.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProject(proj);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/30 text-[13px] font-semibold text-[#0052FF] dark:text-[#38BDF8]"
                    >
                      <span>Project Profile: {proj.name}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              )}

              {relatedArticles.length > 0 && (
                <div className="space-y-2">
                  {relatedArticles.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => onSelectArticle(rel)}
                      className="w-full text-left px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {rel.headline}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {rel.sourceName} · {formatTimeAgo(rel.publishedAt)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0F1623] flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {article.isExternal
              ? `Attribution: ${article.sourceName}`
              : 'Qryntex Research Desk · $0 Open Intelligence'}
          </span>
          <a
            href={safeOriginalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, safeOriginalUrl)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-[#0045D8] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <span>Read Original Article</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
