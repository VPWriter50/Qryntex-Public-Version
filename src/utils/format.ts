export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length < chars * 2 + 2) return address || '';
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

export function formatUsd(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '$0.00';
  if (compact) {
    if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `$${(value / 1e3).toFixed(2)}K`;
  }
  if (value > 0 && value < 0.0001) {
    return `$${value.toExponential(2)}`;
  }
  if (value > 0 && value < 1) {
    return `$${value.toFixed(4)}`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0.00%';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function isValidEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
}

export function isValidSolanaAddress(address: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address.trim());
}

export function formatTokenAmount(rawValue: string, decimals: number): number {
  const num = Number(rawValue);
  if (!Number.isFinite(num) || decimals < 0) return 0;
  return num / Math.pow(10, decimals);
}

export function formatTimeAgo(isoOrUnix: string | number): string {
  const ms =
    typeof isoOrUnix === 'number'
      ? isoOrUnix * 1000
      : Date.parse(isoOrUnix);
  if (!Number.isFinite(ms)) return 'Recently';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 0) {
    const absDays = Math.ceil(Math.abs(diffSec) / 86400);
    return `in ${absDays}d`;
  }
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function calculateActivityScore(
  txCount: number,
  tokenCount: number,
  nativeBalance: number
): {
  total: number;
  txScore: number;
  tokenDiversityScore: number;
  holdingScore: number;
} {
  const txScore = Math.min(50, Math.round(Math.log10(Math.max(1, txCount) + 1) * 20));
  const tokenDiversityScore = Math.min(30, tokenCount * 3);
  const holdingScore = Math.min(20, Math.round(Math.min(nativeBalance, 2) * 10));
  return {
    total: Math.min(100, txScore + tokenDiversityScore + holdingScore),
    txScore,
    tokenDiversityScore,
    holdingScore,
  };
}
