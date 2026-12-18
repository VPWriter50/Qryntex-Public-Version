import { useCallback, useEffect, useRef, useState } from 'react';
import { DEMO_WALLET_ADDRESS } from '../data/fallbackData';
import { fetchBaseEthBalance } from '../services/api';
import type { WalletState } from '../types';

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
  providers?: Eip1193Provider[];
}

interface Eip6963ProviderDetail {
  info: {
    uuid: string;
    name: string;
    rdns: string;
  };
  provider: Eip1193Provider;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

const BASE_CHAIN_ID_HEX = '0x2105'; // 8453
const BASE_CHAIN_ID_DEC = 8453;

function getLegacyEthereumProvider(): Eip1193Provider | null {
  try {
    if (typeof window === 'undefined' || !window.ethereum) return null;
    if (Array.isArray(window.ethereum.providers) && window.ethereum.providers.length > 0) {
      return window.ethereum.providers[0];
    }
    return window.ethereum;
  } catch {
    return null;
  }
}

export function useWallet() {
  const [wallet, setWallet] = useState<WalletState>({
    address: null,
    isConnected: false,
    isDemo: false,
    chainId: null,
    ethBalance: null,
    isConnecting: false,
    error: null,
  });

  const eip6963ProvidersRef = useRef<Eip6963ProviderDetail[]>([]);
  const [hasEip6963, setHasEip6963] = useState(false);

  const getActiveProvider = useCallback((): Eip1193Provider | null => {
    if (eip6963ProvidersRef.current.length > 0) {
      return eip6963ProvidersRef.current[0].provider;
    }
    return getLegacyEthereumProvider();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<Eip6963ProviderDetail>).detail;
      if (!detail?.provider || !detail?.info?.uuid) return;
      const exists = eip6963ProvidersRef.current.some(
        (p) => p.info.uuid === detail.info.uuid
      );
      if (!exists) {
        eip6963ProvidersRef.current = [...eip6963ProvidersRef.current, detail];
        setHasEip6963(true);
      }
    };

    window.addEventListener('eip6963:announceProvider', handleAnnounce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));

    return () => {
      window.removeEventListener('eip6963:announceProvider', handleAnnounce);
    };
  }, []);

  const refreshBalance = useCallback(async (address: string, isDemo: boolean) => {
    if (isDemo) {
      setWallet((prev) => ({ ...prev, ethBalance: 1.4285 }));
      return;
    }
    const bal = await fetchBaseEthBalance(address);
    setWallet((prev) => ({ ...prev, ethBalance: bal }));
  }, []);

  const connectDemoWallet = useCallback(() => {
    setWallet({
      address: DEMO_WALLET_ADDRESS,
      isConnected: true,
      isDemo: true,
      chainId: BASE_CHAIN_ID_DEC,
      ethBalance: 1.4285,
      isConnecting: false,
      error: null,
    });
  }, []);

  const switchToBase = useCallback(async () => {
    const provider = getActiveProvider();
    if (!provider) return;
    try {
      await provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: BASE_CHAIN_ID_HEX }],
      });
    } catch (switchErr: unknown) {
      const code = (switchErr as { code?: number })?.code;
      if (code === 4902) {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: BASE_CHAIN_ID_HEX,
              chainName: 'Base',
              nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
              rpcUrls: ['https://mainnet.base.org'],
              blockExplorerUrls: ['https://basescan.org'],
            },
          ],
        });
      }
    }
  }, [getActiveProvider]);

  const connectBrowserWallet = useCallback(async () => {
    const provider = getActiveProvider();
    if (!provider) {
      setWallet((prev) => ({
        ...prev,
        error: 'No EVM wallet extension detected. Use Demo Wallet Mode to explore immediately.',
      }));
      return false;
    }

    setWallet((prev) => ({ ...prev, isConnecting: true, error: null }));
    try {
      const accounts = (await provider.request({
        method: 'eth_requestAccounts',
      })) as string[];
      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts authorized');
      }
      const address = accounts[0];
      await switchToBase().catch(() => undefined);
      const chainHex = (await provider.request({
        method: 'eth_chainId',
      })) as string;
      const chainId = Number.parseInt(chainHex, 16) || BASE_CHAIN_ID_DEC;
      const ethBalance = await fetchBaseEthBalance(address);

      setWallet({
        address,
        isConnected: true,
        isDemo: false,
        chainId,
        ethBalance,
        isConnecting: false,
        error: null,
      });
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Wallet connection rejected';
      setWallet((prev) => ({
        ...prev,
        isConnecting: false,
        error: msg,
      }));
      return false;
    }
  }, [getActiveProvider, switchToBase]);

  const disconnectWallet = useCallback(() => {
    setWallet({
      address: null,
      isConnected: false,
      isDemo: false,
      chainId: null,
      ethBalance: null,
      isConnecting: false,
      error: null,
    });
  }, []);

  const signProofMessage = useCallback(
    async (message: string): Promise<{ signature: string; isDemoSig: boolean }> => {
      const provider = getActiveProvider();
      if (wallet.isDemo || !wallet.address || !provider) {
        const encoder = new TextEncoder();
        const bytes = encoder.encode(`${wallet.address || DEMO_WALLET_ADDRESS}:${message}`);
        const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
        const hex = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return {
          signature: `0x${hex}${hex.slice(0, 66)}`,
          isDemoSig: true,
        };
      }

      const signature = (await provider.request({
        method: 'personal_sign',
        params: [message, wallet.address],
      })) as string;
      return { signature, isDemoSig: false };
    },
    [getActiveProvider, wallet.address, wallet.isDemo]
  );

  const signAdminChallenge = useCallback(
    async (message: string): Promise<string> => {
      const provider = getActiveProvider();
      if (wallet.isDemo || !wallet.address || !provider) {
        throw new Error(
          'A real browser EVM wallet connection is required for cryptographic admin verification.'
        );
      }
      const signature = (await provider.request({
        method: 'personal_sign',
        params: [message, wallet.address],
      })) as string;
      if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature.trim())) {
        throw new Error('Invalid EIP-191 cryptographic signature returned by wallet.');
      }
      return signature.trim();
    },
    [getActiveProvider, wallet.address, wallet.isDemo]
  );

  useEffect(() => {
    const provider = getActiveProvider();
    if (!provider?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = accounts as string[];
      if (!list || list.length === 0) {
        disconnectWallet();
      } else if (!wallet.isDemo) {
        setWallet((prev) => ({
          ...prev,
          address: list[0],
          isConnected: true,
        }));
        refreshBalance(list[0], false);
      }
    };

    const handleChainChanged = (chainHex: unknown) => {
      const chainId = Number.parseInt(String(chainHex), 16) || BASE_CHAIN_ID_DEC;
      setWallet((prev) => ({ ...prev, chainId }));
    };

    provider.on('accountsChanged', handleAccountsChanged);
    provider.on('chainChanged', handleChainChanged);
    return () => {
      provider.removeListener?.('accountsChanged', handleAccountsChanged);
      provider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [disconnectWallet, getActiveProvider, refreshBalance, wallet.isDemo]);

  return {
    wallet,
    hasBrowserProvider: hasEip6963 || Boolean(getLegacyEthereumProvider()),
    connectBrowserWallet,
    connectDemoWallet,
    disconnectWallet,
    switchToBase,
    signProofMessage,
    signAdminChallenge,
    refreshBalance,
  };
}
