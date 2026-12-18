import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type {
  BinanceCandle,
  BinanceDataOrigin,
  BinanceIndicatorsSnapshot,
  BinanceInterval,
} from '../../types/binance';
import { formatCompactNumber } from '../../utils/format';

interface BinanceCandleChartProps {
  symbol: string;
  interval: BinanceInterval;
  candles: BinanceCandle[];
  indicators: BinanceIndicatorsSnapshot;
  showSma20: boolean;
  showEma12: boolean;
  showBollinger: boolean;
  isLoading: boolean;
  error: string | null;
  origin: BinanceDataOrigin;
  lastUpdatedAt: number | null;
  onRetry: () => void;
}

function formatPricePrecise(val: number): string {
  if (!Number.isFinite(val)) return '—';
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 8 });
}

export const BinanceCandleChart: React.FC<BinanceCandleChartProps> = ({
  symbol,
  interval,
  candles,
  indicators,
  showSma20,
  showEma12,
  showBollinger,
  isLoading,
  error,
  origin,
  lastUpdatedAt,
  onRetry,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const smaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const emaSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);

  const candlesByTimeRef = useRef<Map<number, BinanceCandle>>(new Map());
  const prevSeriesSignatureRef = useRef<string>('');

  const [hoveredCandle, setHoveredCandle] = useState<BinanceCandle | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );

  // Sync chart palette cleanly with Qryntex Light / Dark toggle
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  // Initialize Lightweight Chart once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth || 640,
      height: 390,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#070B12' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.8)' },
        horzLines: { color: isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.8)' },
      },
      rightPriceScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
        timeVisible: true,
        secondsVisible: interval === '1m',
      },
      crosshair: {
        vertLine: { color: '#38BDF8', width: 1, labelBackgroundColor: '#0052FF' },
        horzLine: { color: '#38BDF8', width: 1, labelBackgroundColor: '#0052FF' },
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#14B8A6',
      downColor: '#EF4444',
      borderVisible: false,
      wickUpColor: '#14B8A6',
      wickDownColor: '#EF4444',
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
    });

    const smaSeries = chart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: showSma20,
    });

    const emaSeries = chart.addSeries(LineSeries, {
      color: '#8B5CF6',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: showEma12,
    });

    const bbUpper = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.75)',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: showBollinger,
    });

    const bbLower = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.75)',
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      visible: showBollinger,
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredCandle(null);
        return;
      }
      const match = candlesByTimeRef.current.get(Number(param.time));
      setHoveredCandle(match ?? null);
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 0) {
          chart.applyOptions({ width: w });
        }
      }
    });
    ro.observe(el);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    smaSeriesRef.current = smaSeries;
    emaSeriesRef.current = emaSeries;
    bbUpperRef.current = bbUpper;
    bbLowerRef.current = bbLower;

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      smaSeriesRef.current = null;
      emaSeriesRef.current = null;
      bbUpperRef.current = null;
      bbLowerRef.current = null;
      prevSeriesSignatureRef.current = '';
    };
  }, []);

  // Re-apply theme colors dynamically without destroying series data
  useEffect(() => {
    chartRef.current?.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#070B12' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.8)' },
        horzLines: { color: isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(226, 232, 240, 0.8)' },
      },
      rightPriceScale: { borderColor: isDark ? '#1E293B' : '#CBD5E1' },
      timeScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
        secondsVisible: interval === '1m',
      },
    });
  }, [isDark, interval]);

  // Update overlay visibility immediately
  useEffect(() => {
    smaSeriesRef.current?.applyOptions({ visible: showSma20 });
    emaSeriesRef.current?.applyOptions({ visible: showEma12 });
    bbUpperRef.current?.applyOptions({ visible: showBollinger });
    bbLowerRef.current?.applyOptions({ visible: showBollinger });
  }, [showSma20, showEma12, showBollinger]);

  // Sync OHLCV + overlay series
  useEffect(() => {
    const cs = candleSeriesRef.current;
    const vs = volumeSeriesRef.current;
    if (!cs || !vs) return;

    const map = new Map<number, BinanceCandle>();
    for (const c of candles) {
      map.set(c.time, c);
    }
    candlesByTimeRef.current = map;

    if (candles.length === 0) {
      cs.setData([]);
      vs.setData([]);
      smaSeriesRef.current?.setData([]);
      emaSeriesRef.current?.setData([]);
      bbUpperRef.current?.setData([]);
      bbLowerRef.current?.setData([]);
      prevSeriesSignatureRef.current = '';
      return;
    }

    const firstTime = candles[0].time;
    const sig = `${symbol}:${interval}:${firstTime}:${candles.length}`;

    if (prevSeriesSignatureRef.current === sig && candles.length > 0) {
      // Streaming live tick update on latest candle
      const last = candles[candles.length - 1];
      cs.update({
        time: last.time as UTCTimestamp,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });
      vs.update({
        time: last.time as UTCTimestamp,
        value: last.volume,
        color:
          last.close >= last.open
            ? 'rgba(20, 184, 166, 0.35)'
            : 'rgba(239, 68, 68, 0.35)',
      });
    } else {
      prevSeriesSignatureRef.current = sig;
      cs.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      vs.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgba(20, 184, 166, 0.35)'
              : 'rgba(239, 68, 68, 0.35)',
        }))
      );
      chartRef.current?.timeScale().fitContent();
    }

    smaSeriesRef.current?.setData(
      indicators.series.sma20.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.value,
      }))
    );
    emaSeriesRef.current?.setData(
      indicators.series.ema12.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.value,
      }))
    );
    bbUpperRef.current?.setData(
      indicators.series.bbUpper.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.value,
      }))
    );
    bbLowerRef.current?.setData(
      indicators.series.bbLower.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.value,
      }))
    );
  }, [candles, indicators, symbol, interval]);

  const activeCandle = useMemo(
    () => hoveredCandle || (candles.length > 0 ? candles[candles.length - 1] : null),
    [hoveredCandle, candles]
  );

  return (
    <div className="space-y-2.5">
      {/* Crosshair / Live Candle Readout Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono tabular-nums">
        {activeCandle ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-900 dark:text-white">
              {new Date(activeCandle.openTimeMs).toLocaleString([], {
                month: 'short',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              O <strong className="text-slate-900 dark:text-slate-100">{formatPricePrecise(activeCandle.open)}</strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              H <strong className="text-teal-600 dark:text-[#14B8A6]">{formatPricePrecise(activeCandle.high)}</strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              L <strong className="text-rose-600 dark:text-[#EF4444]">{formatPricePrecise(activeCandle.low)}</strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              C <strong className="text-slate-900 dark:text-slate-100">{formatPricePrecise(activeCandle.close)}</strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Vol <strong className="text-slate-800 dark:text-slate-200">{formatCompactNumber(activeCandle.volume)}</strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Trades <strong className="text-slate-800 dark:text-slate-200">{activeCandle.trades.toLocaleString()}</strong>
            </span>
          </div>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">Waiting for Binance OHLCV bars...</span>
        )}

        <div className="flex items-center gap-2 font-sans text-[11px] shrink-0">
          {activeCandle && (
            <span
              className={`font-semibold ${
                activeCandle.isClosed
                  ? 'text-slate-600 dark:text-slate-300'
                  : 'text-[#0052FF] dark:text-[#38BDF8]'
              }`}
            >
              {activeCandle.isClosed ? 'Closed Bar' : 'Live Forming Bar'}
            </span>
          )}
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            {origin}
            {lastUpdatedAt
              ? ` (${new Date(lastUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`
              : ''}
          </span>
        </div>
      </div>

      {/* Chart Viewport */}
      <div className="relative rounded-xl border border-slate-200 dark:border-[#1E293B] overflow-hidden bg-white dark:bg-[#070B12]">
        <div ref={containerRef} className="w-full h-[390px]" />

        {isLoading && candles.length === 0 && (
          <div className="absolute inset-0 bg-white/85 dark:bg-[#070B12]/85 flex items-center justify-center p-6">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-[#0052FF]" />
              <span>Loading real Binance {symbol} {interval} candlesticks...</span>
            </div>
          </div>
        )}

        {error && candles.length === 0 && (
          <div className="absolute inset-0 bg-white/95 dark:bg-[#070B12]/95 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertTriangle className="w-6 h-6 text-[#EF4444]" />
            <div className="space-y-1 max-w-md">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Binance Chart Data Unavailable
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{error}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Binance Klines</span>
            </button>
          </div>
        )}
      </div>

      {/* Overlay Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#14B8A6]" />
            <span>Bullish / Bid</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EF4444]" />
            <span>Bearish / Ask</span>
          </span>
          {showSma20 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#38BDF8]" />
              <span>SMA (20)</span>
            </span>
          )}
          {showEma12 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#8B5CF6]" />
              <span>EMA (12)</span>
            </span>
          )}
          {showBollinger && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t border-dashed border-slate-400" />
              <span>Bollinger (20, 2)</span>
            </span>
          )}
        </div>
        <span>Binance Spot REST /api/v3/klines + WS @kline_{interval} · No synthetic bars</span>
      </div>
    </div>
  );
};
