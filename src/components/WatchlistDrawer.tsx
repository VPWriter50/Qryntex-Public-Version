import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  Check,
  Coins,
  Copy,
  Download,
  ExternalLink,
  FileText,
  PieChart,
  Plus,
  Rocket,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  addResearchNote,
  deleteResearchNote,
  getFavoriteCoinIds,
  getPriceTargets,
  getResearchNotes,
  PRICE_TARGETS_KEY,
  FAVORITE_COINS_KEY,
  saveResearchNotes,
  toggleFavoriteCoin,
  type ResearchNoteItem,
} from '../services/retentionStore';
import type { CoinMarketItem, MasterConfig, ModuleId, SpecificChainKey } from '../types';
import { formatPercent, formatUsd, shortenAddress } from '../utils/format';
import { copyTextToClipboard } from '../utils/share';
import {
  loadAirdropChecklists,
  loadBookmarkedEvents,
  loadBookmarkedGrants,
  loadWalletWatchlist,
  loadWatchedSales,
  loadWatchedUnlocks,
  saveBookmarkedEvents,
  saveBookmarkedGrants,
  saveWalletWatchlist,
  saveWatchedSales,
  saveWatchedUnlocks,
  type WatchlistedWallet,
} from '../utils/storage';

interface PortfolioHolding {
  coinId: string;
  units: number;
}

const PORTFOLIO_STORAGE_KEY = 'qryntex_portfolio_holdings_v1';
const ALLOC_COLORS = ['#0052FF', '#10B981', '#38BDF8', '#F59E0B', '#8B5CF6', '#EC4899'];

function loadPortfolioHoldings(): PortfolioHolding[] {
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is PortfolioHolding =>
        x && typeof x.coinId === 'string' && typeof x.units === 'number' && Number.isFinite(x.units) && x.units > 0
    );
  } catch {
    return [];
  }
}

function savePortfolioHoldings(items: PortfolioHolding[]): void {
  try {
    window.localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

interface WatchlistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  walletAddress: string | null;
  config: MasterConfig;
  coins?: CoinMarketItem[];
  onSelectModule: (mod: ModuleId) => void;
  onInspectWallet: (address: string, chainKey: SpecificChainKey) => void;
  onAskIntelligence?: (question: string) => void;
}

export const WatchlistDrawer: React.FC<WatchlistDrawerProps> = ({
  isOpen,
  onClose,
  walletAddress,
  config,
  coins = [],
  onSelectModule,
  onInspectWallet,
  onAskIntelligence,
}) => {
  const [wallets, setWallets] = useState<WatchlistedWallet[]>([]);
  const [salesIds, setSalesIds] = useState<string[]>([]);
  const [unlockIds, setUnlockIds] = useState<string[]>([]);
  const [grantIds, setGrantIds] = useState<string[]>([]);
  const [eventIds, setEventIds] = useState<string[]>([]);
  const [airdropChecklists, setAirdropChecklists] = useState<Record<string, string[]>>({});
  const [holdings, setHoldings] = useState<PortfolioHolding[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [notes, setNotes] = useState<ResearchNoteItem[]>([]);
  const [noteTag, setNoteTag] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [importStatus, setImportStatus] = useState<string>('');
  const [selectedCoinId, setSelectedCoinId] = useState<string>('');
  const [unitsInput, setUnitsInput] = useState<string>('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setWallets(loadWalletWatchlist(walletAddress));
    setSalesIds(loadWatchedSales(walletAddress));
    setUnlockIds(loadWatchedUnlocks(walletAddress));
    setGrantIds(loadBookmarkedGrants(walletAddress));
    setEventIds(loadBookmarkedEvents(walletAddress));
    setAirdropChecklists(loadAirdropChecklists(walletAddress));
    setHoldings(loadPortfolioHoldings());
    setFavoriteIds(getFavoriteCoinIds());
    setNotes(getResearchNotes());
    setImportStatus('');
  }, [isOpen, walletAddress]);

  const effectiveCoinId = selectedCoinId || coins[0]?.id || '';

  const portfolioStats = useMemo(() => {
    const rows = holdings
      .map((h) => {
        const coin = coins.find((c) => c.id === h.coinId);
        if (!coin) return null;
        const value = h.units * coin.current_price;
        const chgPct = Number(coin.price_change_percentage_24h) || 0;
        const prevValue = chgPct > -100 ? value / (1 + chgPct / 100) : value;
        const pnlUsd = value - prevValue;
        return {
          ...h,
          coin,
          value,
          chgPct,
          pnlUsd,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => b.value - a.value);

    const totalValue = rows.reduce((s, r) => s + r.value, 0);
    const totalPnlUsd = rows.reduce((s, r) => s + r.pnlUsd, 0);
    const totalPrev = totalValue - totalPnlUsd;
    const totalPnlPct = totalPrev > 0 ? (totalPnlUsd / totalPrev) * 100 : 0;

    const byPerf = [...rows].sort((a, b) => b.chgPct - a.chgPct);
    const best = byPerf[0] || null;
    const worst = byPerf.length > 1 ? byPerf[byPerf.length - 1] : null;

    return { rows, totalValue, totalPnlUsd, totalPnlPct, best, worst };
  }, [holdings, coins]);

  const handleAddHolding = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedUnits = parseFloat(unitsInput);
    if (!effectiveCoinId || !Number.isFinite(parsedUnits) || parsedUnits <= 0) return;
    const existing = holdings.find((h) => h.coinId === effectiveCoinId);
    const next = existing
      ? holdings.map((h) =>
          h.coinId === effectiveCoinId ? { ...h, units: h.units + parsedUnits } : h
        )
      : [...holdings, { coinId: effectiveCoinId, units: parsedUnits }];
    setHoldings(next);
    savePortfolioHoldings(next);
    setUnitsInput('');
  };

  const handleUpdateUnits = (coinId: string, raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val <= 0) return;
    const next = holdings.map((h) => (h.coinId === coinId ? { ...h, units: val } : h));
    setHoldings(next);
    savePortfolioHoldings(next);
  };

  const handleRemoveHolding = (coinId: string) => {
    const next = holdings.filter((h) => h.coinId !== coinId);
    setHoldings(next);
    savePortfolioHoldings(next);
  };

  if (!isOpen) return null;

  const watchedSales = config.idoSales.filter((s) => salesIds.includes(s.id));
  const watchedUnlocks = config.tokenUnlocks.filter((u) => unlockIds.includes(u.id));
  const bookmarkedGrants = config.grants.filter((g) => grantIds.includes(g.id));
  const bookmarkedEvents = config.events.filter((e) => eventIds.includes(e.id));
  const activeAirdrops = config.airdrops.filter(
    (a) => (airdropChecklists[a.id] || []).length > 0
  );

  const starredCoins = coins.filter((c) => favoriteIds.includes(c.id));

  const totalCount =
    holdings.length +
    starredCoins.length +
    notes.length +
    wallets.length +
    watchedSales.length +
    watchedUnlocks.length +
    bookmarkedGrants.length +
    bookmarkedEvents.length +
    activeAirdrops.length;

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setNotes(addResearchNote(noteTag || 'MARKET', noteInput));
    setNoteInput('');
    setNoteTag('');
  };

  const handleCopySummary = async () => {
    const lines = [
      'Qryntex Research Watchlist & Journal Summary',
      ...portfolioStats.rows.map(
        (r) => `- Holding: ${r.units} ${r.coin.symbol.toUpperCase()} (${formatUsd(r.value)})`
      ),
      ...starredCoins.map((c) => `- Starred: ${c.symbol.toUpperCase()} (${formatUsd(c.current_price)})`),
      ...notes.map((n) => `- Note [${n.tag}]: ${n.text}`),
      ...wallets.map((w) => `- Wallet: ${w.label} (${w.chain.toUpperCase()} · ${w.address})`),
      ...watchedSales.map((s) => `- Token Sale: ${s.projectName} ($${s.ticker}) via ${s.launchpad}`),
      ...watchedUnlocks.map((u) => `- Unlock: ${u.name} (${u.token}) on ${u.unlockDate}`),
      ...bookmarkedGrants.map((g) => `- Grant: ${g.program} (${g.poolSize})`),
      ...bookmarkedEvents.map((e) => `- Event: ${e.name} (${e.dateRange})`),
    ];
    const ok = await copyTextToClipboard(lines.join('\n'));
    if (ok) {
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    }
  };

  const handleExportJson = () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      holdings,
      favoriteCoinIds: favoriteIds,
      priceTargets: getPriceTargets(),
      notes,
      wallets,
      watchedSales: watchedSales.map((s) => ({ id: s.id, projectName: s.projectName, ticker: s.ticker })),
      watchedUnlocks: watchedUnlocks.map((u) => ({ id: u.id, name: u.name, token: u.token })),
      bookmarkedGrants: bookmarkedGrants.map((g) => ({ id: g.id, program: g.program })),
      bookmarkedEvents: bookmarkedEvents.map((e) => ({ id: e.id, name: e.name })),
      airdropChecklists,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qryntex-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.holdings)) {
          const valid = parsed.holdings.filter(
            (x: PortfolioHolding) =>
              x && typeof x.coinId === 'string' && typeof x.units === 'number' && x.units > 0
          );
          setHoldings(valid);
          savePortfolioHoldings(valid);
        }
        if (Array.isArray(parsed.favoriteCoinIds)) {
          const favs = parsed.favoriteCoinIds.filter((x: unknown): x is string => typeof x === 'string');
          setFavoriteIds(favs);
          window.localStorage.setItem(FAVORITE_COINS_KEY, JSON.stringify(favs));
        }
        if (Array.isArray(parsed.priceTargets)) {
          window.localStorage.setItem(PRICE_TARGETS_KEY, JSON.stringify(parsed.priceTargets.slice(0, 40)));
        }
        if (Array.isArray(parsed.notes)) {
          const validNotes = parsed.notes.filter(
            (n: ResearchNoteItem) => n && typeof n.id === 'string' && typeof n.text === 'string'
          );
          setNotes(validNotes);
          saveResearchNotes(validNotes);
        }
        if (Array.isArray(parsed.wallets)) {
          setWallets(parsed.wallets);
          saveWalletWatchlist(parsed.wallets, walletAddress);
        }
        setImportStatus('Backup restored locally.');
      } catch {
        setImportStatus('Invalid JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Persistent Watchlist Drawer"
    >
      <aside
        className="w-full max-w-md bg-white dark:bg-[#0F1623] border-l border-slate-200 dark:border-[#1E293B] h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Saved Watchlist &amp; Bookmarks
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">({totalCount})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close watchlist drawer"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Local Portfolio Value & 24h P&L Tracker */}
          {coins.length > 0 && (
            <section className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <PieChart className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                  <span>Local Portfolio Tracker</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Browser-local · Live prices
                </span>
              </div>

              {portfolioStats.rows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Value</div>
                      <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {formatUsd(portfolioStats.totalValue)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">24h P&amp;L</div>
                      <div
                        className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                          portfolioStats.totalPnlUsd >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {portfolioStats.totalPnlUsd >= 0 ? '+' : ''}
                        {formatUsd(portfolioStats.totalPnlUsd)} ({formatPercent(portfolioStats.totalPnlPct)})
                      </div>
                    </div>
                  </div>

                  {/* Allocation bar */}
                  {portfolioStats.totalValue > 0 && (
                    <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#1E293B]">
                      {portfolioStats.rows.map((r, idx) => {
                        const pct = (r.value / portfolioStats.totalValue) * 100;
                        return (
                          <div
                            key={r.coinId}
                            style={{
                              width: `${Math.max(pct, 2)}%`,
                              backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length],
                            }}
                            title={`${r.coin.symbol.toUpperCase()}: ${pct.toFixed(1)}%`}
                            className="h-full"
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Holdings rows */}
                  <div className="space-y-1.5">
                    {portfolioStats.rows.map((r, idx) => {
                      const allocPct =
                        portfolioStats.totalValue > 0
                          ? (r.value / portfolioStats.totalValue) * 100
                          : 0;
                      return (
                        <div
                          key={r.coinId}
                          className="p-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2 h-2 rounded-sm shrink-0"
                              style={{ backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] }}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {r.coin.symbol.toUpperCase()}{' '}
                                <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                                  {allocPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="flex items-center gap-1 mt-0.5">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={r.units}
                                  onChange={(e) => handleUpdateUnits(r.coinId, e.target.value)}
                                  aria-label={`Units of ${r.coin.name}`}
                                  className="w-20 px-1.5 py-0.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-[11px] tabular-nums text-slate-900 dark:text-white"
                                />
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  units
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right font-mono tabular-nums">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {formatUsd(r.value)}
                              </div>
                              <div
                                className={`text-[11px] ${
                                  r.chgPct >= 0
                                    ? 'text-emerald-600 dark:text-[#10B981]'
                                    : 'text-rose-600 dark:text-[#EF4444]'
                                }`}
                              >
                                {formatPercent(r.chgPct)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveHolding(r.coinId)}
                              aria-label={`Remove ${r.coin.name}`}
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {portfolioStats.best && (
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                      <span>
                        Best:{' '}
                        <strong className="text-emerald-600 dark:text-[#10B981] font-mono">
                          {portfolioStats.best.coin.symbol.toUpperCase()} {formatPercent(portfolioStats.best.chgPct)}
                        </strong>
                      </span>
                      {portfolioStats.worst && (
                        <span>
                          Lagging:{' '}
                          <strong className="text-rose-600 dark:text-[#EF4444] font-mono">
                            {portfolioStats.worst.coin.symbol.toUpperCase()} {formatPercent(portfolioStats.worst.chgPct)}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  {onAskIntelligence && (
                    <button
                      type="button"
                      onClick={() => {
                        const summary = portfolioStats.rows
                          .map((r) => {
                            const pct =
                              portfolioStats.totalValue > 0
                                ? ((r.value / portfolioStats.totalValue) * 100).toFixed(1)
                                : '0.0';
                            return `${r.units} ${r.coin.symbol.toUpperCase()} (${pct}%, ${formatUsd(r.value)})`;
                          })
                          .join(', ');
                        onAskIntelligence(
                          `Analyze my crypto portfolio allocation and risks: ${summary}. Total value ${formatUsd(portfolioStats.totalValue)}, 24h P&L ${formatPercent(portfolioStats.totalPnlPct)}. Highlight concentration risk, correlation, and rebalancing considerations.`
                        );
                        onClose();
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Analyze Portfolio in AI OS</span>
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleAddHolding} className="flex items-center gap-1.5">
                <select
                  value={effectiveCoinId}
                  onChange={(e) => setSelectedCoinId(e.target.value)}
                  aria-label="Select asset to track"
                  className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white"
                >
                  {coins.slice(0, 60).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.symbol.toUpperCase()} — {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Units"
                  value={unitsInput}
                  onChange={(e) => setUnitsInput(e.target.value)}
                  aria-label="Units held"
                  className="w-20 px-2 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] font-mono text-xs tabular-nums text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </section>
          )}

          {totalCount === 0 && (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-center space-y-2">
              <p className="text-slate-800 dark:text-slate-300 font-medium">
                No saved items in your local watchlist yet.
              </p>
              <p className="text-slate-500">
                Add holdings above to track live P&amp;L, bookmark wallets in Wallet Profiler, watch IDOs/Unlocks, save Grants &amp; Events, or check campaign tasks—everything persists automatically in browser localStorage.
              </p>
            </div>
          )}

          {/* Personal Research & Trade Journal */}
          <section className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <FileText className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Research &amp; Trade Journal ({notes.length})</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Browser-local</span>
            </div>
            <form onSubmit={handleAddNote} className="space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value)}
                  placeholder="Tag (BTC)"
                  maxLength={12}
                  aria-label="Journal note tag"
                  className="w-24 px-2 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] font-mono text-[11px] uppercase text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Save a thesis, entry level, or catalyst..."
                  maxLength={500}
                  aria-label="Journal note text"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-white text-xs font-semibold shrink-0"
                >
                  Save
                </button>
              </div>
            </form>
            {notes.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                        <span className="font-mono font-bold text-[#0052FF] dark:text-[#38BDF8]">
                          {n.tag}
                        </span>
                        <span>·</span>
                        <span>{new Date(n.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-snug mt-0.5 break-words">
                        {n.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotes(deleteResearchNote(n.id))}
                      aria-label="Delete research note"
                      className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Starred Favorite Coins */}
          {starredCoins.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                <span>Starred Coins ({starredCoins.length})</span>
              </div>
              {starredCoins.map((c) => {
                const chg = Number(c.price_change_percentage_24h) || 0;
                return (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('market');
                        onClose();
                      }}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {c.name}{' '}
                        <span className="font-mono text-[11px] font-normal text-slate-500 uppercase">
                          {c.symbol}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] flex items-center gap-1.5">
                        <span className="text-slate-800 dark:text-slate-200 font-semibold">
                          {formatUsd(c.current_price)}
                        </span>
                        <span
                          className={
                            chg >= 0
                              ? 'text-emerald-600 dark:text-[#10B981]'
                              : 'text-rose-600 dark:text-[#EF4444]'
                          }
                        >
                          {formatPercent(chg)}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFavoriteIds(toggleFavoriteCoin(c.id))}
                      aria-label={`Unstar ${c.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </section>
          )}

          {/* Saved Wallets */}
          {wallets.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Wallet className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Saved Wallets ({wallets.length})</span>
              </div>
              {wallets.map((w) => (
                <div
                  key={`${w.chain}-${w.address}`}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onInspectWallet(w.address, (w.chain as SpecificChainKey) || 'ethereum');
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{w.label}</div>
                    <div className="font-mono text-[11px] text-[#0052FF] dark:text-[#38BDF8]">
                      {w.chain.toUpperCase()} · {shortenAddress(w.address)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = wallets.filter(
                        (item) => !(item.address === w.address && item.chain === w.chain)
                      );
                      setWallets(next);
                      saveWalletWatchlist(next, walletAddress);
                    }}
                    aria-label="Remove wallet"
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Active Airdrop Checklists */}
          {activeAirdrops.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Active Campaign Checklists ({activeAirdrops.length})</span>
              </div>
              {activeAirdrops.map((air) => {
                const done = (airdropChecklists[air.id] || []).length;
                return (
                  <button
                    key={air.id}
                    type="button"
                    onClick={() => {
                      onSelectModule('alpha');
                      onClose();
                    }}
                    className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] flex items-center justify-between text-left"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{air.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {air.ecosystemLabel} · {done}/{air.tasks.length} tasks checked
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </section>
          )}

          {/* Watched IDO/ICO Sales */}
          {watchedSales.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Rocket className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Watched Token Sales ({watchedSales.length})</span>
              </div>
              {watchedSales.map((sale) => (
                <div
                  key={sale.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule('launchpads');
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {sale.projectName} (${sale.ticker})
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {sale.launchpad} · {sale.status} · {sale.startDate}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = salesIds.filter((id) => id !== sale.id);
                      setSalesIds(next);
                      saveWatchedSales(next, walletAddress);
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Watched Token Unlocks */}
          {watchedUnlocks.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Coins className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Watched Token Unlocks ({watchedUnlocks.length})</span>
              </div>
              {watchedUnlocks.map((unl) => (
                <div
                  key={unl.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule('alpha');
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {unl.name} ({unl.token})
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {unl.unlockDate} · {formatUsd(unl.unlockValueUsd)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = unlockIds.filter((id) => id !== unl.id);
                      setUnlockIds(next);
                      saveWatchedUnlocks(next, walletAddress);
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Bookmarked Grants */}
          {bookmarkedGrants.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Bookmark className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Bookmarked Grants ({bookmarkedGrants.length})</span>
              </div>
              {bookmarkedGrants.map((g) => (
                <div
                  key={g.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule('alpha');
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{g.program}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{g.poolSize}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = grantIds.filter((id) => id !== g.id);
                      setGrantIds(next);
                      saveBookmarkedGrants(next, walletAddress);
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Bookmarked Events */}
          {bookmarkedEvents.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Bookmarked Events ({bookmarkedEvents.length})</span>
              </div>
              {bookmarkedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule('events');
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{ev.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ev.dateRange} · {ev.location}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = eventIds.filter((id) => id !== ev.id);
                      setEventIds(next);
                      saveBookmarkedEvents(next, walletAddress);
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] space-y-2 shrink-0">
          {importStatus && (
            <div className="text-[11px] font-medium text-emerald-600 dark:text-[#10B981]">
              {importStatus}
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            {totalCount > 0 && (
              <button
                type="button"
                onClick={handleCopySummary}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                {copiedSummary ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#0052FF]" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
            <label className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>Restore</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleExportJson}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup JSON</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
