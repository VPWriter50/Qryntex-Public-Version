/**
 * QRYNTEX Network & Separate DApp Modular Preparation Adapter
 *
 * Strictly read-only, configuration-driven preparation layer.
 * - Never invents chain IDs, RPC URLs, contract addresses, deployment hashes, or token allocations.
 * - Never auto-signs transactions, requests private keys/seed phrases, or assumes launch status.
 * - Keeps the QRYNTEX Intelligence pilot 100% functional independently of wallet or network state.
 */

export interface VerifiedContractEntry {
  label: string;
  address: string;
  role: string;
  verificationSourceUrl: string;
  verified: boolean;
}

export interface QryntexNetworkConfig {
  networkName: string;
  ecosystemBase: string;
  isLaunched: boolean;
  statusLabel: 'Planned / Not Yet Launched' | 'Testnet (Experimental)' | 'Mainnet (Verified)';
  chainId: number | null;
  rpcUrl: string | null;
  explorerUrl: string | null;
  separateDappUrl: string;
  pilotAppUrl: string;
  contracts: VerifiedContractEntry[];
  readinessNotes: string[];
}

export interface NetworkHealthProbeResult {
  status: 'unconfigured' | 'online' | 'unreachable';
  checkedAt: string;
  blockNumber: number | null;
  message: string;
}

export const QRYNTEX_NETWORK_CONFIG: QryntexNetworkConfig = {
  networkName: 'QRYNTEX Network (Planned Avalanche-based L1)',
  ecosystemBase: 'Avalanche L1 Architecture (Planned)',
  isLaunched: false,
  statusLabel: 'Planned / Not Yet Launched',
  chainId: null,
  rpcUrl: null,
  explorerUrl: null,
  separateDappUrl: 'https://qryntex.pages.dev/',
  pilotAppUrl: 'https://qryntex-crypto-intelligence.ai.studio/',
  contracts: [],
  readinessNotes: [
    'Chain ID, RPC URL, explorer URL, and verified contract addresses are intentionally unset until independently deployed and verified.',
    'The separate DApp at qryntex.pages.dev operates independently from this intelligence pilot.',
    'All QRYNTEX Crypto Intelligence modules work fully without connecting a wallet or QRYNTEX Network.',
    'No token allocation, financial return, or launch date is promised.',
  ],
};

export function isQryntexNetworkConfigured(
  config: QryntexNetworkConfig = QRYNTEX_NETWORK_CONFIG
): boolean {
  return (
    config.chainId !== null &&
    Number.isInteger(config.chainId) &&
    config.chainId > 0 &&
    Boolean(config.rpcUrl && /^https:\/\//i.test(config.rpcUrl))
  );
}

export function getWalletNetworkStatus(
  connectedChainId: number | null | undefined,
  config: QryntexNetworkConfig = QRYNTEX_NETWORK_CONFIG
): { matchesQryntexNetwork: boolean; label: string } {
  if (!isQryntexNetworkConfigured(config)) {
    return {
      matchesQryntexNetwork: false,
      label: 'Awaiting verified QRYNTEX Network chain ID & RPC configuration',
    };
  }
  if (!connectedChainId) {
    return {
      matchesQryntexNetwork: false,
      label: 'No browser wallet connected (optional)',
    };
  }
  const matches = connectedChainId === config.chainId;
  return {
    matchesQryntexNetwork: matches,
    label: matches
      ? `Connected to ${config.networkName} (Chain ID ${config.chainId})`
      : `Connected to Chain ID ${connectedChainId} (not ${config.networkName})`,
  };
}

export function getExplorerAddressUrl(
  address: string,
  config: QryntexNetworkConfig = QRYNTEX_NETWORK_CONFIG
): string | null {
  if (!config.explorerUrl || !/^https:\/\//i.test(config.explorerUrl)) return null;
  if (!/^0x[a-fA-F0-9]{40}$/.test(address.trim())) return null;
  const base = config.explorerUrl.replace(/\/+$/, '');
  return `${base}/address/${address.trim()}`;
}

export async function probeQryntexNetworkHealth(
  config: QryntexNetworkConfig = QRYNTEX_NETWORK_CONFIG
): Promise<NetworkHealthProbeResult> {
  const checkedAt = new Date().toISOString();
  if (!isQryntexNetworkConfigured(config) || !config.rpcUrl) {
    return {
      status: 'unconfigured',
      checkedAt,
      blockNumber: null,
      message: 'QRYNTEX Network RPC and chain ID are not yet published. Pilot remains unaffected.',
    };
  }

  try {
    const res = await fetch(config.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        status: 'unreachable',
        checkedAt,
        blockNumber: null,
        message: `RPC endpoint returned HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as { result?: string };
    const blockNumber = json?.result ? parseInt(json.result, 16) : null;
    return {
      status: 'online',
      checkedAt,
      blockNumber: Number.isFinite(blockNumber) ? blockNumber : null,
      message: 'Read-only RPC responded.',
    };
  } catch {
    return {
      status: 'unreachable',
      checkedAt,
      blockNumber: null,
      message: 'Unable to reach configured RPC endpoint.',
    };
  }
}
