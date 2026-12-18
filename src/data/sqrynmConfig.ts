export const SQRYNM_CONFIG = {
  sectionTitle: 'SUPPORT THE BUILD · SQRYNM',
  name: 'Support QRYNTEX Market',
  symbol: 'SQRYNM',
  network: 'Ethereum Mainnet',
  standard: 'ERC-20',
  decimals: 18,
  totalSupplyRaw: 1_000_000_000,
  totalSupplyDisplay: '1,000,000,000 SQRYNM',
  ccaAllocationRaw: 500_000_000,
  ccaAllocationDisplay: '500,000,000 SQRYNM',
  reservedAllocationRaw: 500_000_000,
  reservedAllocationDisplay: '500,000,000 SQRYNM',
  tokenContract: '0xFb26a4E42C78304c09B4dbeBa7F0C54aaB60a490',
  tokenEtherscanUrl:
    'https://etherscan.io/token/0xfb26a4e42c78304c09b4dbeba7f0c54aab60a490',
  auctionContract: '0x90f9cfe0f59c698f715735a7eed8451bf5c26579',
  auctionEtherscanUrl:
    'https://etherscan.io/address/0x90f9cfe0f59c698f715735a7eed8451bf5c26579',
  // Set strictly only if verified against an official Uniswap CCA deployment URL
  verifiedUniswapAuctionUrl: null as string | null,
  introCopy:
    'QRYNTEX is building an independent crypto market intelligence platform. SQRYNM represents our community support initiative as we work toward taking the project from pilot to live platform.',
  ccaPlainExplanation:
    'A Uniswap Continuous Clearing Auction (CCA) clears pooled participation gradually over a defined window at a uniform clearing price discovered on-chain, reducing sudden launch-block gas races and price spikes compared with a single-block pool open.',
  disclosureText:
    'SQRYNM is an early-stage community support token associated with QRYNTEX development. Token ownership does not guarantee financial returns, platform access, governance rights, dividends, rewards, or future utility. Participation involves risk. Review the official contract and auction details independently before making any decision.',
} as const;
