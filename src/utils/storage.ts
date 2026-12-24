import { DEFAULT_MASTER_CONFIG } from '../data/masterConfig';
import type {
  MasterConfig,
  ProMembershipState,
  ProofOfActivityReceipt,
  SponsorSubmission,
  SubmissionQueueItem,
  ThemeMode,
  UserAccount,
} from '../types';

const DEFAULT_NAMESPACE = 'guest';
const THEME_STORAGE_KEY = 'qryntex:theme';
const ACCOUNTS_STORAGE_KEY = 'qryntex:global:user_accounts_v1';
const ACTIVE_ACCOUNT_KEY = 'qryntex:global:active_user_v1';
const SUBMISSIONS_QUEUE_KEY = 'qryntex:global:submission_queue_v1';

const MASTER_CONFIG_KEY = 'qryntex:global:master_config_v5';
const V4_CONFIG_KEY = 'qryntex:global:master_config_v4';
const V3_CONFIG_KEY = 'qryntex:global:master_config_v3';
const V2_CONFIG_KEY = 'qryntex:global:master_config_v2';
const LEGACY_CONFIG_KEY = 'qryntex:global:master_config_v1';

function getNs(walletAddress?: string | null): string {
  return walletAddress ? walletAddress.toLowerCase() : DEFAULT_NAMESPACE;
}

export function loadThemeMode(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveThemeMode(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadStorageItem<T>(key: string, fallback: T, walletAddress?: string | null): T {
  try {
    const fullKey = `qryntex:${getNs(walletAddress)}:${key}`;
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveStorageItem<T>(key: string, value: T, walletAddress?: string | null): void {
  try {
    const fullKey = `qryntex:${getNs(walletAddress)}:${key}`;
    window.localStorage.setItem(fullKey, JSON.stringify(value));
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

export async function hashPasswordSha256(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  if (window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for restricted non-secure origins
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 1) {
    hash ^= data[i];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function loadUserAccounts(): UserAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserAccount[]) : [];
  } catch {
    return [];
  }
}

function stripPasswordHash(user: UserAccount): UserAccount {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    passwordHash: '',
    createdAt: user.createdAt,
  };
}

export function loadActiveUserAccount(): UserAccount | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserAccount;
    return parsed?.id ? stripPasswordHash(parsed) : null;
  } catch {
    return null;
  }
}

export function signOutUserAccount(): void {
  try {
    window.localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
  } catch {
    // ignore
  }
}

export async function registerUserAccount(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  const email = params.email.trim().toLowerCase();
  const name = params.name.trim();
  if (!name || !email.includes('@') || params.password.length < 6) {
    return { ok: false, error: 'Enter a name, valid email, and a password of at least 6 characters.' };
  }
  const accounts = loadUserAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return { ok: false, error: 'An account with this email already exists on this browser.' };
  }
  const passwordHash = await hashPasswordSha256(params.password, email);
  const user: UserAccount = {
    id: `usr-${Date.now().toString(36)}`,
    name,
    email,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  const publicUser = stripPasswordHash(user);
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify([user, ...accounts]));
    window.localStorage.setItem(ACTIVE_ACCOUNT_KEY, JSON.stringify(publicUser));
  } catch {
    return { ok: false, error: 'Browser storage quota prevented saving your account.' };
  }
  return { ok: true, user: publicUser };
}

export async function loginUserAccount(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  const email = params.email.trim().toLowerCase();
  const accounts = loadUserAccounts();
  const matched = accounts.find((a) => a.email.toLowerCase() === email);
  if (!matched) {
    return { ok: false, error: 'No local account found for that email. Please Sign Up first.' };
  }
  const passwordHash = await hashPasswordSha256(params.password, email);
  if (matched.passwordHash !== passwordHash) {
    return { ok: false, error: 'Incorrect password.' };
  }
  const publicUser = stripPasswordHash(matched);
  try {
    window.localStorage.setItem(ACTIVE_ACCOUNT_KEY, JSON.stringify(publicUser));
  } catch {
    // ignore
  }
  return { ok: true, user: publicUser };
}

export function loadUserResearchNotes(scopeKey?: string | null): Record<string, string> {
  return loadStorageItem<Record<string, string>>('project_research_notes', {}, scopeKey);
}

export function saveUserResearchNote(
  projectId: string,
  note: string,
  scopeKey?: string | null
): Record<string, string> {
  const current = loadUserResearchNotes(scopeKey);
  const updated = { ...current };
  if (!note.trim()) {
    delete updated[projectId];
  } else {
    updated[projectId] = note;
  }
  saveStorageItem('project_research_notes', updated, scopeKey);
  return updated;
}

export function loadPendingSubmissions(): SubmissionQueueItem[] {
  try {
    const raw = window.localStorage.getItem(SUBMISSIONS_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as SubmissionQueueItem[]) : [];
  } catch {
    return [];
  }
}

export function savePendingSubmission(item: SubmissionQueueItem): SubmissionQueueItem[] {
  const existing = loadPendingSubmissions();
  const updated = [item, ...existing];
  try {
    window.localStorage.setItem(SUBMISSIONS_QUEUE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function updateSubmissionStatus(
  id: string,
  status: SubmissionQueueItem['status']
): SubmissionQueueItem[] {
  const updated = loadPendingSubmissions().map((s) => (s.id === id ? { ...s, status } : s));
  try {
    window.localStorage.setItem(SUBMISSIONS_QUEUE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadAirdropChecklists(walletAddress?: string | null): Record<string, string[]> {
  return loadStorageItem<Record<string, string[]>>('airdrop_checklists', {}, walletAddress);
}

export function saveAirdropChecklists(
  checklists: Record<string, string[]>,
  walletAddress?: string | null
): void {
  saveStorageItem('airdrop_checklists', checklists, walletAddress);
}

export function loadProofReceipts(walletAddress?: string | null): ProofOfActivityReceipt[] {
  return loadStorageItem<ProofOfActivityReceipt[]>('proof_receipts', [], walletAddress);
}

export function saveProofReceipts(
  receipts: ProofOfActivityReceipt[],
  walletAddress?: string | null
): void {
  saveStorageItem('proof_receipts', receipts, walletAddress);
}

export function loadWatchedUnlocks(walletAddress?: string | null): string[] {
  return loadStorageItem<string[]>('watched_unlocks', [], walletAddress);
}

export function saveWatchedUnlocks(ids: string[], walletAddress?: string | null): void {
  saveStorageItem('watched_unlocks', ids, walletAddress);
}

export function loadBookmarkedGrants(walletAddress?: string | null): string[] {
  return loadStorageItem<string[]>('bookmarked_grants', [], walletAddress);
}

export function saveBookmarkedGrants(ids: string[], walletAddress?: string | null): void {
  saveStorageItem('bookmarked_grants', ids, walletAddress);
}

export function loadWatchedSales(walletAddress?: string | null): string[] {
  return loadStorageItem<string[]>('watched_sales', [], walletAddress);
}

export function saveWatchedSales(ids: string[], walletAddress?: string | null): void {
  saveStorageItem('watched_sales', ids, walletAddress);
}

export function loadBookmarkedEvents(walletAddress?: string | null): string[] {
  return loadStorageItem<string[]>('bookmarked_events', [], walletAddress);
}

export function saveBookmarkedEvents(ids: string[], walletAddress?: string | null): void {
  saveStorageItem('bookmarked_events', ids, walletAddress);
}

export function loadSponsorSubmissions(): SponsorSubmission[] {
  return loadStorageItem<SponsorSubmission[]>('sponsor_submissions', [], 'global');
}

export function saveSponsorSubmission(submission: SponsorSubmission): SponsorSubmission[] {
  const existing = loadSponsorSubmissions();
  const updated = [submission, ...existing];
  saveStorageItem('sponsor_submissions', updated, 'global');
  return updated;
}

function sanitizeLegacyStrings(parsed: Partial<MasterConfig>): Partial<MasterConfig> {
  const socialLinks = {
    xUrl:
      !parsed.socialLinks?.xUrl || parsed.socialLinks.xUrl === 'https://x.com/qryntex'
        ? DEFAULT_MASTER_CONFIG.socialLinks.xUrl
        : parsed.socialLinks.xUrl,
    telegramUrl: parsed.socialLinks?.telegramUrl || DEFAULT_MASTER_CONFIG.socialLinks.telegramUrl,
    linkedinUrl: parsed.socialLinks?.linkedinUrl || DEFAULT_MASTER_CONFIG.socialLinks.linkedinUrl,
  };

  const legacyEmail =
    !parsed.companyProfile?.contactEmail ||
    parsed.companyProfile.contactEmail === 'partners@qryntex.app'
      ? DEFAULT_MASTER_CONFIG.companyProfile.contactEmail
      : parsed.companyProfile.contactEmail;

  const isLegacyBanner =
    !parsed.banner?.text ||
    /Built on Base|on Base \(8453\)/i.test(parsed.banner.text);

  const isLegacyTagline =
    !parsed.companyProfile?.tagline ||
    /on Base|Built on Base/i.test(parsed.companyProfile.tagline);

  const normalizedBanner: MasterConfig['banner'] = isLegacyBanner
    ? DEFAULT_MASTER_CONFIG.banner
    : {
        ...DEFAULT_MASTER_CONFIG.banner,
        ...parsed.banner,
        ctaLabel:
          !parsed.banner?.ctaLabel || /Partner/i.test(parsed.banner.ctaLabel)
            ? 'Contact Us'
            : parsed.banner.ctaLabel,
      };

  return {
    ...parsed,
    banner: normalizedBanner,
    socialLinks,
    companyProfile: {
      ...DEFAULT_MASTER_CONFIG.companyProfile,
      ...(parsed.companyProfile || {}),
      contactEmail: legacyEmail,
      tagline: isLegacyTagline
        ? DEFAULT_MASTER_CONFIG.companyProfile.tagline
        : parsed.companyProfile?.tagline || DEFAULT_MASTER_CONFIG.companyProfile.tagline,
    },
  };
}

function mergeWithDefaults(parsedInput: Partial<MasterConfig>): MasterConfig {
  const parsed = sanitizeLegacyStrings(parsedInput);
  return {
    ...DEFAULT_MASTER_CONFIG,
    ...parsed,
    banner: { ...DEFAULT_MASTER_CONFIG.banner, ...(parsed.banner || {}) },
    monetization: {
      ...DEFAULT_MASTER_CONFIG.monetization,
      ...(parsed.monetization || {}),
      adminWallets:
        Array.isArray(parsed.monetization?.adminWallets) &&
        parsed.monetization.adminWallets.length > 0
          ? parsed.monetization.adminWallets
          : DEFAULT_MASTER_CONFIG.monetization.adminWallets,
      sponsorTiers:
        Array.isArray(parsed.monetization?.sponsorTiers) &&
        parsed.monetization.sponsorTiers.length > 0
          ? parsed.monetization.sponsorTiers
          : DEFAULT_MASTER_CONFIG.monetization.sponsorTiers,
    },
    socialLinks: {
      ...DEFAULT_MASTER_CONFIG.socialLinks,
      ...(parsed.socialLinks || {}),
    },
    companyProfile: {
      ...DEFAULT_MASTER_CONFIG.companyProfile,
      ...(parsed.companyProfile || {}),
    },
    sources: (() => {
      if (!Array.isArray(parsed.sources) || parsed.sources.length === 0) {
        return DEFAULT_MASTER_CONFIG.sources;
      }
      const existingIds = new Set(parsed.sources.map((s) => s.id));
      const newDefaults = DEFAULT_MASTER_CONFIG.sources.filter(
        (s) => !existingIds.has(s.id)
      );
      return [...newDefaults, ...parsed.sources];
    })(),
    airdrops:
      Array.isArray(parsed.airdrops) && parsed.airdrops.length > 0
        ? parsed.airdrops
        : DEFAULT_MASTER_CONFIG.airdrops,
    idoSales:
      Array.isArray(parsed.idoSales) && parsed.idoSales.length > 0
        ? parsed.idoSales
        : DEFAULT_MASTER_CONFIG.idoSales,
    launchpadPlatforms:
      Array.isArray(parsed.launchpadPlatforms) && parsed.launchpadPlatforms.length > 0
        ? parsed.launchpadPlatforms
        : DEFAULT_MASTER_CONFIG.launchpadPlatforms,
    vcInvestors:
      Array.isArray(parsed.vcInvestors) && parsed.vcInvestors.length > 0
        ? parsed.vcInvestors
        : DEFAULT_MASTER_CONFIG.vcInvestors,
    customRaises: Array.isArray(parsed.customRaises)
      ? parsed.customRaises
      : DEFAULT_MASTER_CONFIG.customRaises,
    grants: Array.isArray(parsed.grants) ? parsed.grants : DEFAULT_MASTER_CONFIG.grants,
    events: Array.isArray(parsed.events) ? parsed.events : DEFAULT_MASTER_CONFIG.events,
    tokenUnlocks: Array.isArray(parsed.tokenUnlocks)
      ? parsed.tokenUnlocks
      : DEFAULT_MASTER_CONFIG.tokenUnlocks,
    articles:
      Array.isArray(parsed.articles) && parsed.articles.length > 0
        ? parsed.articles
        : DEFAULT_MASTER_CONFIG.articles,
    articleSources: (() => {
      const defaultArticleSources = DEFAULT_MASTER_CONFIG.articleSources ?? [];
      if (!Array.isArray(parsed.articleSources) || parsed.articleSources.length === 0) {
        return defaultArticleSources;
      }
      const savedById = new Map(parsed.articleSources.map((s) => [s.id, s]));
      const reconciled = defaultArticleSources.map((def) => {
        const saved = savedById.get(def.id);
        return saved ? { ...def, enabled: saved.enabled } : def;
      });
      const defaultIds = new Set(defaultArticleSources.map((s) => s.id));
      const customOnes = parsed.articleSources.filter(
        (s) =>
          !defaultIds.has(s.id) &&
          s.id !== 'src-cryptocompare-wire' &&
          s.id !== 'src-binance-blog' &&
          s.id !== 'src-cmc-editorial' &&
          s.id !== 'src-solana-foundation'
      );
      return [...reconciled, ...customOnes];
    })(),
    featuredItems:
      Array.isArray(parsed.featuredItems) && parsed.featuredItems.length > 0
        ? parsed.featuredItems
        : DEFAULT_MASTER_CONFIG.featuredItems,
    newsFeeds:
      Array.isArray(parsed.newsFeeds) && parsed.newsFeeds.length > 0
        ? parsed.newsFeeds
        : DEFAULT_MASTER_CONFIG.newsFeeds,
    researchFeeds:
      Array.isArray(parsed.researchFeeds) && parsed.researchFeeds.length > 0
        ? parsed.researchFeeds
        : DEFAULT_MASTER_CONFIG.researchFeeds,
    customNews: Array.isArray(parsed.customNews)
      ? parsed.customNews
      : DEFAULT_MASTER_CONFIG.customNews,
    verifiedRouters:
      Array.isArray(parsed.verifiedRouters) && parsed.verifiedRouters.length > 0
        ? parsed.verifiedRouters
        : DEFAULT_MASTER_CONFIG.verifiedRouters,
    rwaAssets:
      Array.isArray(parsed.rwaAssets) && parsed.rwaAssets.length > 0
        ? parsed.rwaAssets
        : DEFAULT_MASTER_CONFIG.rwaAssets,
    unifiedProjects:
      Array.isArray(parsed.unifiedProjects) && parsed.unifiedProjects.length > 0
        ? parsed.unifiedProjects
        : DEFAULT_MASTER_CONFIG.unifiedProjects,
  };
}

export function loadMasterConfig(): MasterConfig {
  try {
    const raw = window.localStorage.getItem(MASTER_CONFIG_KEY);
    if (raw) {
      return mergeWithDefaults(JSON.parse(raw) as Partial<MasterConfig>);
    }

    const olderRaw =
      window.localStorage.getItem(V4_CONFIG_KEY) ||
      window.localStorage.getItem(V3_CONFIG_KEY) ||
      window.localStorage.getItem(V2_CONFIG_KEY) ||
      window.localStorage.getItem(LEGACY_CONFIG_KEY);

    if (olderRaw) {
      const older = JSON.parse(olderRaw) as Partial<MasterConfig>;
      return mergeWithDefaults({
        ...older,
        sources: DEFAULT_MASTER_CONFIG.sources,
        articles: DEFAULT_MASTER_CONFIG.articles,
        researchFeeds: DEFAULT_MASTER_CONFIG.researchFeeds,
        verifiedRouters: DEFAULT_MASTER_CONFIG.verifiedRouters,
        rwaAssets: DEFAULT_MASTER_CONFIG.rwaAssets,
        unifiedProjects: DEFAULT_MASTER_CONFIG.unifiedProjects,
      });
    }

    return DEFAULT_MASTER_CONFIG;
  } catch {
    return DEFAULT_MASTER_CONFIG;
  }
}

export function saveMasterConfig(config: MasterConfig): void {
  try {
    window.localStorage.setItem(MASTER_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_PRO_STATE: ProMembershipState = {
  isPro: false,
  tierLabel: 'Free Terminal',
  unlockedVia: null,
  credential: null,
  unlockedAt: null,
};

export function loadProStatus(): ProMembershipState {
  return loadStorageItem<ProMembershipState>('pro_membership_v1', DEFAULT_PRO_STATE, 'global');
}

export function saveProStatus(state: ProMembershipState): void {
  saveStorageItem('pro_membership_v1', state, 'global');
}

export interface WatchlistedWallet {
  address: string;
  label: string;
  chain: string;
  addedAt: string;
}

export function loadWalletWatchlist(walletAddress?: string | null): WatchlistedWallet[] {
  return loadStorageItem<WatchlistedWallet[]>('wallet_watchlist', [], walletAddress);
}

export function saveWalletWatchlist(
  list: WatchlistedWallet[],
  walletAddress?: string | null
): void {
  saveStorageItem('wallet_watchlist', list, walletAddress);
}
