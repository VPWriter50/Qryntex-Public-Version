import type {
  BinanceBookTicker,
  BinanceCandle,
  BinanceIndicatorPoint,
  BinanceIndicatorsSnapshot,
  BinanceInterval,
  BinanceOrderBookState,
} from '../types/binance';

export interface IndicatorFormulaSpec {
  id: string;
  name: string;
  period: string;
  formula: string;
  interpretationNote: string;
}

export const BINANCE_INDICATOR_SPECS: IndicatorFormulaSpec[] = [
  {
    id: 'sma',
    name: 'Simple Moving Average (SMA 20 / SMA 50)',
    period: '20 & 50 closed candles',
    formula: 'SMA(n) = (1 / n) * sum(Close_i for i = t-n+1..t)',
    interpretationNote: 'Equal-weighted rolling mean of closing prices; smooths short-term variance.',
  },
  {
    id: 'ema',
    name: 'Exponential Moving Average (EMA 12 / EMA 26)',
    period: '12 & 26 closed candles (SMA-seeded)',
    formula: 'k = 2 / (n + 1); EMA_t = Close_t * k + EMA_{t-1} * (1 - k)',
    interpretationNote: 'Places higher weight on recent closes than SMA; reacts faster to price shifts.',
  },
  {
    id: 'rsi',
    name: 'Relative Strength Index (RSI 14)',
    period: '14 closed candles (Wilder smoothing)',
    formula: 'RS = AvgGain_14 / AvgLoss_14; RSI = 100 - (100 / (1 + RS))',
    interpretationNote: 'Measures ratio of upward to downward close-to-close changes on a 0-100 scale.',
  },
  {
    id: 'macd',
    name: 'MACD (12, 26, 9)',
    period: 'Fast 12 EMA, Slow 26 EMA, Signal 9 EMA',
    formula: 'MACD = EMA_12 - EMA_26; Signal = EMA_9(MACD); Histogram = MACD - Signal',
    interpretationNote: 'Tracks convergence and divergence between two exponential moving averages.',
  },
  {
    id: 'bb',
    name: 'Bollinger Bands (20, 2)',
    period: '20 closed candles, 2.0 sigma',
    formula: 'Middle = SMA_20; Upper/Lower = Middle +/- 2 * StdDev_20; Bandwidth = (Upper - Lower) / Middle',
    interpretationNote: 'Measures rolling price dispersion around the 20-period mean.',
  },
  {
    id: 'vol-volatility',
    name: 'Volume Change & Realized Volatility',
    period: 'Last 20 closed candles',
    formula: 'VolChg = (V_t - V_{t-1}) / V_{t-1}; Volatility = SampleStdDev(ln(C_i / C_{i-1}))',
    interpretationNote: 'Quantifies period-over-period volume expansion and log-return price dispersion.',
  },
  {
    id: 'microstructure',
    name: 'Bid-Ask Spread & Order-Book Imbalance',
    period: 'Live snapshot / bookTicker',
    formula: 'SpreadBps = ((Ask - Bid) / Mid) * 10000; Imbalance = (BidQty_10 - AskQty_10) / (BidQty_10 + AskQty_10)',
    interpretationNote: 'Measures immediate quoting tightness and top-10 resting quantity skew; strictly observational.',
  },
];

function computeSmaSeries(
  candles: BinanceCandle[],
  period: number
): BinanceIndicatorPoint[] {
  if (candles.length < period) return [];
  const out: BinanceIndicatorPoint[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      out.push({ time: candles[i].time, value: sum / period });
    }
  }
  return out;
}

function computeEmaValues(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return result;
  let initialSum = 0;
  for (let i = 0; i < period; i++) {
    initialSum += values[i];
  }
  let ema = initialSum / period;
  result[period - 1] = ema;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

function computeRsi14(closes: number[]): number | null {
  const period = 14;
  if (closes.length < period + 1) return null;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function computeMacd(
  closes: number[]
): { line: number; signal9: number; histogram: number } | null {
  if (closes.length < 26 + 9 - 1) return null;
  const ema12 = computeEmaValues(closes, 12);
  const ema26 = computeEmaValues(closes, 26);

  const macdSeries: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (ema12[i] !== null && ema26[i] !== null) {
      macdSeries.push((ema12[i] as number) - (ema26[i] as number));
    }
  }
  if (macdSeries.length < 9) return null;

  const signalSeries = computeEmaValues(macdSeries, 9);
  const lastIdx = macdSeries.length - 1;
  const line = macdSeries[lastIdx];
  const signal9 = signalSeries[lastIdx];
  if (signal9 === null) return null;

  return {
    line,
    signal9,
    histogram: line - signal9,
  };
}

function computeBollinger20(candles: BinanceCandle[]) {
  const period = 20;
  if (candles.length < period) {
    return {
      latest: null,
      upperSeries: [] as BinanceIndicatorPoint[],
      middleSeries: [] as BinanceIndicatorPoint[],
      lowerSeries: [] as BinanceIndicatorPoint[],
    };
  }

  const upperSeries: BinanceIndicatorPoint[] = [];
  const middleSeries: BinanceIndicatorPoint[] = [];
  const lowerSeries: BinanceIndicatorPoint[] = [];
  let latest: BinanceIndicatorsSnapshot['bollinger20'] = null;

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].close;
    }
    const mean = sum / period;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      variance += diff * diff;
    }
    const stdDev = Math.sqrt(variance / period);
    const upper = mean + 2 * stdDev;
    const lower = mean - 2 * stdDev;
    const t = candles[i].time;

    upperSeries.push({ time: t, value: upper });
    middleSeries.push({ time: t, value: mean });
    lowerSeries.push({ time: t, value: lower });

    if (i === candles.length - 1) {
      latest = {
        upper,
        middle: mean,
        lower,
        bandwidthPct: mean > 0 ? ((upper - lower) / mean) * 100 : 0,
      };
    }
  }

  return { latest, upperSeries, middleSeries, lowerSeries };
}

function computeVolatility20Pct(closes: number[]): number | null {
  const window = 20;
  if (closes.length < window + 1) return null;
  const recent = closes.slice(-(window + 1));
  const logReturns: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    if (recent[i] > 0 && recent[i - 1] > 0) {
      logReturns.push(Math.log(recent[i] / recent[i - 1]));
    }
  }
  if (logReturns.length < 2) return null;
  const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
  const sqDiff = logReturns.reduce((sum, r) => sum + (r - mean) * (r - mean), 0);
  const sampleStd = Math.sqrt(sqDiff / (logReturns.length - 1));
  return sampleStd * 100;
}

export function calculateBinanceIndicators(params: {
  symbol: string;
  interval: BinanceInterval;
  candles: BinanceCandle[];
  bookTicker: BinanceBookTicker | null;
  orderBook: BinanceOrderBookState | null;
}): BinanceIndicatorsSnapshot {
  const { symbol, interval, candles, bookTicker, orderBook } = params;
  // Compute indicators strictly over closed candles so forming candle noise does not skew RSI/EMA
  const closedCandles = candles.filter((c) => c.isClosed);
  const basis = closedCandles.length >= 2 ? closedCandles : candles;
  const closes = basis.map((c) => c.close);

  const sma20Series = computeSmaSeries(basis, 20);
  const sma50Series = computeSmaSeries(basis, 50);
  const ema12Values = computeEmaValues(closes, 12);
  const ema26Values = computeEmaValues(closes, 26);

  const ema12Series: BinanceIndicatorPoint[] = [];
  for (let i = 0; i < basis.length; i++) {
    const val = ema12Values[i];
    if (val !== null) {
      ema12Series.push({ time: basis[i].time, value: val });
    }
  }

  const bb = computeBollinger20(basis);

  let volumeChangePct: number | null = null;
  let volumeVsAvg20Pct: number | null = null;
  if (basis.length >= 2) {
    const lastVol = basis[basis.length - 1].volume;
    const prevVol = basis[basis.length - 2].volume;
    if (prevVol > 0) {
      volumeChangePct = ((lastVol - prevVol) / prevVol) * 100;
    }
    if (basis.length >= 21) {
      const prior20 = basis.slice(-21, -1);
      const avg20 = prior20.reduce((sum, c) => sum + c.volume, 0) / prior20.length;
      if (avg20 > 0) {
        volumeVsAvg20Pct = ((lastVol - avg20) / avg20) * 100;
      }
    }
  }

  const spread =
    orderBook && orderBook.syncStatus === 'synced'
      ? orderBook.spread
      : bookTicker
      ? bookTicker.spread
      : null;
  const spreadBps =
    orderBook && orderBook.syncStatus === 'synced'
      ? orderBook.spreadBps
      : bookTicker
      ? bookTicker.spreadBps
      : null;
  const imbalancePct =
    orderBook && orderBook.syncStatus === 'synced' ? orderBook.imbalancePct : null;

  return {
    symbol,
    interval,
    calculatedAt: Date.now(),
    candleCount: candles.length,
    closedCandleCount: closedCandles.length,
    latestClose: closes.length > 0 ? closes[closes.length - 1] : null,
    sma20: sma20Series.length > 0 ? sma20Series[sma20Series.length - 1].value : null,
    sma50: sma50Series.length > 0 ? sma50Series[sma50Series.length - 1].value : null,
    ema12: ema12Series.length > 0 ? ema12Series[ema12Series.length - 1].value : null,
    ema26:
      ema26Values.length > 0 && ema26Values[ema26Values.length - 1] !== null
        ? (ema26Values[ema26Values.length - 1] as number)
        : null,
    rsi14: computeRsi14(closes),
    macd: computeMacd(closes),
    bollinger20: bb.latest,
    volumeChangePct,
    volumeVsAvg20Pct,
    volatility20Pct: computeVolatility20Pct(closes),
    bidAskSpread: spread,
    bidAskSpreadBps: spreadBps,
    orderBookImbalancePct: imbalancePct,
    series: {
      sma20: sma20Series,
      ema12: ema12Series,
      bbUpper: bb.upperSeries,
      bbMiddle: bb.middleSeries,
      bbLower: bb.lowerSeries,
    },
  };
}
