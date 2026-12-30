import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  HardDrive,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { CHAIN_CONFIGS, SECURITY_SCANNER_CHAINS } from '../../data/chains';
import { SHOW_PRO_PUBLIC } from '../../data/masterConfig';
import { QUICK_TEST_TOKENS_BY_CHAIN } from '../../data/fallbackData';
import {
  fetchDefiHacks,
  fetchTokenSecurityMultiChain,
  getModuleProvenance,
} from '../../services/api';
import {
  clearSecurityScanHistory,
  getRecentSecurityScans,
  recordSecurityScan,
  type SecurityScanHistoryItem,
} from '../../services/retentionStore';
import type {
  ChainKey,
  DefiHackItem,
  SecurityChainKey,
  SpecificChainKey,
  TokenSecurityReport,
} from '../../types';
import { type AiResearchBrief, generateSecurityAiBrief } from '../../utils/aiBrief';
import {
  formatCompactNumber,
  formatUsd,
  isValidEvmAddress,
  isValidSolanaAddress,
  shortenAddress,
} from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { buildShareUrl, buildSocialIntentUrls, copyTextToClipboard } from '../../utils/share';
import { AiBriefPanel } from '../AiBriefPanel';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge } from '../EvidenceBadge';
import { SecurityRiskBar } from '../Infographics';

interface SecurityScannerProps {
  globalSelectedChain: ChainKey;
  initialTarget?: { address: string; chainKey: SpecificChainKey } | null;
  isPro: boolean;
  hardwareWalletUrl: string;
  approvalRevokerUrl: string;
  onOpenRoutersDirectory: () => void;
  onOpenProModal: () => void;
  onAskIntelligence?: (question: string) => void;
}

function toSecurityChain(chain: ChainKey | SpecificChainKey | undefined): SecurityChainKey {
  if (chain && SECURITY_SCANNER_CHAINS.includes(chain as SecurityChainKey)) {
    return chain as SecurityChainKey;
  }
  return 'ethereum';
}

export const SecurityScanner: React.FC<SecurityScannerProps> = ({
  globalSelectedChain,
  initialTarget,
  isPro,
  hardwareWalletUrl,
  approvalRevokerUrl,
  onOpenRoutersDirectory,
  onOpenProModal,
  onAskIntelligence,
}) => {
  const defaultChain: SecurityChainKey = toSecurityChain(
    initialTarget?.chainKey || (globalSelectedChain !== 'all' ? globalSelectedChain : 'ethereum')
  );

  const [scannerChain, setScannerChain] = useState<SecurityChainKey>(defaultChain);
  const [addressInput, setAddressInput] = useState(
    initialTarget?.address || QUICK_TEST_TOKENS_BY_CHAIN[defaultChain][0].address
  );
  const [report, setReport] = useState<TokenSecurityReport | null>(null);
  const [aiBrief, setAiBrief] = useState<AiResearchBrief | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [auditLinkCopied, setAuditLinkCopied] = useState(false);
  const [hacksFeed, setHacksFeed] = useState<DefiHackItem[]>([]);
  const [hacksLoading, setHacksLoading] = useState(true);
  const [hacksError, setHacksError] = useState<string | null>(null);
  const [hacksSearch, setHacksSearch] = useState('');
  const [scanHistory, setScanHistory] = useState<SecurityScanHistoryItem[]>(() =>
    getRecentSecurityScans()
  );

  const filteredHacks = useMemo(() => {
    const q = hacksSearch.trim().toLowerCase();
    const list = q
      ? hacksFeed.filter((h) => {
          const hay = `${h.name} ${h.classification || ''} ${h.technique || ''} ${(h.chain || []).join(' ')}`.toLowerCase();
          return hay.includes(q);
        })
      : hacksFeed;
    return list;
  }, [hacksFeed, hacksSearch]);

  const hacksStats = useMemo(() => {
    const slice = filteredHacks.slice(0, 15);
    const totalUsd = slice.reduce((acc, h) => acc + (typeof h.amount === 'number' ? h.amount : 0), 0);
    const bridgeCount = slice.filter((h) => h.bridgeHack).length;
    const allTotalUsd = hacksFeed.reduce((acc, h) => acc + (typeof h.amount === 'number' ? h.amount : 0), 0);
    const allBridgeCount = hacksFeed.filter((h) => h.bridgeHack).length;
    const topVectorMap = new Map<string, number>();
    for (const h of hacksFeed) {
      const vec = (h.classification || h.technique || 'Exploit').trim();
      if (vec) topVectorMap.set(vec, (topVectorMap.get(vec) || 0) + 1);
    }
    const topVector = Array.from(topVectorMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Smart Contract';
    return { count: slice.length, totalUsd, bridgeCount, allTotalUsd, allBridgeCount, topVector };
  }, [filteredHacks, hacksFeed]);

  useEffect(() => {
    let mounted = true;
    setHacksLoading(true);
    void fetchDefiHacks().then((res) => {
      if (!mounted) return;
      setHacksFeed(res.data);
      if (!res.isLive && res.error) setHacksError(res.error);
      setHacksLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const runScan = async (chainKey: SecurityChainKey, targetAddress: string) => {
    const trimmed = targetAddress.trim();
    if (chainKey === 'solana') {
      if (!isValidSolanaAddress(trimmed)) {
        setValidationError('Enter a valid Base58 Solana token mint address.');
        return;
      }
    } else {
      if (!isValidEvmAddress(trimmed)) {
        setValidationError('Enter a valid 42-character EVM contract address (0x...).');
        return;
      }
    }
    setValidationError(null);
    setAiBrief(null);
    setIsScanning(true);
    const res = await fetchTokenSecurityMultiChain(chainKey, trimmed);
    setReport(res.data);
    setScanHistory(
      recordSecurityScan({
        chain: chainKey,
        address: trimmed,
        symbol: res.data.tokenSymbol || 'TOKEN',
        name: res.data.tokenName || 'Token',
        riskScore: res.data.riskScore,
        isHoneypot: res.data.isHoneypot,
        scannedAt: new Date().toISOString(),
      })
    );
    setIsScanning(false);
  };

  useEffect(() => {
    if (initialTarget) {
      const targetChain = toSecurityChain(initialTarget.chainKey);
      setScannerChain(targetChain);
      setAddressInput(initialTarget.address);
      runScan(targetChain, initialTarget.address);
    } else {
      const chain = toSecurityChain(globalSelectedChain);
      const defaultAddr = QUICK_TEST_TOKENS_BY_CHAIN[chain][0].address;
      setScannerChain(chain);
      setAddressInput(defaultAddr);
      runScan(chain, defaultAddr);
    }
  }, [initialTarget, globalSelectedChain]);

  const handleChainSwitch = (nextChain: SecurityChainKey) => {
    setScannerChain(nextChain);
    const sample = QUICK_TEST_TOKENS_BY_CHAIN[nextChain][0].address;
    setAddressInput(sample);
    runScan(nextChain, sample);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runScan(scannerChain, addressInput);
  };

  const passesSafety =
    report !== null && !report.isHoneypot && report.riskScore < 50 && !report.cannotSellAll;

  const riskLevel = !report
    ? { label: 'Pending', color: '#94A3B8' }
    : report.isHoneypot || report.riskScore >= 60
    ? { label: 'High Risk', color: '#EF4444' }
    : report.riskScore >= 30
    ? { label: 'Medium Risk', color: '#F59E0B' }
    : { label: 'Verified Safe', color: '#10B981' };

  const safeHwUrl = sanitizeExternalUrl(hardwareWalletUrl);
  const safeRevokeUrl = sanitizeExternalUrl(approvalRevokerUrl);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Multi-Chain Security &amp; Rug Scanner (12 Chains · EVM + Solana)
          </h2>
          <DataProvenanceBadge
            provenance={
              report?.provenance ||
              getModuleProvenance(['src-goplus'], 'GoPlus & DexScreener')
            }
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Inspect smart contracts, honeypots, buy/sell taxes, and Solana mint/freeze authorities across 12 blockchains via GoPlus &amp; DexScreener.
        </p>
      </div>

      {/* Security Intelligence & Risk Playbook */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Security Intelligence &amp; Threat Snapshot
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live DeFi exploit tracking, multi-chain scanner coverage, and rapid blue-chip contract benchmarks.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  report
                    ? `Perform a security due diligence review for token ${report.tokenSymbol || report.tokenName || addressInput} on ${CHAIN_CONFIGS[scannerChain].shortName} (risk score ${report.riskScore}/100, honeypot: ${report.isHoneypot ? 'Yes' : 'No'}, cannot sell all: ${report.cannotSellAll ? 'Yes' : 'No'}). Highlight key approval, liquidity, and contract authority risks to verify before interacting.`
                    : `Outline the highest-priority smart contract exploit vectors (most frequent recent vector: ${hacksStats.topVector}) and give a concise pre-trade token security checklist.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Security Audit</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Chains Covered</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {SECURITY_SCANNER_CHAINS.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">EVM + Solana SPL</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Indexed Exploit Losses</p>
            <p className="text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-[#EF4444] mt-0.5">
              {hacksStats.allTotalUsd > 0 ? formatUsd(hacksStats.allTotalUsd, true) : 'Loading'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {hacksFeed.length} tracked incidents
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Bridge Exploit Share</p>
            <p className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {hacksFeed.length > 0 ? `${Math.round((hacksStats.allBridgeCount / hacksFeed.length) * 100)}%` : '0%'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {hacksStats.allBridgeCount} cross-chain events
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Top Attack Vector</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
              {hacksStats.topVector}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">From live feed</p>
          </div>
        </div>
      </section>

      {/* Chain Selector + Search Bar */}
      <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-wrap items-center gap-1.5">
          {SECURITY_SCANNER_CHAINS.map((key) => {
            const cfg = CHAIN_CONFIGS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleChainSwitch(key)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  scannerChain === key
                    ? 'bg-[#0052FF] border-[#0052FF] text-white'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:text-white'
                }`}
              >
                {cfg.shortName}
                {cfg.evmChainId ? ` (${cfg.evmChainId})` : ' (SPL)'}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder={
                scannerChain === 'solana'
                  ? 'Paste Solana SPL token mint address...'
                  : `Paste ${CHAIN_CONFIGS[scannerChain].shortName} ERC-20 contract (0x...)`
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>
          <button
            type="submit"
            disabled={isScanning}
            className="px-5 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 min-h-[42px] disabled:opacity-60"
          >
            {isScanning ? 'Scanning...' : 'Scan Token'}
          </button>
          <button
            type="button"
            disabled={isScanning || !report}
            onClick={() => report && setAiBrief(generateSecurityAiBrief(report))}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-[#0052FF]/40 hover:border-[#0052FF] text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap shrink-0 min-h-[42px] disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate AI Research Brief</span>
          </button>
        </form>

        {/* Quick Test Tokens */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Quick test ({CHAIN_CONFIGS[scannerChain].shortName}):
          </span>
          {QUICK_TEST_TOKENS_BY_CHAIN[scannerChain].map((t) => (
            <button
              key={t.address}
              type="button"
              onClick={() => {
                setAddressInput(t.address);
                runScan(scannerChain, t.address);
              }}
              className="px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 font-medium transition-colors"
            >
              {t.symbol} · {shortenAddress(t.address, 4)}
            </button>
          ))}
          {scannerChain !== 'solana' && (
            <button
              type="button"
              onClick={() => {
                const jup = QUICK_TEST_TOKENS_BY_CHAIN.solana[1].address;
                setScannerChain('solana');
                setAddressInput(jup);
                runScan('solana', jup);
              }}
              className="px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] font-medium transition-colors"
            >
              Try Solana Rug Scan (JUP)
            </button>
          )}
        </div>

        {validationError && (
          <div className="text-xs text-rose-600 dark:text-[#EF4444] font-medium">
            {validationError}
          </div>
        )}

        {/* Recent Scans History (Browser-Local) */}
        {scanHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Recent Scans ({scanHistory.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  clearSecurityScanHistory();
                  setScanHistory([]);
                }}
                className="text-[11px] text-slate-500 hover:text-rose-600 dark:hover:text-[#EF4444]"
              >
                Clear History
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {scanHistory.slice(0, 8).map((item) => {
                const highRisk = item.isHoneypot || item.riskScore >= 60;
                const medRisk = !highRisk && item.riskScore >= 30;
                const riskTextColor = highRisk
                  ? 'text-rose-600 dark:text-[#EF4444]'
                  : medRisk
                  ? 'text-amber-600 dark:text-[#F59E0B]'
                  : 'text-emerald-600 dark:text-[#10B981]';
                return (
                  <button
                    key={`${item.chain}-${item.address}`}
                    type="button"
                    onClick={() => {
                      const nextChain = toSecurityChain(item.chain as SpecificChainKey);
                      setScannerChain(nextChain);
                      setAddressInput(item.address);
                      void runScan(nextChain, item.address);
                    }}
                    title={`Re-scan ${item.name} (${item.address}) on ${item.chain}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-mono tabular-nums transition-colors"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.symbol}
                    </span>
                    <span className="text-slate-400 uppercase">{item.chain}</span>
                    <span className={`font-semibold ${riskTextColor}`}>
                      {item.isHoneypot ? 'HONEYPOT' : `${item.riskScore}/100`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {isScanning && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
            <div className="h-6 bg-slate-200 dark:bg-[#1E293B] rounded w-1/3 animate-pulse" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-16 bg-slate-100 dark:bg-[#1E293B] rounded animate-pulse" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] h-48 animate-pulse" />
        </div>
      )}

      {aiBrief && !isScanning && (
        <AiBriefPanel brief={aiBrief} onClose={() => setAiBrief(null)} />
      )}

      {!isScanning && report && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
            <div className="p-5 border-b border-slate-200 dark:border-[#1E293B] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {report.tokenName}
                    </h3>
                    <span className="text-sm font-mono text-slate-500 dark:text-slate-400">
                      {report.tokenSymbol}
                    </span>
                    <span className="text-xs text-[#0052FF] dark:text-[#38BDF8] font-medium">
                      · {CHAIN_CONFIGS[report.chainKey].shortName}
                    </span>
                    <EvidenceBadge
                      status={report.evidenceStatus}
                      lastChecked={report.lastChecked}
                      compact
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span className="break-all">{report.address}</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={sanitizeExternalUrl(report.dexUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, report.dexUrl)}
                      className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>DexScreener</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <span aria-hidden="true">·</span>
                    {(() => {
                      const scanShareUrl = buildShareUrl({
                        module: 'security',
                        chain: report.chainKey,
                        address: report.address,
                      });
                      const scanIntents = buildSocialIntentUrls(
                        scanShareUrl,
                        `Token Security Scan: ${report.tokenName} (${report.tokenSymbol}) on ${CHAIN_CONFIGS[report.chainKey].shortName} scored ${report.riskScore}/100 (${riskLevel.label}) on Qryntex.`,
                        `${report.tokenSymbol} Contract Security Audit`
                      );
                      return (
                        <span className="inline-flex items-center gap-2 font-sans">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(scanShareUrl);
                              if (ok) {
                                setAuditLinkCopied(true);
                                window.setTimeout(() => setAuditLinkCopied(false), 1800);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                          >
                            {auditLinkCopied ? (
                              <>
                                <Check className="w-3 h-3 text-[#10B981]" />
                                <span className="text-[#10B981]">Audit Link Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Audit Link</span>
                              </>
                            )}
                          </button>
                          <a
                            href={scanIntents.x}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, scanIntents.x)}
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Share Scan</span>
                          </a>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Security Risk Score
                    </div>
                    <div
                      className="text-2xl font-bold font-mono tabular-nums"
                      style={{ color: riskLevel.color }}
                    >
                      {report.riskScore}
                      <span className="text-xs font-normal text-slate-400"> / 100</span>
                    </div>
                  </div>
                  <div
                    className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5"
                    style={{
                      borderColor: `${riskLevel.color}40`,
                      backgroundColor: `${riskLevel.color}15`,
                      color: riskLevel.color,
                    }}
                  >
                    {passesSafety ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <ShieldAlert className="w-4 h-4" />
                    )}
                    <span>{riskLevel.label}</span>
                  </div>
                </div>
              </div>

              <SecurityRiskBar score={report.riskScore} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1E293B] border-b border-slate-200 dark:border-[#1E293B]">
              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {report.chainKey === 'solana' ? 'Transferability' : 'Honeypot Check'}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold">
                  {report.isHoneypot ? (
                    <>
                      <XCircle className="w-4 h-4 text-[#EF4444]" />
                      <span className="text-rose-600 dark:text-[#EF4444]">Blocked / Honeypot</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                      <span className="text-emerald-600 dark:text-[#10B981]">Transferable</span>
                    </>
                  )}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {report.chainKey === 'solana' ? 'Top 10 Holders' : 'Buy / Sell Tax'}
                </div>
                <div className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {report.chainKey === 'solana' && report.solanaExtras
                    ? `${report.solanaExtras.top10HolderPercent.toFixed(1)}%`
                    : `${report.buyTax.toFixed(1)}% / ${report.sellTax.toFixed(1)}%`}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">DEX Liquidity</div>
                <div className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {report.liquidityUsd > 0 ? formatUsd(report.liquidityUsd, true) : 'Unindexed'}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Holder Count</div>
                <div className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {report.holderCount > 0 ? formatCompactNumber(report.holderCount) : 'N/A'}
                </div>
              </div>
            </div>

            {report.chainKey === 'solana' && report.solanaExtras ? (
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Freeze Authority</span>
                  <span
                    className={`font-semibold ${
                      report.solanaExtras.freezeAuthorityActive
                        ? 'text-rose-600 dark:text-[#EF4444]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.solanaExtras.freezeAuthorityActive ? 'Active (Risk)' : 'Revoked'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Mint Authority</span>
                  <span
                    className={`font-semibold ${
                      report.solanaExtras.mintAuthorityActive
                        ? 'text-amber-600 dark:text-[#F59E0B]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.solanaExtras.mintAuthorityActive ? 'Active (Mintable)' : 'Revoked'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Metadata Mutability</span>
                  <span
                    className={`font-semibold ${
                      report.solanaExtras.mutableMetadata
                        ? 'text-amber-600 dark:text-[#F59E0B]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.solanaExtras.mutableMetadata ? 'Mutable' : 'Immutable'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Top 10 Concentration</span>
                  <span
                    className={`font-mono font-semibold ${
                      report.solanaExtras.top10HolderPercent > 40
                        ? 'text-rose-600 dark:text-[#EF4444]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.solanaExtras.top10HolderPercent.toFixed(1)}%
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Open Source Verified</span>
                  <span
                    className={`font-semibold ${
                      report.isOpenSource
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {report.isOpenSource ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Mintable Authority</span>
                  <span
                    className={`font-semibold ${
                      report.isMintable
                        ? 'text-amber-600 dark:text-[#F59E0B]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.isMintable ? 'Mint Function Present' : 'Supply Fixed'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">Upgradeable Proxy</span>
                  <span
                    className={`font-semibold ${
                      report.isProxy
                        ? 'text-amber-600 dark:text-[#F59E0B]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.isProxy ? 'Proxy Contract' : 'Immutable Logic'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-700 dark:text-slate-300">
                    Owner Balance Modification
                  </span>
                  <span
                    className={`font-semibold ${
                      report.ownerCanChangeBalance
                        ? 'text-rose-600 dark:text-[#EF4444]'
                        : 'text-emerald-600 dark:text-[#10B981]'
                    }`}
                  >
                    {report.ownerCanChangeBalance ? 'Warning: Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>
            )}
          </section>

          <aside className="lg:col-span-4 space-y-4">
            {passesSafety ? (
              <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-emerald-200 dark:border-[#10B981]/40 space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-[#10B981]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Safety Checks Passed</span>
                </div>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                  {report.tokenSymbol} on {CHAIN_CONFIGS[report.chainKey].shortName} cleared automated contract risk checks. Compare audited DEX aggregators and bridges before interacting on-chain.
                </p>
                <button
                  type="button"
                  onClick={onOpenRoutersDirectory}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[42px]"
                >
                  <span>Open Verified Routers Directory</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-rose-200 dark:border-[#EF4444]/40 space-y-3 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-[#EF4444]">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Elevated Risk Warning</span>
                </div>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                  This token triggered elevated risk signals or lacks verified DEX liquidity. Inspect the contract on the chain block explorer before interacting.
                </p>
                {(() => {
                  const explorerUrl = sanitizeExternalUrl(
                    `${CHAIN_CONFIGS[report.chainKey].explorerUrl || 'https://etherscan.io'}/token/${report.address}`
                  );
                  return (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, explorerUrl)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[40px]"
                    >
                      <span>Inspect on Block Explorer</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  );
                })()}
              </div>
            )}

            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  {SHOW_PRO_PUBLIC && <Crown className="w-4 h-4 text-[#F59E0B]" />}
                  <span>Advanced Multi-Chain Risk Alerts</span>
                </div>
                {SHOW_PRO_PUBLIC && (
                  <span
                    className={`text-xs font-medium ${
                      isPro ? 'text-emerald-600 dark:text-[#10B981]' : 'text-amber-600 dark:text-[#F59E0B]'
                    }`}
                  >
                    {isPro ? 'Pro Active' : 'Pro Perk'}
                  </span>
                )}
              </div>
              {isPro ? (
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span>Tax Anomaly (&gt;5%)</span>
                    <span
                      className={
                        report.buyTax > 5 || report.sellTax > 5
                          ? 'text-rose-600 dark:text-[#EF4444] font-semibold'
                          : 'text-emerald-600 dark:text-[#10B981]'
                      }
                    >
                      {report.buyTax > 5 || report.sellTax > 5 ? 'Flagged' : 'Clear'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span>Sell Restriction Check</span>
                    <span
                      className={
                        report.cannotSellAll
                          ? 'text-rose-600 dark:text-[#EF4444] font-semibold'
                          : 'text-emerald-600 dark:text-[#10B981]'
                      }
                    >
                      {report.cannotSellAll ? 'Blocked' : 'Pass'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span>Liquidity Depth (&gt;$25K)</span>
                    <span
                      className={
                        report.liquidityUsd < 25000
                          ? 'text-amber-600 dark:text-[#F59E0B] font-semibold'
                          : 'text-emerald-600 dark:text-[#10B981]'
                      }
                    >
                      {report.liquidityUsd < 25000 ? 'Thin Pool' : 'Healthy'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Unlock full multi-vector tax anomaly, thin-liquidity, and hidden owner privilege alerts across 12 chains.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenProModal}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-[#F59E0B]/40 hover:border-[#F59E0B] text-xs font-semibold text-amber-600 dark:text-[#F59E0B]"
                  >
                    Unlock Pro Risk Alerts
                  </button>
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <HardDrive className="w-4 h-4 text-[#0052FF]" />
                <span>Secure Your Assets with Hardware Wallet</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Keep multi-chain EVM and Solana private keys offline. Sign every DeFi interaction safely with hardware cold storage.
              </p>
              <a
                href={safeHwUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, safeHwUrl)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[40px]"
              >
                <span>Hardware Cold Storage</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <ShieldOff className="w-4 h-4 text-[#F59E0B]" />
                <span>Revoke Risky Token Approvals</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Audit and revoke unlimited ERC-20 spending allowances across EVM chains.
              </p>
              <a
                href={safeRevokeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, safeRevokeUrl)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[40px]"
              >
                <span>Open Approval Revoker</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </aside>
        </div>
      )}

      {/* Live DeFi & Bridge Exploit Feed (DefiLlama Hacks API) */}
      <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
        <div className="p-4 md:p-5 border-b border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Web3 Exploit &amp; Security Incident Feed
              </h3>
              <DataProvenanceBadge
                provenance={getModuleProvenance(['src-defillama-hacks'], 'DefiLlama Hacks API')}
                compact
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Showing {hacksStats.count} disclosed incidents ({formatUsd(hacksStats.totalUsd, true)} extracted · {hacksStats.bridgeCount} bridge incidents) via DefiLlama Open Security Database.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={hacksSearch}
                onChange={(e) => setHacksSearch(e.target.value)}
                placeholder="Filter protocol, chain, vector..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>
            <a
              href={sanitizeExternalUrl('https://defillama.com/hacks')}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => openExternalUrl(e, 'https://defillama.com/hacks')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0"
            >
              <span>DefiLlama Hacks Archive</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                <th className="py-3 px-4">Protocol / Target</th>
                <th className="py-3 px-4">Classification &amp; Technique</th>
                <th className="py-3 px-4">Chains</th>
                <th className="py-3 px-4 text-right">Amount Extracted</th>
                <th className="py-3 px-4 text-right">Date</th>
                <th className="py-3 px-4 text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
              {filteredHacks.slice(0, 15).map((hack, idx) => {
                const targetUrl = sanitizeExternalUrl(
                  hack.source && /^https?:\/\//i.test(hack.source)
                    ? hack.source
                    : 'https://defillama.com/hacks'
                );
                return (
                  <tr
                    key={`${hack.name}-${hack.date}-${idx}`}
                    className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {hack.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {hack.targetType || 'Protocol'}
                        {hack.bridgeHack ? ' · Bridge Incident' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-rose-600 dark:text-[#EF4444]">
                        {hack.classification || 'Security Incident'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {hack.technique || 'Undisclosed Vector'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {hack.chain?.length ? hack.chain.join(', ') : 'Multi-Chain'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {typeof hack.amount === 'number' && hack.amount > 0
                        ? formatUsd(hack.amount, true)
                        : 'Undisclosed'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {hack.date ? new Date(hack.date * 1000).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, targetUrl)}
                        className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                      >
                        <span>Report</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                );
              })}
              {filteredHacks.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {hacksLoading
                      ? 'Fetching live DefiLlama exploit telemetry...'
                      : hacksError || 'No exploit incidents matched your filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
