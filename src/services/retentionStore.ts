import type { CoinMarketItem, FearGreedData, GlobalMarketStats } from '../types';
import { formatUsd } from '../utils/format';
import type { TriggeredAlert } from './alertRules';

export const FAVORITE_COINS_KEY = 'qryntex:favorite_coins_v1';
export const PRICE_TARGETS_KEY = 'qryntex:price_targets_v1';
export const DAILY_VISIT_KEY = 'qryntex:daily_visit_v1';
export const BROWSER_NOTIF_KEY = 'qryntex:browser_notif_enabled_v1';

export interface PriceTargetAlert {
  id: string;
  coinId: string;
  symbol: string;
  name: string;
  direction: 'above' | 'below';
  targetPrice: number;
  createdAt: string;
}

export interface MarketVisitSnapshot {
  capturedAt: string;
  globalMarketCapUsd: number;
  fearGreedValue: number;
  btcPrice: number | null;
  ethPrice: number | null;
  solPrice: number | null;
}

export interface DailyVisitState {
  streakDays: number;
  totalVisits: number;
  lastVisitDate: string; // YYYY-MM-DD
  previousSnapshot: MarketVisitSnapshot | null;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getFavoriteCoinIds(): string[] {
  const arr = safeReadJson<unknown>(FAVORITE_COINS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export function toggleFavoriteCoin(coinId: string): string[] {
  const current = getFavoriteCoinIds();
  const next = current.includes(coinId)
    ? current.filter((id) => id !== coinId)
    : [...current, coinId];
  safeWriteJson(FAVORITE_COINS_KEY, next);
  return next;
}

export function getPriceTargets(): PriceTargetAlert[] {
  const arr = safeReadJson<unknown>(PRICE_TARGETS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (x): x is PriceTargetAlert =>
      Boolean(
        x &&
          typeof x === 'object' &&
          typeof (x as PriceTargetAlert).id === 'string' &&
          typeof (x as PriceTargetAlert).coinId === 'string' &&
          typeof (x as PriceTargetAlert).targetPrice === 'number' &&
          Number.isFinite((x as PriceTargetAlert).targetPrice) &&
          ((x as PriceTargetAlert).direction === 'above' || (x as PriceTargetAlert).direction === 'below')
      )
  );
}

export function addPriceTarget(
  input: Omit<PriceTargetAlert, 'id' | 'createdAt'>
): PriceTargetAlert[] {
  const current = getPriceTargets();
  const created: PriceTargetAlert = {
    ...input,
    id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...current].slice(0, 40);
  safeWriteJson(PRICE_TARGETS_KEY, next);
  return next;
}

export function deletePriceTarget(id: string): PriceTargetAlert[] {
  const next = getPriceTargets().filter((t) => t.id !== id);
  safeWriteJson(PRICE_TARGETS_KEY, next);
  return next;
}

export function getBrowserNotifEnabled(): boolean {
  return safeReadJson<boolean>(BROWSER_NOTIF_KEY, false);
}

export function setBrowserNotifEnabled(enabled: boolean): void {
  safeWriteJson(BROWSER_NOTIF_KEY, enabled);
}

export function evaluatePriceTargets(
  coins: CoinMarketItem[],
  readIds: Set<string>
): TriggeredAlert[] {
  const targets = getPriceTargets();
  if (targets.length === 0 || coins.length === 0) return [];
  const nowIso = new Date().toISOString();
  const out: TriggeredAlert[] = [];

  for (const t of targets) {
    const coin = coins.find((c) => c.id === t.coinId);
    if (!coin || !Number.isFinite(coin.current_price) || coin.current_price <= 0) continue;
    const hit =
      t.direction === 'above'
        ? coin.current_price >= t.targetPrice
        : coin.current_price <= t.targetPrice;
    if (!hit) continue;

    const id = `price-target:${t.id}`;
    const verb = t.direction === 'above' ? 'crossed above' : 'dropped below';
    out.push({
      id,
      ruleId: t.id,
      ruleName: 'Personal Price Target',
      severity: 'critical',
      entity: t.symbol.toUpperCase(),
      summary: `${t.name} ${verb} your target of ${formatUsd(t.targetPrice)} (now ${formatUsd(coin.current_price)}).`,
      metricLabel: `${t.direction === 'above' ? '≥' : '≤'} ${formatUsd(t.targetPrice)}`,
      sourceUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(t.coinId)}`,
      triggeredAt: nowIso,
      read: readIds.has(id),
    });
  }

  return out;
}

export function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getPreviousDayKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

export function buildVisitSnapshot(
  coins: CoinMarketItem[],
  globalStats: GlobalMarketStats,
  fearGreed: FearGreedData
): MarketVisitSnapshot {
  const findPrice = (sym: string) => {
    const match = coins.find((c) => c.symbol.toLowerCase() === sym && c.current_price > 0);
    return match ? match.current_price : null;
  };
  return {
    capturedAt: new Date().toISOString(),
    globalMarketCapUsd: globalStats.totalMarketCapUsd || 0,
    fearGreedValue: fearGreed.value || 0,
    btcPrice: findPrice('btc'),
    ethPrice: findPrice('eth'),
    solPrice: findPrice('sol'),
  };
}

export function loadDailyVisitState(): DailyVisitState {
  const today = getLocalDateKey();
  return safeReadJson<DailyVisitState>(DAILY_VISIT_KEY, {
    streakDays: 1,
    totalVisits: 1,
    lastVisitDate: today,
    previousSnapshot: null,
  });
}

export function recordDailyVisitSnapshot(snapshot: MarketVisitSnapshot): DailyVisitState {
  const today = getLocalDateKey();
  const raw = safeReadJson<DailyVisitState | null>(DAILY_VISIT_KEY, null);

  if (!raw) {
    const initial: DailyVisitState = {
      streakDays: 1,
      totalVisits: 1,
      lastVisitDate: today,
      previousSnapshot: snapshot,
    };
    safeWriteJson(DAILY_VISIT_KEY, initial);
    return initial;
  }

  if (raw.lastVisitDate === today) {
    // Keep the previousSnapshot from earlier so returning users still see what changed today
    if (!raw.previousSnapshot && snapshot.globalMarketCapUsd > 0) {
      const updated = { ...raw, previousSnapshot: snapshot };
      safeWriteJson(DAILY_VISIT_KEY, updated);
      return updated;
    }
    return raw;
  }

  const isConsecutive = raw.lastVisitDate === getPreviousDayKey(today);
  const next: DailyVisitState = {
    streakDays: isConsecutive ? raw.streakDays + 1 : 1,
    totalVisits: (raw.totalVisits || 1) + 1,
    lastVisitDate: today,
    previousSnapshot: raw.previousSnapshot || snapshot,
  };
  safeWriteJson(DAILY_VISIT_KEY, next);
  return next;
}

export function saveBaselineSnapshot(snapshot: MarketVisitSnapshot): DailyVisitState {
  const current = loadDailyVisitState();
  const next: DailyVisitState = {
    ...current,
    previousSnapshot: snapshot,
  };
  safeWriteJson(DAILY_VISIT_KEY, next);
  return next;
}

export const SECURITY_SCAN_HISTORY_KEY = 'qryntex:security_scan_history_v1';
export const RESEARCH_NOTES_KEY = 'qryntex:research_notes_v1';

export interface SecurityScanHistoryItem {
  chain: string;
  address: string;
  symbol: string;
  name: string;
  riskScore: number;
  isHoneypot: boolean;
  scannedAt: string;
}

export function getRecentSecurityScans(): SecurityScanHistoryItem[] {
  const arr = safeReadJson<unknown>(SECURITY_SCAN_HISTORY_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (x): x is SecurityScanHistoryItem =>
      Boolean(
        x &&
          typeof x === 'object' &&
          typeof (x as SecurityScanHistoryItem).chain === 'string' &&
          typeof (x as SecurityScanHistoryItem).address === 'string'
      )
  );
}

export function recordSecurityScan(item: SecurityScanHistoryItem): SecurityScanHistoryItem[] {
  const current = getRecentSecurityScans();
  const key = `${item.chain}:${item.address.toLowerCase()}`;
  const filtered = current.filter((x) => `${x.chain}:${x.address.toLowerCase()}` !== key);
  const next = [item, ...filtered].slice(0, 12);
  safeWriteJson(SECURITY_SCAN_HISTORY_KEY, next);
  return next;
}

export function clearSecurityScanHistory(): void {
  safeWriteJson(SECURITY_SCAN_HISTORY_KEY, []);
}

export interface ResearchNoteItem {
  id: string;
  tag: string;
  text: string;
  createdAt: string;
}

export function getResearchNotes(): ResearchNoteItem[] {
  const arr = safeReadJson<unknown>(RESEARCH_NOTES_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (x): x is ResearchNoteItem =>
      Boolean(
        x &&
          typeof x === 'object' &&
          typeof (x as ResearchNoteItem).id === 'string' &&
          typeof (x as ResearchNoteItem).text === 'string'
      )
  );
}

export function addResearchNote(tag: string, text: string): ResearchNoteItem[] {
  const trimmed = text.trim();
  if (!trimmed) return getResearchNotes();
  const created: ResearchNoteItem = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tag: tag.trim().toUpperCase().slice(0, 12) || 'MARKET',
    text: trimmed.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...getResearchNotes()].slice(0, 40);
  safeWriteJson(RESEARCH_NOTES_KEY, next);
  return next;
}

export function deleteResearchNote(id: string): ResearchNoteItem[] {
  const next = getResearchNotes().filter((n) => n.id !== id);
  safeWriteJson(RESEARCH_NOTES_KEY, next);
  return next;
}

export function saveResearchNotes(notes: ResearchNoteItem[]): void {
  safeWriteJson(RESEARCH_NOTES_KEY, notes.slice(0, 40));
}

export const SAVED_YIELDS_KEY = 'qryntex:saved_yields_v1';

export function getSavedYieldPoolIds(): string[] {
  const arr = safeReadJson<unknown>(SAVED_YIELDS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export function toggleSavedYieldPool(poolId: string): string[] {
  const current = getSavedYieldPoolIds();
  const next = current.includes(poolId)
    ? current.filter((id) => id !== poolId)
    : [...current, poolId].slice(0, 60);
  safeWriteJson(SAVED_YIELDS_KEY, next);
  return next;
}

export const RECENT_WALLETS_KEY = 'qryntex:recent_wallets_v1';

export interface RecentWalletLookup {
  address: string;
  chain: string;
  nativeBalance: string;
  nativeSymbol: string;
  txCount: number;
  inspectedAt: string;
}

export function getRecentWalletLookups(): RecentWalletLookup[] {
  const arr = safeReadJson<unknown>(RECENT_WALLETS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (x): x is RecentWalletLookup =>
      Boolean(
        x &&
          typeof x === 'object' &&
          typeof (x as RecentWalletLookup).address === 'string' &&
          typeof (x as RecentWalletLookup).chain === 'string'
      )
  );
}

export function recordRecentWalletLookup(item: RecentWalletLookup): RecentWalletLookup[] {
  const current = getRecentWalletLookups();
  const key = `${item.chain}:${item.address.toLowerCase()}`;
  const filtered = current.filter((w) => `${w.chain}:${w.address.toLowerCase()}` !== key);
  const next = [item, ...filtered].slice(0, 10);
  safeWriteJson(RECENT_WALLETS_KEY, next);
  return next;
}

export function clearRecentWalletLookups(): void {
  safeWriteJson(RECENT_WALLETS_KEY, []);
}

export const SAVED_PROJECTS_KEY = 'qryntex:saved_projects_v1';
export const SAVED_DEALS_KEY = 'qryntex:saved_deals_v1';

export function getSavedProjectIds(): string[] {
  const arr = safeReadJson<unknown>(SAVED_PROJECTS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export function toggleSavedProject(projectId: string): string[] {
  const current = getSavedProjectIds();
  const next = current.includes(projectId)
    ? current.filter((id) => id !== projectId)
    : [...current, projectId].slice(0, 80);
  safeWriteJson(SAVED_PROJECTS_KEY, next);
  return next;
}

export function getSavedDealKeys(): string[] {
  const arr = safeReadJson<unknown>(SAVED_DEALS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export function toggleSavedDeal(dealKey: string): string[] {
  const current = getSavedDealKeys();
  const next = current.includes(dealKey)
    ? current.filter((k) => k !== dealKey)
    : [...current, dealKey].slice(0, 80);
  safeWriteJson(SAVED_DEALS_KEY, next);
  return next;
}

export const SAVED_VCS_KEY = 'qryntex:saved_vcs_v1';

export function getSavedVcIds(): string[] {
  const arr = safeReadJson<unknown>(SAVED_VCS_KEY, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

export function toggleSavedVc(vcId: string): string[] {
  const current = getSavedVcIds();
  const next = current.includes(vcId)
    ? current.filter((id) => id !== vcId)
    : [...current, vcId].slice(0, 80);
  safeWriteJson(SAVED_VCS_KEY, next);
  return next;
}
