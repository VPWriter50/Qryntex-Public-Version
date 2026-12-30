import React from 'react';
import { AlertTriangle, Blocks, CheckCircle2, CircleDashed, Coins, ExternalLink, ShieldCheck } from 'lucide-react';
import { QRYNTEX_L2 } from '../../services/qryntexNetworkL2';

const milestones = [
  { label: 'Repository foundation', detail: 'Isolated implementation branch and protocol documentation', state: 'prepared' },
  { label: 'Local EVM + contract tests', detail: 'Compile and test the QRYNT test asset locally', state: 'pending' },
  { label: 'Sepolia test token', detail: 'Deploy and independently verify the ERC-20 test contract', state: 'pending' },
  { label: 'Qryntex OP Stack rollup', detail: 'Operate sequencer, execution, batcher and proposer services', state: 'pending' },
  { label: 'Fintech integration', detail: 'Connect verified RPC, explorer, wallet and payment test flows', state: 'pending' },
] as const;

export const QryntexNetwork: React.FC = () => {
  const configured = QRYNTEX_L2.status === 'verified' && Boolean(QRYNTEX_L2.chainId && QRYNTEX_L2.rpcUrl);
  return (
    <div className="min-h-full bg-slate-50 dark:bg-[#070B12] p-4 md:p-6 space-y-6">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">Qryntex infrastructure</div>
          <h1 className="mt-2 text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Qryntex Network</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Ethereum-compatible Layer 2 · OP Stack direction · staged testnet</p>
        </div>
        <span className="inline-flex items-center gap-2 w-fit rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          <CircleDashed className="w-3.5 h-3.5" /> {configured ? 'Verification required' : 'Not deployed'}
        </span>
      </header>

      <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
        <div className="flex gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700 dark:text-amber-300 mt-0.5" />
          <div>
            <h2 className="font-semibold text-amber-900 dark:text-amber-200">Experimental · Non-commercial · Not a live blockchain</h2>
            <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">{QRYNTEX_L2.disclaimer}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1421]">
          <Blocks className="w-5 h-5 text-blue-500" />
          <div className="mt-3 text-xs text-slate-500">Framework</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-white">OP Stack (planned)</div>
          <div className="mt-1 text-xs text-slate-500">Ethereum L2 architecture</div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1421]">
          <Coins className="w-5 h-5 text-emerald-500" />
          <div className="mt-3 text-xs text-slate-500">Test asset</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-white">QRYNT</div>
          <div className="mt-1 text-xs text-slate-500">ERC-20 test token planned; not deployed</div>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1421]">
          <ShieldCheck className="w-5 h-5 text-violet-500" />
          <div className="mt-3 text-xs text-slate-500">Settlement</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-white">Ethereum Sepolia</div>
          <div className="mt-1 text-xs text-slate-500">Planned testnet settlement</div>
        </article>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 dark:border-slate-800 dark:bg-[#0D1421]">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900 dark:text-white">Implementation roadmap</h2>
          <span className="text-xs text-slate-500">Stage 1 of 5 prepared</span>
        </div>
        <div className="mt-5 space-y-4">
          {milestones.map((item, index) => (
            <div key={item.label} className="flex gap-3">
              <div className="mt-0.5">
                {item.state === 'prepared'
                  ? <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  : <CircleDashed className="w-5 h-5 text-slate-400" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-white">{index + 1}. {item.label}</span>
                  <span className={item.state === 'prepared' ? 'text-[10px] rounded-full px-2 py-0.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'text-[10px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}>{item.state === 'prepared' ? 'Prepared' : 'Pending'}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="text-xs text-slate-500 dark:text-slate-400">
        No wallet connection, signing, faucet, RPC calls or token transfers are enabled in this preparation screen. Those actions will be added only after deployment and independent verification.
      </footer>
    </div>
  );
};
