import React, { useState } from 'react';
import {
  CheckCircle2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type { UserAccount, WalletState } from '../types';
import { shortenAddress } from '../utils/format';
import {
  loginUserAccount,
  registerUserAccount,
  signOutUserAccount,
} from '../utils/storage';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  userAccount: UserAccount | null;
  onAuthChange: (user: UserAccount | null) => void;
  wallet: WalletState;
  onConnectWallet: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  userAccount,
  onAuthChange,
  wallet,
  onConnectWallet,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        mode === 'signup'
          ? await registerUserAccount({ name, email, password })
          : await loginUserAccount({ email, password });

      if (!res.ok || !res.user) {
        setError(res.error || 'Authentication failed.');
      } else {
        onAuthChange(res.user);
        setName('');
        setPassword('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = () => {
    signOutUserAccount();
    onAuthChange(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#0052FF]" />
            <h2
              id="auth-modal-title"
              className="text-sm font-semibold text-slate-900 dark:text-white"
            >
              Qryntex Workspace Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace account modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Standalone Email Account + Optional Read-Only Wallet */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                1. Standalone Email Account (No Wallet Needed)
              </span>
              <span
                className={`font-medium ${
                  userAccount ? 'text-[#10B981]' : 'text-amber-600 dark:text-[#F59E0B]'
                }`}
              >
                {userAccount ? 'Signed In' : 'Guest'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                2. Read-Only Web3 Wallet (Optional)
              </span>
              {wallet.isConnected && wallet.address ? (
                <span className="font-mono text-[#10B981]">
                  {shortenAddress(wallet.address)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onConnectWallet}
                  className="inline-flex items-center gap-1 font-semibold text-[#0052FF] hover:underline"
                >
                  <Wallet className="w-3 h-3" />
                  <span>Connect Read-Only Wallet (Optional)</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Your workspace email account works completely independently without connecting a wallet, storing watchlists and project notes locally in this browser. Connecting a read-only wallet is strictly optional for portfolio diagnostics or signed check-in receipts.{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                Qryntex never requests seed phrases or private keys.
              </strong>
            </p>
          </div>

          <div className="p-3 rounded-lg bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/30 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
            <em>
              Pilot Notice: Qryntex is an early-stage pilot. Features, supported chains, and data availability may evolve or change during testing.
            </em>
          </div>

          {userAccount ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-[#10B981]/10 border border-emerald-200 dark:border-[#10B981]/30 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {userAccount.name}
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
                    {userAccount.email}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Workspace notes and bookmarks are isolated to this account on this browser.
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                {!wallet.isConnected && (
                  <button
                    type="button"
                    onClick={() => {
                      onConnectWallet();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Connect Wallet Next</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-[#EF4444]/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    mode === 'signup'
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Sign Up</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    mode === 'signin'
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              </div>

              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Researcher / Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Analyst"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              {error && (
                <div className="text-xs font-medium text-red-600 dark:text-[#EF4444]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[40px] disabled:opacity-60"
              >
                {busy
                  ? 'Saving local profile...'
                  : mode === 'signup'
                  ? 'Create Local Workspace Profile'
                  : 'Open Local Workspace Profile'}
              </button>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  Browser-local workspace convenience only — not cross-device authentication. Use Google Sign-In in Community Points for verified account access.
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
