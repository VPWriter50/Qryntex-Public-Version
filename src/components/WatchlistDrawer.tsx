import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Calendar,
  Check,
  Coins,
  Copy,
  Download,
  ExternalLink,
  Rocket,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { MasterConfig, ModuleId, SpecificChainKey } from '../types';
import { formatUsd, shortenAddress } from '../utils/format';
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

interface WatchlistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  walletAddress: string | null;
  config: MasterConfig;
  onSelectModule: (mod: ModuleId) => void;
  onInspectWallet: (address: string, chainKey: SpecificChainKey) => void;
}

export const WatchlistDrawer: React.FC<WatchlistDrawerProps> = ({
  isOpen,
  onClose,
  walletAddress,
  config,
  onSelectModule,
  onInspectWallet,
}) => {
  const [wallets, setWallets] = useState<WatchlistedWallet[]>([]);
  const [salesIds, setSalesIds] = useState<string[]>([]);
  const [unlockIds, setUnlockIds] = useState<string[]>([]);
  const [grantIds, setGrantIds] = useState<string[]>([]);
  const [eventIds, setEventIds] = useState<string[]>([]);
  const [airdropChecklists, setAirdropChecklists] = useState<Record<string, string[]>>({});
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setWallets(loadWalletWatchlist(walletAddress));
    setSalesIds(loadWatchedSales(walletAddress));
    setUnlockIds(loadWatchedUnlocks(walletAddress));
    setGrantIds(loadBookmarkedGrants(walletAddress));
    setEventIds(loadBookmarkedEvents(walletAddress));
    setAirdropChecklists(loadAirdropChecklists(walletAddress));
  }, [isOpen, walletAddress]);

  if (!isOpen) return null;

  const watchedSales = config.idoSales.filter((s) => salesIds.includes(s.id));
  const watchedUnlocks = config.tokenUnlocks.filter((u) => unlockIds.includes(u.id));
  const bookmarkedGrants = config.grants.filter((g) => grantIds.includes(g.id));
  const bookmarkedEvents = config.events.filter((e) => eventIds.includes(e.id));
  const activeAirdrops = config.airdrops.filter(
    (a) => (airdropChecklists[a.id] || []).length > 0
  );

  const totalCount =
    wallets.length +
    watchedSales.length +
    watchedUnlocks.length +
    bookmarkedGrants.length +
    bookmarkedEvents.length +
    activeAirdrops.length;

  const handleCopySummary = async () => {
    const lines = [
      'Qryntex Research Watchlist Summary',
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
      exportedAt: new Date().toISOString(),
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
    a.download = `qryntex-watchlist-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
          {totalCount === 0 && (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-center space-y-2">
              <p className="text-slate-800 dark:text-slate-300 font-medium">
                No saved items in your local watchlist yet.
              </p>
              <p className="text-slate-500">
                Bookmark wallets in Wallet Profiler, watch IDOs/Unlocks, save Grants &amp; Events, or check campaign tasks—everything persists automatically in browser localStorage.
              </p>
            </div>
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

        {totalCount > 0 && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Copied Summary</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#0052FF]" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
