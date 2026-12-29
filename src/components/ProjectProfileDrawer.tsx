import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Coins,
  Copy,
  ExternalLink,
  FileEdit,
  Globe,
  Landmark,
  Layers,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { ProjectProfile, UserAccount } from '../types';
import {
  buildProjectEvidenceScorecard,
  generateProjectAiBrief,
  type AiResearchBrief,
} from '../utils/aiBrief';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';
import { buildShareUrl, buildSocialIntentUrls, copyTextToClipboard } from '../utils/share';
import { loadUserResearchNotes, saveUserResearchNote } from '../utils/storage';
import { AiBriefPanel } from './AiBriefPanel';
import { EvidenceBadge } from './EvidenceBadge';

interface ProjectProfileDrawerProps {
  project: ProjectProfile | null;
  onClose: () => void;
  userAccount: UserAccount | null;
  walletAddress: string | null;
  onOpenSubmitCorrection: (projectName: string) => void;
  onOpenAuthModal: () => void;
  onAskIntelligence?: (question: string) => void;
}

export const ProjectProfileDrawer: React.FC<ProjectProfileDrawerProps> = ({
  project,
  onClose,
  userAccount,
  walletAddress,
  onOpenSubmitCorrection,
  onOpenAuthModal,
  onAskIntelligence,
}) => {
  const scopeKey = userAccount?.email || walletAddress || 'guest';
  const [noteText, setNoteText] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [brief, setBrief] = useState<AiResearchBrief | null>(null);

  useEffect(() => {
    if (!project) return;
    const notes = loadUserResearchNotes(scopeKey);
    setNoteText(notes[project.id] || '');
    setNoteSaved(false);
    setLinkCopied(false);
    setBrief(null);
  }, [project, scopeKey]);

  if (!project) return null;

  const projectShareUrl = buildShareUrl({
    module: 'projects',
    projectSlug: project.slug,
  });
  const shareIntents = buildSocialIntentUrls(
    projectShareUrl,
    `Inspecting ${project.name} ($${project.ticker}) on Qryntex — 360° evidence scorecard, tokenomics & verified links.`,
    `${project.name} ($${project.ticker}) — Qryntex Intelligence`
  );

  const handleCopyProjectLink = async () => {
    const ok = await copyTextToClipboard(projectShareUrl);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    }
  };

  const handleSaveNote = () => {
    saveUserResearchNote(project.id, noteText, scopeKey);
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1800);
  };

  const links = [
    { label: 'Website', url: project.websiteUrl },
    { label: 'Docs', url: project.docsUrl },
    { label: 'X / Social', url: project.xUrl },
    { label: 'Explorer', url: project.explorerUrl },
    ...(project.githubRepo
      ? [{ label: `GitHub (${project.githubRepo})`, url: `https://github.com/${project.githubRepo}` }]
      : []),
  ].filter((item) => Boolean(item.url));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${project.name} 360 Intelligence Profile`}
    >
      <aside
        className="w-full max-w-2xl bg-white dark:bg-[#0F1623] border-l border-slate-200 dark:border-[#1E293B] h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {project.name}
              </h2>
              <span className="font-mono text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                ${project.ticker}
              </span>
              <EvidenceBadge
                status={project.primaryEvidenceStatus}
                lastChecked={project.lastChecked}
                sourceUrl={project.evidenceSources[0]?.url || project.websiteUrl}
              />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {project.category} · {project.tagline}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project profile"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Action Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBrief(brief ? null : generateProjectAiBrief(project))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{brief ? 'Hide AI Project Brief' : 'Generate AI Project Brief'}</span>
            </button>

            {onAskIntelligence && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAskIntelligence(
                    `Provide a comprehensive 360-degree intelligence brief on ${project.name} ($${project.ticker}): core thesis, chain footprint (${project.chains.join(
                      ', '
                    )}), lead investors (${project.leadInvestors.join(
                      ', '
                    )}), tokenomics/unlock risks, security evidence status, and key catalysts to monitor.`
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/30 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask AI Deep Dive</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyProjectLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#0052FF]" />
              )}
              <span>{linkCopied ? 'Link Copied' : 'Copy Link'}</span>
            </button>

            <a
              href={shareIntents.x}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => openExternalUrl(e, shareIntents.x)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <Share2 className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>Share on X</span>
            </a>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSubmitCorrection(project.name);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <FileEdit className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>Suggest Correction</span>
            </button>
          </div>

          {brief && <AiBriefPanel brief={brief} onClose={() => setBrief(null)} />}

          {/* 360° Evidence Scorecard */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>360° Evidence Scorecard (Independent Indicators)</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Factual provenance only · No investment ratings
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {buildProjectEvidenceScorecard(project).map((ind) => (
                <div
                  key={ind.id}
                  className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white text-[11px]">
                      {ind.label}
                    </span>
                    <EvidenceBadge
                      status={ind.status}
                      lastChecked={ind.lastChecked}
                      sourceUrl={ind.sourceUrl}
                      compact
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {ind.finding}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 1. Overview & Official Links */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <Globe className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>1. Overview &amp; Verified Links</span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{project.overview}</p>
            <div className="flex flex-wrap gap-2">
              {links.map((lk) => {
                const safe = sanitizeExternalUrl(lk.url);
                return (
                  <a
                    key={lk.label}
                    href={safe}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safe)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    <span>{lk.label}</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                );
              })}
            </div>
          </section>

          {/* 2. Chains & Team */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>2. Supported Chains</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {project.chains.map((chain) => (
                  <span
                    key={chain}
                    className="px-2 py-0.5 rounded bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-[11px] text-slate-700 dark:text-slate-300"
                  >
                    {chain}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Users className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Founders &amp; Core Team</span>
              </div>
              <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                {project.foundersOrTeam.map((member) => (
                  <li key={member}>• {member}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* 3. Funding & Investors */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Landmark className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>3. Funding &amp; Lead Investors</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Disclosed Funding</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.fundingTotalLabel || 'Undisclosed'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Valuation Benchmark</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.valuationLabel || 'Undisclosed'}
                </div>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">Lead Backers</div>
              <div className="text-slate-700 dark:text-slate-300">
                {project.leadInvestors.length > 0 ? project.leadInvestors.join(' · ') : 'Undisclosed / Bootstrapped'}
              </div>
            </div>
          </section>

          {/* 4. Tokenomics & Unlocks */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Coins className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>4. Tokenomics &amp; Supply Structure</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Circulating</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.tokenomics.circulatingSupply}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Supply</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.tokenomics.totalSupply}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">FDV Status</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.tokenomics.fdvLabel}
                </div>
              </div>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              {project.tokenomics.vestingSummary}
            </p>
          </section>

          {/* 5. Product Status & Campaigns */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white">
                5. Product Status &amp; Ecosystem Programs
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                {project.productStatus}
              </span>
            </div>
            <ul className="space-y-1 text-slate-700 dark:text-slate-300">
              {project.activeCampaignsOrGrants.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </section>

          {/* 6. Security Audits & Governance */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>6. Security Audits &amp; Governance</span>
              </div>
              {project.governanceUrl && (
                <a
                  href={sanitizeExternalUrl(project.governanceUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, project.governanceUrl)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                >
                  <span>Governance Portal</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="text-slate-700 dark:text-slate-300">
              Auditors: {project.securityAudits.length > 0 ? project.securityAudits.join(' · ') : 'None indexed'}
            </div>
          </section>

          {/* 7. Evidence & Source Register */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Code2 className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>7. Evidence &amp; Source Register</span>
            </div>
            <div className="space-y-2">
              {project.evidenceSources.map((src) => {
                const safe = sanitizeExternalUrl(src.url);
                return (
                  <div
                    key={`${src.label}-${src.url}`}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]"
                  >
                    <a
                      href={safe}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safe)}
                      className="flex items-center gap-2 min-w-0 font-medium text-slate-800 dark:text-slate-200 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                    >
                      <span className="truncate">{src.label}</span>
                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                    </a>
                    <EvidenceBadge
                      status={src.status}
                      lastChecked={src.lastChecked}
                      sourceUrl={safe}
                      compact
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Personal Workspace Research Notes */}
          <section className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white">
                Personal Research Notes
              </span>
              {!userAccount && (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                >
                  Sign in to sync under your email profile
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={`Save private due diligence notes for ${project.name} (persisted locally in your workspace)...`}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Namespace: {userAccount ? userAccount.email : walletAddress ? walletAddress.slice(0, 10) : 'Local Guest'}
              </span>
              <button
                type="button"
                onClick={handleSaveNote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
              >
                {noteSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{noteSaved ? 'Saved' : 'Save Note'}</span>
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
