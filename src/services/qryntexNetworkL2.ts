/**
 * Qryntex L2 application config.
 * No Qryntex rollup is deployed or independently verified by this scaffold.
 */
export const QRYNTEX_L2 = {
  name: 'Qryntex Network Testnet',
  framework: 'OP Stack',
  settlement: 'Ethereum Sepolia (planned)',
  status: 'not-deployed' as 'not-deployed' | 'verified',
  chainId: null as number | null,
  rpcUrl: null as string | null,
  explorerUrl: null as string | null,
  nativeCurrency: { name: 'QRYNT Test Asset', symbol: 'QRYNT', decimals: 18 },
  commercial: false,
  disclaimer: 'Experimental, non-commercial test environment. Test assets have no monetary value. No Qryntex L2 is currently deployed or configured.',
} as const;

export function isQryntexL2Verified(): boolean {
  return QRYNTEX_L2.status === 'verified' &&
    Number.isSafeInteger(QRYNTEX_L2.chainId) &&
    Boolean(QRYNTEX_L2.rpcUrl && QRYNTEX_L2.explorerUrl);
}
