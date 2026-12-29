import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  ExternalLink,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../../data/chains';
import type { ChainKey, Web3EventItem } from '../../types';
import { fetchLiveWeb3EventsFeed } from '../../services/api';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { loadBookmarkedEvents, saveBookmarkedEvents } from '../../utils/storage';
import { DataProvenanceBadge } from '../DataProvenanceBadge';

interface EventsCalendarProps {
  globalSelectedChain: ChainKey;
  walletAddress: string | null;
  events: Web3EventItem[];
  onAskIntelligence?: (question: string) => void;
}

export const EventsCalendar: React.FC<EventsCalendarProps> = ({
  globalSelectedChain,
  walletAddress,
  events,
  onAskIntelligence,
}) => {
  const [typeFilter, setTypeFilter] = useState<'All' | 'Conference' | 'Hackathon' | 'Meetup'>('All');
  const [chainFilter, setChainFilter] = useState<ChainKey>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'curated' | 'live'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [liveEvents, setLiveEvents] = useState<Web3EventItem[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [isLiveLoaded, setIsLiveLoaded] = useState(false);
  const [bookmarkedEvents, setBookmarkedEvents] = useState<string[]>(() =>
    loadBookmarkedEvents(walletAddress)
  );

  const loadLiveEvents = useCallback(async () => {
    setLiveLoading(true);
    try {
      const res = await fetchLiveWeb3EventsFeed();
      if (res.data.length > 0) {
        setLiveEvents(res.data);
        setIsLiveLoaded(res.isLive);
      }
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveEvents();
  }, [loadLiveEvents]);

  useEffect(() => {
    setBookmarkedEvents(loadBookmarkedEvents(walletAddress));
  }, [walletAddress]);

  useEffect(() => {
    setChainFilter(globalSelectedChain);
  }, [globalSelectedChain]);

  const toggleBookmark = (id: string) => {
    const next = bookmarkedEvents.includes(id)
      ? bookmarkedEvents.filter((x) => x !== id)
      : [...bookmarkedEvents, id];
    setBookmarkedEvents(next);
    saveBookmarkedEvents(next, walletAddress);
  };

  const downloadIcsInvite = (event: Web3EventItem) => {
    const uid = `${event.id}@qryntex.app`;
    const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Qryntex//Web3 Events Calendar//EN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${now}`,
      `SUMMARY:${event.name}`,
      `LOCATION:${event.location}`,
      `DESCRIPTION:${event.description} (${event.prizeOrTicket}) - ${event.url}`,
      `URL:${event.url}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.id}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const mergedEvents = useMemo(() => {
    const seen = new Set<string>();
    const combined: Web3EventItem[] = [];
    for (const evt of [...events, ...liveEvents]) {
      const key = evt.name.toLowerCase().slice(0, 40);
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(evt);
    }
    return combined;
  }, [events, liveEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedEvents
      .filter((evt) => {
        if (typeFilter !== 'All' && evt.eventType !== typeFilter) return false;
        if (chainFilter !== 'all' && evt.chain !== 'all' && evt.chain !== chainFilter) return false;
        const isLiveEvt = evt.id.startsWith('live-evt-');
        if (sourceFilter === 'curated' && isLiveEvt) return false;
        if (sourceFilter === 'live' && !isLiveEvt) return false;
        if (bookmarkedOnly && !bookmarkedEvents.includes(evt.id)) return false;
        if (q) {
          const hay = `${evt.name} ${evt.location} ${evt.description} ${evt.prizeOrTicket}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [mergedEvents, typeFilter, chainFilter, sourceFilter, searchQuery, bookmarkedOnly, bookmarkedEvents]);

  const eventAnalytics = useMemo(() => {
    const total = mergedEvents.length || 1;
    const conferences = mergedEvents.filter((e) => e.eventType === 'Conference').length;
    const hackathons = mergedEvents.filter((e) => e.eventType === 'Hackathon').length;
    const meetups = mergedEvents.filter((e) => e.eventType === 'Meetup').length;
    const liveFeedCount = mergedEvents.filter((e) => e.id.startsWith('live-evt-')).length;
    const curatedCount = mergedEvents.length - liveFeedCount;
    const livePct = Math.round((liveFeedCount / total) * 100);
    return {
      conferences,
      hackathons,
      meetups,
      liveFeedCount,
      curatedCount,
      livePct,
      typeBars: [
        { label: 'Conference' as const, count: conferences, pct: Math.round((conferences / total) * 100), color: 'bg-[#0052FF] dark:bg-[#38BDF8]' },
        { label: 'Hackathon' as const, count: hackathons, pct: Math.round((hackathons / total) * 100), color: 'bg-emerald-500 dark:bg-[#10B981]' },
        { label: 'Meetup' as const, count: meetups, pct: Math.round((meetups / total) * 100), color: 'bg-amber-500 dark:bg-amber-400' },
      ],
    };
  }, [mergedEvents]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Global Web3 Events, Conferences &amp; Hackathons
            </h2>
            <DataProvenanceBadge
              state={isLiveLoaded ? 'live' : 'cached'}
              sourceName={isLiveLoaded ? 'CoinMarketCal + Flagship Ecosystem RSS' : 'Curated Verified Registry'}
              lastObserved={isLiveLoaded ? new Date().toISOString() : '2026-12-18'}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Track {mergedEvents.length} CoinMarketCal market catalysts, flagship summits, and global Web3 hackathons with bookmarks and .ics invites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLiveEvents()}
            disabled={liveLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${liveLoading ? 'animate-spin' : ''}`} />
            <span>Sync Live Events</span>
          </button>
          <button
            type="button"
            onClick={() => setBookmarkedOnly((v) => !v)}
            className={`self-start lg:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors min-h-[38px] whitespace-nowrap ${
              bookmarkedOnly
                ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>My Saved Events ({bookmarkedEvents.length})</span>
          </button>
        </div>
      </div>

      {/* Event Ecosystem Breakdown */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Event Ecosystem Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Format distribution across {mergedEvents.length} indexed summits, developer hackathons, and ecosystem catalysts.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Summarize the highest-impact upcoming crypto conferences, hackathons, and token catalyst events from our calendar and highlight key market themes to watch.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Event Briefing</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Event Format Mix</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Click to filter</span>
            </div>
            <div className="space-y-2">
              {eventAnalytics.typeBars.map((bar) => {
                const isSelected = typeFilter === bar.label;
                return (
                  <button
                    key={bar.label}
                    type="button"
                    onClick={() => setTypeFilter(isSelected ? 'All' : bar.label)}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span
                        className={
                          isSelected
                            ? 'font-semibold text-[#0052FF] dark:text-[#38BDF8]'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {bar.label}s
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {bar.count} ({bar.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bar.color}`}
                        style={{ width: `${Math.max(bar.count > 0 ? 5 : 0, bar.pct)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5 flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Live Feed vs Curated Summits
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {eventAnalytics.liveFeedCount} / {eventAnalytics.curatedCount}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden flex">
              <div
                className="h-full bg-teal-500 dark:bg-[#14B8A6]"
                style={{ width: `${eventAnalytics.livePct}%` }}
              />
              <div
                className="h-full bg-[#0052FF] dark:bg-[#38BDF8]"
                style={{ width: `${Math.max(0, 100 - eventAnalytics.livePct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="text-teal-600 dark:text-[#14B8A6] font-medium">
                Live Catalysts: {eventAnalytics.livePct}%
              </span>
              <span className="text-[#0052FF] dark:text-[#38BDF8] font-medium">
                Curated: {Math.max(0, 100 - eventAnalytics.livePct)}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">Bookmarked</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                {bookmarkedEvents.length}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Saved locally</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">Matching View</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {filteredEvents.length}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Active filters</p>
            </div>
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {(['All', 'Conference', 'Hackathon', 'Meetup'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  typeFilter === t
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {(
              [
                { id: 'all', label: 'All Feeds' },
                { id: 'curated', label: 'Flagship Summits' },
                { id: 'live', label: 'CoinMarketCal Live' },
              ] as const
            ).map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceFilter(src.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  sourceFilter === src.id
                    ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter events by chain"
            value={chainFilter}
            onChange={(e) => setChainFilter(e.target.value as ChainKey)}
            className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            {HEADER_CHAIN_LIST.map((key) => (
              <option key={key} value={key}>
                {CHAIN_CONFIGS[key].name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full xl:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search event, city, or catalyst..."
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
          />
        </div>
      </div>

      {/* Event Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredEvents.map((evt, idx) => {
          const isSaved = bookmarkedEvents.includes(evt.id);
          const safeEventUrl = sanitizeExternalUrl(evt.url);
          return (
            <article
              key={`${evt.id}-${idx}`}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                        {evt.eventType}
                      </span>
                      <span>·</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {evt.dateRange}
                      </span>
                      {evt.isFeatured && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#F59E0B]">
                            <Star className="w-3 h-3 fill-[#F59E0B]" />
                            Featured
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1">
                      <a
                        href={safeEventUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeEventUrl)}
                        className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                      >
                        {evt.name}
                      </a>
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleBookmark(evt.id)}
                    className={`p-2 rounded-lg border transition-colors shrink-0 ${
                      isSaved
                        ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                        : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                    }`}
                    title={isSaved ? 'Remove bookmark' : 'Bookmark event'}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {evt.location}
                  </span>
                  <span className="text-emerald-600 dark:text-[#10B981] font-medium">
                    {evt.prizeOrTicket}
                  </span>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                  {evt.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleBookmark(evt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-medium transition-colors ${
                      isSaved
                        ? 'bg-[#0052FF] border-[#0052FF] text-white'
                        : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{isSaved ? 'Bookmarked' : 'Add to My Calendar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadIcsInvite(evt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-300 font-medium transition-colors"
                    title="Download .ics calendar invite"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    <span>.ICS</span>
                  </button>
                </div>

                <a
                  href={safeEventUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeEventUrl)}
                  className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                >
                  <span>Event Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </article>
          );
        })}

        {filteredEvents.length === 0 && (
          <div className="col-span-full p-10 text-center rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
            No Web3 events matched your current filters.
          </div>
        )}
      </div>
    </div>
  );
};
