import React, { useEffect, useState } from 'react';
import { AlertCircle, Database, Globe2, RefreshCw, ShieldCheck } from 'lucide-react';
import { GLOBAL_MARKET_PROVIDER_RIGHTS, GLOBAL_MARKET_REGIONS } from '../../data/globalMarketsCoverage';
import { fetchHistoricalMacroData, type HistoricalMacroObservation } from '../../services/globalMarketsData';

const label = (status: string) => status === 'enabled-public-macro' ? 'Public macro enabled' : status === 'reference-only' ? 'Reference only' : 'Licence review required';

export const GlobalMarkets: React.FC = () => {
  const [rows, setRows] = useState<HistoricalMacroObservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startYear, setStartYear] = useState(2015);
  const [endYear, setEndYear] = useState(2024);

  const load = async (from = startYear, to = endYear) => {
    setLoading(true); setError(null);
    try { setRows(await fetchHistoricalMacroData(from, to)); }
    catch (e) { setRows([]); setError(e instanceof Error ? e.message : 'Unable to load historical data.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(2015, 2024); }, []);

  return (
    <div className="min-h-full bg-slate-50 dark:bg-[#070B12] p-4 md:p-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><div className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">Qryntex · Financial Intelligence</div><h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">Global Markets</h1><p className="mt-2 text-sm text-slate-500">14-region coverage registry · Historical macro intelligence · Read-only pilot</p></div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
      </header>
      <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:bg-amber-950/30"><div className="flex gap-3"><AlertCircle className="h-5 w-5 shrink-0 text-amber-700" /><div><h2 className="font-semibold text-amber-900 dark:text-amber-200">Non-commercial development pilot — not investment advice</h2><p className="mt-1 text-sm text-amber-800 dark:text-amber-300">The enabled dataset contains historical macroeconomic indicators, not exchange prices. Exchange feeds remain disabled pending written data rights. No trading, recommendations or redistribution is enabled.</p></div></div></section>
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <article className="rounded-xl border bg-white p-4 dark:bg-[#0D1421]"><Globe2 className="h-5 w-5 text-blue-500"/><div className="mt-2 text-xs text-slate-500">Coverage regions</div><div className="text-2xl font-bold dark:text-white">14</div></article>
        <article className="rounded-xl border bg-white p-4 dark:bg-[#0D1421]"><Database className="h-5 w-5 text-emerald-500"/><div className="mt-2 text-xs text-slate-500">Historical observations</div><div className="text-2xl font-bold dark:text-white">{loading ? '…' : rows.length.toLocaleString()}</div></article>
        <article className="rounded-xl border bg-white p-4 dark:bg-[#0D1421]"><ShieldCheck className="h-5 w-5 text-violet-500"/><div className="mt-2 text-xs text-slate-500">Latest observation year</div><div className="text-2xl font-bold dark:text-white">{rows.reduce((y, r) => Math.max(y, Number(r.year)), 0) || '—'}</div></article>
      </section>
      <section className="rounded-xl border bg-white p-4 dark:bg-[#0D1421] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold dark:text-white">Historical macro dataset</h2><span className="text-xs text-slate-500">World Bank · World Development Indicators</span></div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-500">From year<input type="number" min="1960" max={endYear} value={startYear} onChange={e => setStartYear(Number(e.target.value))} className="mt-1 block w-28 rounded border bg-transparent p-2 text-sm"/></label>
          <label className="text-xs text-slate-500">To year<input type="number" min={startYear} max={new Date().getFullYear()-1} value={endYear} onChange={e => setEndYear(Number(e.target.value))} className="mt-1 block w-28 rounded border bg-transparent p-2 text-sm"/></label>
          <button onClick={() => void load()} disabled={loading} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Load range</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {loading && <p className="text-sm text-slate-500">Loading historical observations…</p>}
        {!loading && !error && <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2 pr-3">Region / country</th><th className="py-2 pr-3">Indicator</th><th className="py-2 pr-3">Year</th><th className="py-2 text-right">Value</th></tr></thead><tbody>{rows.slice(0,150).map((r,i)=><tr key={r.countryCode+r.indicatorId+r.year+i} className="border-b border-slate-100 dark:border-slate-800"><td className="py-2 pr-3"><span className="text-xs text-slate-500">{r.regionName}</span><div className="font-medium dark:text-white">{r.countryName}</div></td><td className="py-2 pr-3">{r.indicatorName}</td><td className="py-2 pr-3">{r.year}</td><td className="py-2 text-right tabular-nums">{r.unit==='USD'?'$':''}{r.value.toLocaleString(undefined,{maximumFractionDigits:2})}{r.unit==='%'?'%':''}</td></tr>)}</tbody></table>{rows.length>150&&<p className="pt-3 text-xs text-slate-500">Showing 150 of {rows.length.toLocaleString()} rows. Data is held in memory only, not permanently stored.</p>}{rows.length===0&&<p className="py-4 text-sm text-slate-500">No observations returned.</p>}</div>}
        <p className="text-xs text-slate-500">Source: <a className="underline" href="https://datahelpdesk.worldbank.org/knowledgebase/articles/889392" target="_blank" rel="noreferrer">World Bank Indicators API v2</a>. Annual historical macro data, not market prices.</p>
      </section>
      <section className="rounded-xl border bg-white p-4 dark:bg-[#0D1421]"><h2 className="font-semibold dark:text-white">14-region exchange coverage and rights status</h2><div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">{GLOBAL_MARKET_REGIONS.map(r=><article key={r.id} className="rounded-lg border p-3"><div className="flex justify-between gap-2"><strong className="text-sm dark:text-white">{r.flag} {r.name}</strong><span className="text-[10px] rounded bg-amber-50 text-amber-800 px-2 py-1">{label(r.rightsStatus)}</span></div><p className="mt-1 text-xs text-slate-500">{r.exchanges.join(' · ')}</p><p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{r.note}</p></article>)}</div></section>
      <section className="rounded-xl border bg-white p-4 dark:bg-[#0D1421]"><h2 className="font-semibold dark:text-white">Provider access and licensing register</h2><div className="mt-3 space-y-3">{GLOBAL_MARKET_PROVIDER_RIGHTS.map(p=><div key={p.id} className="border-b pb-3 last:border-0 dark:border-slate-800"><strong className="text-sm dark:text-white">{p.name}</strong><p className="text-xs text-slate-500">{p.dataset} · {p.access}</p><p className="text-xs text-slate-500">{p.note}</p><a className="text-xs text-blue-600 underline" href={p.url} target="_blank" rel="noreferrer">Official documentation and terms</a></div>)}</div></section>
      <footer className="text-xs text-slate-500">Development-only. No exchange prices, trading, portfolio recommendations, paid services, permanent market-data storage or customer redistribution are enabled.</footer>
    </div>
  );
};
