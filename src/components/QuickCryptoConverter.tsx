import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, RefreshCw } from 'lucide-react';
import type { CoinMarketItem } from '../types';
import { formatPercent, formatUsd } from '../utils/format';

interface QuickCryptoConverterProps {
  coins: CoinMarketItem[];
}

interface QuoteCurrency {
  code: string;
  label: string;
  symbol: string;
  kind: 'fiat' | 'crypto';
  fxPerUsd?: number; // reference FX per 1 USD (used for fiat)
}

const FIAT_QUOTES: QuoteCurrency[] = [
  { code: 'USD', label: 'US Dollar', symbol: '$', kind: 'fiat', fxPerUsd: 1 },
  { code: 'EUR', label: 'Euro', symbol: '€', kind: 'fiat', fxPerUsd: 0.92 },
  { code: 'GBP', label: 'British Pound', symbol: '£', kind: 'fiat', fxPerUsd: 0.79 },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥', kind: 'fiat', fxPerUsd: 155 },
  { code: 'INR', label: 'Indian Rupee', symbol: '₹', kind: 'fiat', fxPerUsd: 84.5 },
  { code: 'CAD', label: 'Canadian Dollar', symbol: 'C$', kind: 'fiat', fxPerUsd: 1.43 },
  { code: 'AUD', label: 'Australian Dollar', symbol: 'A$', kind: 'fiat', fxPerUsd: 1.59 },
];

const FALLBACK_PRICES: Record<string, { name: string; price: number; chg24h: number }> = {
  BTC: { name: 'Bitcoin', price: 48653, chg24h: 0 },
  ETH: { name: 'Ethereum', price: 1577.21, chg24h: 0 },
  SOL: { name: 'Solana', price: 60.31, chg24h: 0 },
  BNB: { name: 'BNB', price: 460.63, chg24h: 0 },
  XRP: { name: 'XRP', price: 0.7551, chg24h: 0 },
};

export const QuickCryptoConverter: React.FC<QuickCryptoConverterProps> = ({ coins }) => {
  const [amountStr, setAmountStr] = useState<string>('1');
  const [fromCode, setFromCode] = useState<string>('BTC');
  const [toCode, setToCode] = useState<string>('USD');
  const [copied, setCopied] = useState(false);

  const assetMap = useMemo(() => {
    const map = new Map<string, { code: string; name: string; priceUsd: number; chg24h: number; kind: 'crypto' | 'fiat'; symbol: string }>();

    for (const f of FIAT_QUOTES) {
      map.set(f.code, {
        code: f.code,
        name: f.label,
        priceUsd: 1 / (f.fxPerUsd || 1),
        chg24h: 0,
        kind: 'fiat',
        symbol: f.symbol,
      });
    }

    const topCoins = coins.slice(0, 30);
    if (topCoins.length > 0) {
      for (const c of topCoins) {
        const sym = c.symbol.toUpperCase();
        if (!sym || map.has(sym) || !Number.isFinite(c.current_price) || c.current_price <= 0) continue;
        map.set(sym, {
          code: sym,
          name: c.name,
          priceUsd: c.current_price,
          chg24h: c.price_change_percentage_24h || 0,
          kind: 'crypto',
          symbol: '',
        });
      }
    } else {
      for (const [sym, info] of Object.entries(FALLBACK_PRICES)) {
        map.set(sym, {
          code: sym,
          name: info.name,
          priceUsd: info.price,
          chg24h: info.chg24h,
          kind: 'crypto',
          symbol: '',
        });
      }
    }

    return map;
  }, [coins]);

  const cryptoCodes = useMemo(
    () => Array.from(assetMap.values()).filter((a) => a.kind === 'crypto').map((a) => a.code),
    [assetMap]
  );
  const fiatCodes = useMemo(() => FIAT_QUOTES.map((f) => f.code), []);

  const fromAsset = assetMap.get(fromCode) || assetMap.get('BTC') || assetMap.get('USD');
  const toAsset = assetMap.get(toCode) || assetMap.get('USD') || assetMap.get('BTC');

  const calc = useMemo(() => {
    const raw = Number(amountStr.replace(/[^0-9.]/g, ''));
    const qty = Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 1_000_000_000) : 0;
    if (!fromAsset || !toAsset || toAsset.priceUsd <= 0) {
      return { qty, out: 0, unitRate: 0, usdValue: 0 };
    }
    const usdValue = qty * fromAsset.priceUsd;
    const unitRate = fromAsset.priceUsd / toAsset.priceUsd;
    const out = usdValue / toAsset.priceUsd;
    return { qty, out, unitRate, usdValue };
  }, [amountStr, fromAsset, toAsset]);

  const formatOutput = (val: number, kind: 'crypto' | 'fiat', symbol: string): string => {
    if (!Number.isFinite(val)) return '0';
    if (kind === 'fiat') {
      const decimals = val >= 1000 ? 2 : val >= 1 ? 2 : 4;
      return `${symbol}${val.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}`;
    }
    const decimals = val >= 100 ? 4 : val >= 1 ? 5 : 6;
    return `${val.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: decimals,
    })}`;
  };

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
  };

  const handleCopyQuote = () => {
    if (!fromAsset || !toAsset) return;
    const outText = formatOutput(calc.out, toAsset.kind, toAsset.symbol);
    const quote = `${calc.qty} ${fromAsset.code} ≈ ${outText}${toAsset.kind === 'crypto' ? ` ${toAsset.code}` : ` ${toAsset.code}`} (1 ${fromAsset.code} = ${formatOutput(calc.unitRate, toAsset.kind, toAsset.symbol)} ${toAsset.code}) · via Qryntex`;
    navigator.clipboard?.writeText(quote).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const presets = fromAsset?.kind === 'fiat' ? [100, 1000, 10000] : [0.1, 1, 5, 10];
  const usesFiatRef = fromAsset?.kind === 'fiat' || toAsset?.kind === 'fiat';
  const showNonUsdFxNote =
    (fromAsset?.kind === 'fiat' && fromAsset.code !== 'USD') ||
    (toAsset?.kind === 'fiat' && toAsset.code !== 'USD');

  if (!fromAsset || !toAsset) return null;

  return (
    <section
      aria-label="Instant Crypto and Fiat Converter"
      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <RefreshCw className="w-4 h-4 text-[#0052FF]" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Instant Crypto &amp; Fiat Converter
          </h3>
          {fromAsset.kind === 'crypto' && fromAsset.chg24h !== 0 && (
            <span
              className={`font-mono tabular-nums text-xs font-semibold ${
                fromAsset.chg24h >= 0
                  ? 'text-emerald-600 dark:text-[#10B981]'
                  : 'text-rose-600 dark:text-[#EF4444]'
              }`}
            >
              {fromAsset.code} {formatPercent(fromAsset.chg24h)} (24h)
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 xl:justify-end">
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <input
              type="text"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              aria-label="Amount to convert"
              className="w-24 sm:w-28 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
            />
            <select
              value={fromCode}
              onChange={(e) => setFromCode(e.target.value)}
              aria-label="From currency"
              className="flex-1 sm:flex-none px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
            >
              <optgroup label="Crypto">
                {cryptoCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Fiat (Ref FX)">
                {fiatCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap currencies"
            title="Swap direction"
            className="self-center inline-flex items-center justify-center p-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] transition-colors shrink-0"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <div className="flex-1 sm:flex-none min-w-[130px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm font-bold text-emerald-600 dark:text-[#10B981] truncate">
              {formatOutput(calc.out, toAsset.kind, toAsset.symbol)}
              {toAsset.kind === 'crypto' ? ` ${toAsset.code}` : ''}
            </div>
            <select
              value={toCode}
              onChange={(e) => setToCode(e.target.value)}
              aria-label="To currency"
              className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
            >
              <optgroup label="Fiat (Ref FX)">
                {fiatCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Crypto">
                {cryptoCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <button
            type="button"
            onClick={handleCopyQuote}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-[#1E293B]/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>Quick:</span>
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setAmountStr(String(p))}
              className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-mono tabular-nums text-slate-700 dark:text-slate-300"
            >
              {fromAsset.kind === 'fiat' ? `${fromAsset.symbol}${p >= 1000 ? `${p / 1000}k` : p}` : p}
            </button>
          ))}
        </div>
        <div className="font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span>
            1 {fromAsset.code} ≈ {formatOutput(calc.unitRate, toAsset.kind, toAsset.symbol)} {toAsset.code}
          </span>
          {!usesFiatRef && (
            <span>≈ {formatUsd(calc.usdValue)} USD</span>
          )}
          {showNonUsdFxNote && (
            <span className="font-sans text-amber-600 dark:text-amber-400">
              Non-USD FX rates are reference estimates
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
