import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Megaphone,
  Rocket,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS } from '../data/chains';
import type {
  ChainKey,
  CoinMarketItem,
  DefiProtocol,
  FearGreedData,
  GlobalMarketStats,
  ModuleId,
  ProjectProfile,
  StablecoinAsset,
} from '../types';
import { formatPercent, formatUsd } from '../utils/format';
import { openExternalUrl } from '../utils/links';
import {
  buildShareUrl,
  buildSocialIntentUrls,
  copyTextToClipboard,
  MODULE_SEO_META,
} from '../utils/share';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeModule: ModuleId;
  selectedChain: ChainKey;
  selectedProject: ProjectProfile | null;
  globalStats: GlobalMarketStats;
  fearGreed: FearGreedData;
  coins?: CoinMarketItem[];
  protocols?: DefiProtocol[];
  stablecoins?: StablecoinAsset[];
  initialTab?: 'share' | 'launch';
  onSelectModule?: (mod: ModuleId) => void;
}

const LAUNCH_CHECKLIST_STORAGE_KEY = 'qryntex:launch_checklist_v1';

const LAUNCH_CHECKLIST_ITEMS = [
  {
    id: 'publish-live',
    title: '1. Publish app live using the AI Studio Publish action',
    detail: 'Ensure the public production URL is active and accessible without login.',
  },
  {
    id: 'gsc-sitemap',
    title: '2. Submit sitemap.xml to Google Search Console & Bing Webmaster',
    detail: 'Submit /sitemap.xml so all 21 indexed URLs (20 module deep links + home) and /llms.txt for AI search get crawled.',
  },
  {
    id: 'x-thread',
    title: '3. Post & pin the 3-part Launch Thread on @QryntexHQ (X)',
    detail: 'Link directly to the live Token Security Scanner & Airdrops Hub to maximize click-through.',
  },
  {
    id: 'communities',
    title: '4. Share the Security Scanner & VC Rounds tools in Telegram, Discord & Reddit',
    detail: 'Lead with free utility (zero-login honeypot scanner + live VC funding tracker) instead of generic promos.',
  },
  {
    id: 'directories',
    title: '5. Submit Qryntex to Web3 & AI tool directories',
    detail: 'List on Product Hunt, Alchemy Dapp Store, DefiLlama Ecosystem, and Base/Ethereum developer showcases.',
  },
];

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  activeModule,
  selectedChain,
  selectedProject,
  globalStats,
  fearGreed,
  coins = [],
  protocols = [],
  stablecoins = [],
  initialTab = 'share',
  onSelectModule,
}) => {
  const [tab, setTab] = useState<'share' | 'launch'>(initialTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LAUNCH_CHECKLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const currentUrl = buildShareUrl({
    module: activeModule,
    chain: selectedChain,
    projectSlug: selectedProject?.slug,
  });

  const rootUrl = buildShareUrl({ module: 'market' });
  const binanceUrl = buildShareUrl({ module: 'binance' });
  const scannerUrl = buildShareUrl({ module: 'security' });
  const alphaUrl = buildShareUrl({ module: 'alpha' });
  const fundraisingUrl = buildShareUrl({ module: 'fundraising' });

  const moduleMeta = MODULE_SEO_META[activeModule];
  const chainLabel =
    selectedChain === 'all' ? '30+ blockchains' : CHAIN_CONFIGS[selectedChain].name;

  const defaultPostText = selectedProject
    ? `Checking ${selectedProject.name} ($${selectedProject.ticker}) on Qryntex — 360° evidence scorecard, funding transparency, and contract links in one $0 free-access terminal.`
    : `Tracking ${moduleMeta.shortName} across ${chainLabel} on Qryntex · Global Market Cap ${formatUsd(
        globalStats.totalMarketCapUsd,
        true
      )} · Fear & Greed ${fearGreed.value} (${fearGreed.classification}). Free open terminal:`;

  const [customPostText, setCustomPostText] = useState(defaultPostText);

  useEffect(() => {
    setCustomPostText(defaultPostText);
  }, [defaultPostText, isOpen]);

  if (!isOpen) return null;

  const triggerCopy = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const toggleStep = (id: string) => {
    const next = checkedSteps.includes(id)
      ? checkedSteps.filter((s) => s !== id)
      : [...checkedSteps, id];
    setCheckedSteps(next);
    try {
      localStorage.setItem(LAUNCH_CHECKLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const intents = buildSocialIntentUrls(
    currentUrl,
    customPostText,
    selectedProject
      ? `${selectedProject.name} ($${selectedProject.ticker}) — Qryntex Intelligence`
      : moduleMeta.title
  );

  const intelUrl = buildShareUrl({ module: 'intelligence' });
  const btc = coins.find((c) => c.symbol.toLowerCase() === 'btc');
  const eth = coins.find((c) => c.symbol.toLowerCase() === 'eth');
  const sol = coins.find((c) => c.symbol.toLowerCase() === 'sol');
  const topProtocol = protocols[0];
  const stableSupply = stablecoins.reduce((s, x) => s + (x.circulatingUsd || 0), 0);
  const liveSnapshotLine = [
    btc ? `BTC ${formatUsd(btc.current_price)} (${formatPercent(btc.price_change_percentage_24h || 0)})` : '',
    eth ? `ETH ${formatUsd(eth.current_price)} (${formatPercent(eth.price_change_percentage_24h || 0)})` : '',
    sol ? `SOL ${formatUsd(sol.current_price)} (${formatPercent(sol.price_change_percentage_24h || 0)})` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const launchTemplates = [
    {
      id: 'x-daily-pulse',
      platform: 'X (Twitter) Live Market Thread Starter (Auto-Filled)',
      content: `Crypto Market Pulse — Live from Qryntex ($0 free terminal)\n\n${
        liveSnapshotLine || `Global Cap: ${formatUsd(globalStats.totalMarketCapUsd, true)}`
      }\n• Fear & Greed: ${fearGreed.value}/100 (${fearGreed.classification})\n${
        stableSupply > 0 ? `• Tracked Stablecoins: ${formatUsd(stableSupply, true)}\n` : ''
      }${
        topProtocol ? `• Top DeFi Protocol: ${topProtocol.name} (${formatUsd(topProtocol.tvl, true)} TVL)\n` : ''
      }\nAsk our live AI terminal any crypto question free (no login): ${intelUrl}`,
    },
    {
      id: 'x-launch',
      platform: 'X (Twitter) Product Feature Thread',
      content: `Built a 100% free, zero-login multi-chain crypto intelligence terminal — Qryntex.\n\n• Ask any crypto question grounded in 76 live APIs & protocol adapters\n• 9-exchange Spot comparator (Binance, Coinbase, Kraken, OKX, Crypto.com, Bybit, Bitget, Gate.io, KuCoin)\n• EVM + Solana contract rug scanner & live exploit feed\n• DeFi TVL, yields, DEX volumes & verified VC rounds\n\nTry it live: ${intelUrl}\nSpot Terminal: ${binanceUrl}`,
    },
    {
      id: 'tg-discord',
      platform: 'Telegram / Discord Community Post',
      content: `Free Web3 & CEX intelligence terminal worth bookmarking: Qryntex\n\n- Live AI Crypto Q&A & Entity Graph (76 APIs): ${intelUrl}\n- 9-exchange Spot matrix + live order books: ${binanceUrl}\n- Contract honeypot scanner (12 chains + Solana) & Exploit feed: ${scannerUrl}\n- Active airdrops, unlocks & grants tracker: ${alphaUrl}\n- Verified VC fundraising rounds: ${fundraisingUrl}\n\nZero signup, zero paid gate.`,
    },
    {
      id: 'reddit-post',
      platform: 'Reddit (r/defi · r/CryptoCurrency · r/ethfinance) Discussion',
      content: `Sharing a free crypto intelligence terminal (Qryntex) comparing live markets across 9 exchanges, DeFi yields, stablecoin pegs & on-chain risk\n\nPulls from 76 registered public read-only APIs & protocol adapters (Binance, Coinbase, Kraken, OKX, Crypto.com, Bybit, Bitget, Gate.io, KuCoin, CoinGecko, DefiLlama, GoPlus, DexScreener) with direct primary source links and zero paywalls.${
        liveSnapshotLine ? `\n\nToday's live snapshot: ${liveSnapshotLine} · Fear & Greed ${fearGreed.value} (${fearGreed.classification}).` : ''
      }\n\nExplore free: ${intelUrl}`,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share Qryntex & Launch Distribution Kit"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Share Intelligence &amp; Growth Distribution Kit
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Deep-link any module, export structured insights, and distribute across Web3 channels
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 dark:border-[#1E293B] flex items-center gap-2 bg-white dark:bg-[#0F1623]">
          <button
            type="button"
            onClick={() => setTab('share')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              tab === 'share'
                ? 'border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Share This View
          </button>
          <button
            type="button"
            onClick={() => setTab('launch')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              tab === 'launch'
                ? 'border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Launch &amp; Distribution Playbook</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {tab === 'share' ? (
            <>
              {/* Canonical Deep Link Box */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Direct Deep Link ({selectedProject ? selectedProject.name : moduleMeta.shortName})
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Opens exact tab &amp; chain filter
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={currentUrl}
                    aria-label="Shareable Qryntex deep link"
                    className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] font-mono text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => triggerCopy('url', currentUrl)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'url' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Deep Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Editable Social Caption + 1-Click Share Intents */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="share-caption-input"
                    className="font-semibold text-slate-900 dark:text-white"
                  >
                    Customize Social Post Text
                  </label>
                  <button
                    type="button"
                    onClick={() => triggerCopy('post', `${customPostText} ${currentUrl}`)}
                    className="text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                  >
                    {copiedKey === 'post' ? 'Copied post + link!' : 'Copy post + link'}
                  </button>
                </div>
                <textarea
                  id="share-caption-input"
                  rows={3}
                  value={customPostText}
                  onChange={(e) => setCustomPostText(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <a
                    href={intents.x}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, intents.x)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-semibold transition-colors"
                  >
                    <span>Post on X</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={intents.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, intents.telegram)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0088CC] hover:bg-[#0077B3] text-white font-semibold transition-colors"
                  >
                    <span>Telegram</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={intents.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, intents.linkedin)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0A66C2] hover:bg-[#0958A8] text-white font-semibold transition-colors"
                  >
                    <span>LinkedIn</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={intents.reddit}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, intents.reddit)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#FF4500] hover:bg-[#E03D00] text-white font-semibold transition-colors"
                  >
                    <span>Reddit</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* High-Conversion Tool Deep Links */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
                <div className="font-semibold text-slate-900 dark:text-white">
                  High-Engagement Tool Links (Great for Sharing)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'binance' as ModuleId,
                        label: 'Market & Pulse: Binance Spot Terminal',
                        url: binanceUrl,
                        icon: BarChart3,
                      },
                      {
                        id: 'security' as ModuleId,
                        label: 'Token Rug & Exploit Scanner',
                        url: scannerUrl,
                        icon: ShieldCheck,
                      },
                      {
                        id: 'alpha' as ModuleId,
                        label: 'Airdrops & Grants',
                        url: alphaUrl,
                        icon: Sparkles,
                      },
                      {
                        id: 'fundraising' as ModuleId,
                        label: 'VC Funding Rounds',
                        url: fundraisingUrl,
                        icon: Rocket,
                      },
                    ] as const
                  ).map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <div
                        key={tool.id}
                        className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectModule) {
                              onSelectModule(tool.id);
                              onClose();
                            }
                          }}
                          className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 hover:text-[#0052FF] truncate"
                        >
                          <Icon className="w-3.5 h-3.5 text-[#0052FF] shrink-0" />
                          <span className="truncate">{tool.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerCopy(tool.id, tool.url)}
                          aria-label={`Copy ${tool.label} link`}
                          className="p-1.5 rounded bg-slate-100 dark:bg-[#070B12] text-slate-600 dark:text-slate-300 hover:text-[#0052FF]"
                        >
                          {copiedKey === tool.id ? (
                            <Check className="w-3 h-3 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Practical Launch Distribution Checklist */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Founder Distribution Checklist
                  </span>
                  <span className="font-mono text-[11px] text-[#0052FF] dark:text-[#38BDF8]">
                    {checkedSteps.length}/{LAUNCH_CHECKLIST_ITEMS.length} completed
                  </span>
                </div>
                <div className="space-y-2">
                  {LAUNCH_CHECKLIST_ITEMS.map((step) => {
                    const done = checkedSteps.includes(step.id);
                    return (
                      <label
                        key={step.id}
                        className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] cursor-pointer hover:border-[#0052FF]"
                      >
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => toggleStep(step.id)}
                          className="mt-0.5 rounded border-slate-300 text-[#0052FF] focus:ring-[#0052FF]"
                        />
                        <div className="min-w-0">
                          <div
                            className={`font-semibold ${
                              done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {step.title}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {step.detail}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Search & AI Indexing Discovery Files */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Search &amp; AI Indexing Files (Ready to Submit)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { key: 'idx-sitemap', label: 'sitemap.xml', path: '/sitemap.xml', hint: '21 URLs' },
                    { key: 'idx-robots', label: 'robots.txt', path: '/robots.txt', hint: 'Search & AI bots' },
                    { key: 'idx-llms', label: 'llms.txt', path: '/llms.txt', hint: 'AI discovery index' },
                  ].map((file) => {
                    const fullUrl =
                      typeof window !== 'undefined'
                        ? `${window.location.origin}${file.path}`
                        : `https://ais-pre-xklr3e3nn5skrz4a34oer4-349114588874.asia-east1.run.app${file.path}`;
                    return (
                      <div
                        key={file.key}
                        className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                      >
                        <a
                          href={file.path}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                        >
                          <div className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                            {file.label}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {file.hint}
                          </div>
                        </a>
                        <button
                          type="button"
                          onClick={() => triggerCopy(file.key, fullUrl)}
                          aria-label={`Copy ${file.label} URL`}
                          className="p-1.5 rounded bg-slate-100 dark:bg-[#070B12] text-slate-600 dark:text-slate-300 hover:text-[#0052FF] shrink-0"
                        >
                          {copiedKey === file.key ? (
                            <Check className="w-3 h-3 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ready-to-Post Copy Templates */}
              <div className="space-y-3">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Ready-to-Post Community Announcements
                </div>
                {launchTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {tpl.platform}
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerCopy(tpl.id, tpl.content)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200"
                      >
                        {copiedKey === tpl.id ? (
                          <>
                            <Check className="w-3 h-3 text-[#10B981]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Post</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-[#0F1623] p-3 rounded-lg border border-slate-200 dark:border-[#1E293B]">
                      {tpl.content}
                    </pre>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
