import type { ArticleCategory, ResearchArticle } from '../types';

export const ARTICLE_CATEGORIES: readonly ArticleCategory[] = [
  'Beginner Guides',
  'Crypto Education',
  'DeFi & Yield Playbooks',
  'Security & Anti-Scam',
  'Tokenomics & Venture Research',
  'AI + Web3 Convergence',
  'Macro & Finance',
];

export const DEFAULT_RESEARCH_ARTICLES: ResearchArticle[] = [
  {
    id: 'art-self-custody-gas-fundamentals',
    title: 'Self-Custody & Multi-Chain Gas Fundamentals: EVM vs. Solana Safely',
    category: 'Beginner Guides',
    summary:
      'Master seed phrase isolation, multi-chain gas tokens, EVM vs. Solana address formats, and non-custodial transaction verification.',
    author: 'Qryntex Academy',
    readingTimeMin: 6,
    publishedAt: '2026-12-01',
    chainTag: 'all',
    sourceUrl: 'https://ethereum.org/en/wallets/',
    sourceName: 'Ethereum.org Wallets',
    keyTakeaways: [
      'A single 0x EVM address works across Ethereum, Base, Arbitrum, Optimism, and Polygon—but ledger balances remain separate per network.',
      'Hold a small reserve of each chain’s native gas asset (ETH on L2s, SOL on Solana, POL on Polygon) before initiating transfers.',
      'Never enter seed phrases into websites or support popups; legitimate dApps only request cryptographic signatures.',
      'Verify final transaction hashes directly on Blockscout, Etherscan, or Solscan.',
    ],
    body: `## One Public Key, Thirty+ Networks

A common point of confusion for newcomers is seeing the exact same \`0x...\` wallet address across Ethereum, Base, Arbitrum, Optimism, and BNB Chain. All EVM-compatible chains share identical secp256k1 key derivation, meaning your wallet controls that same address on every EVM chain. However, each network maintains an independent ledger—USDC bridged to Arbitrum does not automatically appear on Optimism unless transferred through a verified cross-chain bridge.

By contrast, Solana uses Ed25519 cryptography and Base58-encoded addresses (32–44 characters without a \`0x\` prefix). Never attempt to send native SPL tokens directly to an EVM \`0x\` address or vice versa.

## Understanding Multi-Chain Gas Fees

Every state-changing blockchain action—swapping tokens, claiming rewards, or revoking approvals—requires paying network validators in the native gas token:
- **Ethereum, Base, Arbitrum, Optimism, Linea, Scroll:** ETH
- **Solana:** SOL
- **Polygon:** POL
- **BNB Chain:** BNB
- **Avalanche C-Chain:** AVAX

## Non-Custodial Golden Rules

1. Store recovery seed phrases strictly offline on physical backups—never in cloud notes or screenshots.
2. Separate long-term cold storage (Ledger / Trezor) from hot DeFi testing wallets.
3. Double-check EIP-55 mixed-case address checksums before broadcasting high-value transfers.`,
  },
  {
    id: 'art-reading-onchain-orderflow',
    title: 'Reading Onchain Orderflow: DEX Liquidity Depth, Slippage & MEV Protection',
    category: 'Beginner Guides',
    summary:
      'Understand why headline market cap deceives when DEX pool liquidity is thin, how AMM price impact works, and how to minimize sandwich attacks.',
    author: 'Qryntex Academy',
    readingTimeMin: 6,
    publishedAt: '2026-12-02',
    chainTag: 'all',
    sourceUrl: 'https://docs.uniswap.org',
    sourceName: 'Uniswap Docs',
    keyTakeaways: [
      'A token with a $50M valuation but only $40K in DEX liquidity suffers severe price impact on modest orders.',
      'Tight slippage tolerances (0.1%–0.5% on liquid pairs) limit MEV sandwich extraction.',
      'Concentrated liquidity (v3/CLMM) packs depth tightly around spot price for tighter execution.',
      'Always verify pool liquidity and 24h volume before routing swaps externally.',
    ],
    body: `## Why Liquidity Depth Matters More Than Market Cap

In centralized orderbooks, liquidity sits across discrete bid and ask limit orders. In decentralized automated market makers (AMMs) like Uniswap, Curve, Aerodrome, and Raydium, pricing is governed mathematically by token reserves held inside smart contract pools.

If a newly launched token prints a $20M Fully Diluted Valuation from small trades, yet its AMM pool only holds $15,000 in USDC paired liquidity, attempting to sell $10,000 worth of tokens will collapse pool pricing by over 40%.

## Price Impact vs. Slippage Tolerance

- **Price Impact:** The predictable movement in pool price caused by your order size relative to available pool reserves.
- **Slippage Tolerance:** The maximum adverse movement permitted between transaction signing and block inclusion. Excessively wide slippage invites MEV bots to front-run your order.

## Evaluating Multi-Pool Routing

DEX aggregators (such as 1inch, Jupiter, ParaSwap, and CoW Swap) split larger swaps across multiple liquidity venues or batch auctions to reduce price impact and limit toxic MEV.`,
  },
  {
    id: 'art-wallets-hardware-mpc',
    title: 'Hardware Wallets, Multisigs & Passkey Smart Accounts Explained',
    category: 'Beginner Guides',
    summary:
      'Compare EOA seed wallets, Safe{Wallet} multisig thresholds, hardware air-gaps, and ERC-4337 smart accounts for resilient asset custody.',
    author: 'Qryntex Academy',
    readingTimeMin: 6,
    publishedAt: '2026-12-03',
    chainTag: 'ethereum',
    sourceUrl: 'https://safe.global',
    sourceName: 'Safe Docs',
    keyTakeaways: [
      'Single-signature EOAs represent a single point of failure if a seed phrase or private key leaks.',
      'Hardware wallets keep signing keys isolated inside a Secure Element chip so browser malware cannot extract them.',
      'Safe multisigs (2-of-3 or 3-of-5) eliminate both single-key theft and single-key loss for treasuries and serious portfolios.',
      'ERC-4337 and EIP-7702 smart accounts enable scoped session permissions, social recovery, and gas sponsorship.',
    ],
    body: `## Beyond Single-Key Browser Extensions

Browser extension wallets make DeFi convenient, but storing significant capital inside a single browser-held private key leaves funds exposed to phishing signatures and endpoint compromise.

## The Custody Spectrum

1. **Hardware Signers (Ledger, Trezor, Keystone):** Transactions are constructed in the browser and signed offline inside a dedicated hardware chip after human visual verification on-device.
2. **Multisig Vaults (Safe / Squads):** Require M-of-N distinct signers (for example, 2-of-3 hardware wallets stored in separate physical locations) before any transfer executes.
3. **Smart Accounts (ERC-4337):** Programmable accounts enforcing daily spend caps, whitelisted destination contracts, and time-delayed recovery guardians.`,
  },
  {
    id: 'art-layer1-vs-layer2-architecture',
    title: 'Layer-1 Monoliths vs. Modular Rollups: Data Availability, Sequencers & Finality',
    category: 'Crypto Education',
    summary:
      'An objective technical comparison of monolithic execution chains (Solana, Sui) versus modular Ethereum rollups (Arbitrum, Optimism, Base, ZKsync).',
    author: 'Qryntex Protocol Research',
    readingTimeMin: 8,
    publishedAt: '2026-12-08',
    chainTag: 'all',
    sourceUrl: 'https://l2beat.com',
    sourceName: 'L2BEAT Research',
    keyTakeaways: [
      'Optimistic rollups (Arbitrum, Optimism, Base) rely on fraud proofs and EIP-4844 blob space on Ethereum L1.',
      'ZK rollups (ZKsync, Starknet, Scroll, Linea) generate validity proofs mathematically verifying state transitions.',
      'Monolithic L1s (Solana, Sui, Monad) optimize single-layer parallel runtime throughput without cross-layer bridging.',
      'Use L2BEAT Stage 0/1/2 classifications to audit bridge custody and sequencer decentralization objectively.',
    ],
    body: `## Two Paths to Global Blockchain Throughput

Public blockchains face a fundamental engineering trade-off between single-node hardware requirements, decentralization of validation, and latency. Today's infrastructure splits broadly into two paradigms: **modular Ethereum rollups** and **parallel monolithic Layer-1 networks**.

## Modular Rollups & EIP-4844 Blobs

Rollups execute transactions off Ethereum L1 and post compressed transaction data to Ethereum blob space (EIP-4844):
- **Optimistic Rollups:** Assume state commitments are valid unless challenged by fault proofs during a challenge window (typically 7 days for canonical L1 exits).
- **ZK Rollups:** Compute cryptographic validity proofs (SNARKs/STARKs) verified directly by an L1 smart contract, enabling rapid cryptographic finality.

## Parallel Monolithic Layer-1s

Networks like Solana (Sealevel), Sui (Object-centric Move), and Monad (Optimistic Parallel EVM) execute non-overlapping state transactions concurrently across multi-core validator hardware, offering unified native liquidity without fragmented rollup bridges.`,
  },
  {
    id: 'art-cross-rollup-bridges-intents',
    title: 'Cross-Chain Bridges, Circle CCTP & Solver Intent Networks Compared',
    category: 'Crypto Education',
    summary:
      'Compare canonical rollup bridges, lock-and-mint wrappers, native burn-and-mint USDC CCTP, and modern intent solver networks across 30+ ecosystems.',
    author: 'Qryntex Protocol Research',
    readingTimeMin: 7,
    publishedAt: '2026-12-04',
    chainTag: 'all',
    sourceUrl: 'https://l2beat.com/bridges/summary',
    sourceName: 'L2BEAT Bridges',
    keyTakeaways: [
      'Canonical bridges inherit underlying L1 security but impose 7-day challenge periods on optimistic withdrawals.',
      'Circle CCTP burns native USDC on the origin network and mints canonical USDC on destination chains without wrapped risk.',
      'Intent networks (Across, Relay, deBridge, LI.FI) achieve fast finality by letting solvers front capital and settle asynchronously.',
      'Always differentiate canonical tokens from third-party bridged representations in DeFi collateral pools.',
    ],
    body: `## Navigating Multi-Chain Liquidity Fragmentation

With dozens of EVM rollups and alt-L1s active simultaneously, understanding the trust assumptions behind every bridge transaction is essential. Historically, bridge hacks accounted for billions in losses due to compromised multisig custodians or flawed signature verification.

## Four Bridging Architectures

1. **Canonical Bridges:** Secured directly by rollup smart contracts on L1. Best for security; slow on optimistic L2->L1 exits.
2. **Burn-and-Mint Stablecoins (Circle CCTP):** Native USDC is destroyed on chain A and minted natively on chain B via Circle attestation, avoiding wrapped IOU pools.
3. **Liquidity Pool Bridges (Stargate):** Swap canonical assets against cross-chain liquidity reserves.
4. **Intent & Solver Fillers (Across / Relay / deBridge):** Users lock funds into an escrow intent; independent relayers fulfill the destination transfer within seconds using their own inventory and claim reimbursement upon verification.`,
  },
  {
    id: 'art-mev-pbs-orderflow-auctions',
    title: 'MEV, Proposer-Builder Separation & Orderflow Auctions Explained',
    category: 'Crypto Education',
    summary:
      'How block builders, searchers, and batch auction DEXs (like CoW Swap) redistribute Maximal Extractable Value back to users and validators.',
    author: 'Qryntex Protocol Research',
    readingTimeMin: 7,
    publishedAt: '2026-12-05',
    chainTag: 'ethereum',
    sourceUrl: 'https://docs.flashbots.net',
    sourceName: 'Flashbots Docs',
    keyTakeaways: [
      'Public mempools leak pending swap intent, exposing retail traders to sandwich front-running.',
      'Private RPC endpoints (Flashbots Protect, MEV Blocker) route orders directly to block builders without public mempool exposure.',
      'CoW Swap batch auctions settle matching wants off-chain via uniform clearing prices, neutralizing intra-block sandwiching.',
      'Understanding MEV helps LPs and active traders avoid hidden execution slippage.',
    ],
    body: `## What Is Maximal Extractable Value (MEV)?

When you broadcast a swap to a public blockchain mempool, automated searcher bots inspect your calldata before it enters a block. If your slippage tolerance allows, bots submit higher-fee transactions directly before and after yours—pushing your execution price worse while capturing risk-free arbitrage.

## Defenses Available Today

- **Private Orderflow RPCs:** Hide pending swaps from the public mempool until mined.
- **Batch Auctions & Intent Solvers:** Protocols like CoW Swap and UniswapX match opposing user flows peer-to-peer and require solvers to compete for optimal clearing prices.`,
  },
  {
    id: 'art-stablecoin-yield-mechanics',
    title: 'Stablecoin Yield Mechanics: Real Revenue vs. Token Emissions in Lending & DEXs',
    category: 'DeFi & Yield Playbooks',
    summary:
      'Separate sustainable borrower interest and swap fee revenue from temporary governance token subsidies across Morpho, Aave, Curve, and Aerodrome.',
    author: 'Qryntex DeFi Research',
    readingTimeMin: 7,
    publishedAt: '2026-12-07',
    chainTag: 'all',
    sourceUrl: 'https://defillama.com/yields',
    sourceName: 'DefiLlama Yields',
    keyTakeaways: [
      'Always split Total APY into Base APY (organic fee/interest revenue) and Reward APY (volatile token incentives).',
      'Money markets like Aave and Morpho derive Base APY from over-collateralized borrower utilization curves.',
      'DEX stablecoin pools earn swap fees with low impermanent loss—unless a constituent stablecoin depegs.',
      'Treat extreme APYs on shallow-liquidity pools (< $250K TVL) as elevated risk until audited.',
    ],
    body: `## Where Does On-Chain Stablecoin Yield Actually Come From?

A foundational rule in DeFi risk management is simple: if you cannot trace the cash-flow paying your yield, you are taking hidden principal risk. Sustainable yields originate from real demand for leverage, swap routing volume, or tokenized sovereign T-bills.

## Base APY vs. Reward APY

Inside Qryntex's DeFi & Yields Explorer, pools separate Total APY into two components:
- **Base APY:** Paid in the deposited asset from borrower interest or AMM trading fees.
- **Reward APY:** Paid in a governance token (e.g., CRV, OP, ARB, AERO), which compresses rapidly as TVL scales or token prices fall.

## Evaluating Peg & Smart Contract Risk

Filter for pools exceeding $1M TVL with established security audits, verify oracle price feeds, and track stablecoin peg stability continuously.`,
  },
  {
    id: 'art-impermanent-loss-clmm',
    title: 'Concentrated Liquidity & Impermanent Loss: Quantitative Playbook for LPs',
    category: 'DeFi & Yield Playbooks',
    summary:
      'Model range width, fee velocity, divergence loss, and gamma risk when providing liquidity on Uniswap v3/v4, Orca Whirlpools, and Slipstream.',
    author: 'Qryntex Quantitative Desk',
    readingTimeMin: 8,
    publishedAt: '2026-12-06',
    chainTag: 'all',
    sourceUrl: 'https://docs.uniswap.org/concepts/protocol/concentrated-liquidity',
    sourceName: 'Uniswap CLMM Docs',
    keyTakeaways: [
      'Concentrated liquidity amplifies fee capture per dollar deposited—and proportionally amplifies impermanent loss when price moves.',
      'Narrow ranges on volatile pairs require active rebalancing; out-of-range positions convert 100% into the depreciating asset.',
      'Correlated pairs (wstETH/ETH or USDC/USDT) deliver high capital efficiency with minimal divergence risk.',
      'Use Qryntex’s IL & APY Calculator in Developer Tools to stress-test 25%–50% relative price shifts before depositing.',
    ],
    body: `## Capital Efficiency Comes With Gamma Exposure

Unlike classic Uniswap v2 constant-product pools (0 to infinity), concentrated liquidity market makers (CLMMs) allow LPs to specify custom price intervals \`[P_min, P_max]\`. When market price stays inside your tick range, fee generation multiplies.

## Managing Divergence Risk

- **Correlated Pairs:** Ideal for tight concentration (1%–5% range) with minimal IL.
- **Volatile Pairs (ETH/USDC, SOL/USDC):** Wider intervals reduce rebalancing gas and protect against sharp trend breakouts.`,
  },
  {
    id: 'art-restaking-avs-yield-risk',
    title: 'Liquid Staking, Restaking & AVS Slashing Mechanics (Lido, EigenLayer, Jito)',
    category: 'DeFi & Yield Playbooks',
    summary:
      'Evaluate validator consensus yield, LST secondary-market liquidity, and layered restaking slashing risks across Ethereum and Solana.',
    author: 'Qryntex DeFi Research',
    readingTimeMin: 7,
    publishedAt: '2026-12-04',
    chainTag: 'ethereum',
    sourceUrl: 'https://docs.eigenlayer.xyz',
    sourceName: 'EigenLayer Docs',
    keyTakeaways: [
      'LSTs (stETH, rETH, jitoSOL) earn base consensus rewards plus MEV tips without lockup illiquidity.',
      'Restaking (EigenLayer, Symbiotic) stacks additional slashing conditions from Actively Validated Services onto the same stake.',
      'Secondary DEX pool depth governs whether an LST depegs under leveraged liquidation cascades.',
      'Always distinguish native staking APR from temporary points/token incentives.',
    ],
    body: `## Stacking Yield Means Stacking Risk Surfaces

Liquid Staking Tokens (LSTs) unlocked DeFi composability for staked ETH and SOL. Restaking extends that collateral to secure external data availability, oracle, and bridge networks.

## Risk Checklist for Restakers

1. **Contract Complexity:** Smart contract risk across core staking, LRT wrapper, and operator delegation contracts.
2. **Slashing Overlap:** Simultaneous penalties across multiple AVS operators during liveness or equivocation incidents.
3. **Withdrawal Queues:** Verify exit unbonding periods during market stress when LSTs can trade below 1:1 par.`,
  },
  {
    id: 'art-audit-smart-contracts',
    title: 'How to Audit Smart Contracts Before Buying: Reading EVM & SPL Security Signals',
    category: 'Security & Anti-Scam',
    summary:
      'Spot honeypots, hidden tax mutators, unrenounced mint functions, mutable proxies, and Solana freeze authorities in under 60 seconds.',
    author: 'Qryntex Security Desk',
    readingTimeMin: 8,
    publishedAt: '2026-12-09',
    chainTag: 'all',
    sourceUrl: 'https://docs.gopluslabs.io',
    sourceName: 'GoPlus Security Docs',
    keyTakeaways: [
      'Simulate bidirectional buy and sell execution—honeypots permit entries while reverting or taxing exits at 99%.',
      'Check if bytecode is verified on Blockscout/Etherscan and whether an upgradeable proxy has a governing timelock.',
      'On Solana SPL tokens, active Freeze Authority enables deployers to freeze any holder’s token account.',
      'Cross-check DEX pool liquidity depth and top-10 wallet concentration before interacting.',
    ],
    body: `## The 60-Second Pre-Trade Security Workflow

Most retail DeFi losses stem from interacting with malicious token contracts deployed minutes before social promotion. Analysts run a structured four-layer security check prior to any trade.

## Layer 1: Transferability & Tax Asymmetry

Malicious contracts insert custom conditions inside \`_transfer()\` blocking non-whitelisted sells. Always inspect buy/sell tax flags and \`cannot_sell_all\` behavior.

## Layer 2: Admin Privileges & Upgradeable Proxies

Check \`is_mintable\`, \`is_proxy\`, and \`owner_change_balance\`. Even a clean token today can be rugged tomorrow if an unrenounced EOA retains upgrade or mint powers.

## Layer 3: Solana SPL Authorities

On Solana, check whether **Freeze Authority** and **Mint Authority** are permanently revoked (\`null\`) and inspect Top-10 holder concentration.`,
  },
  {
    id: 'art-airdrop-security-checklist',
    title: 'Wallet Hygiene & Signature Security: Defending Against Permit Phishing & Drainers',
    category: 'Security & Anti-Scam',
    summary:
      'Protect core treasuries using segmented burner wallets, EIP-712 Permit signature inspection, scoped allowances, and periodic approval revocation.',
    author: 'Qryntex Security Desk',
    readingTimeMin: 6,
    publishedAt: '2026-12-06',
    chainTag: 'all',
    sourceUrl: 'https://revoke.cash/learn',
    sourceName: 'Revoke.cash Learn',
    keyTakeaways: [
      'Never connect vault or cold hardware wallets directly to unfamiliar claim portals or experimental apps.',
      'Distinguish harmless plain-text personal_sign messages from EIP-712 Permit / Permit2 signatures that authorize token transfers.',
      'Scope ERC-20 token approvals to exact swap amounts instead of infinite uint256 caps.',
      'Inspect and revoke stale allowances regularly via Revoke.cash or Blockscout.',
    ],
    body: `## Why Phishing Targets Signatures Instead of Seed Phrases

Modern wallet drainers rarely ask for seed phrases directly. Instead, they spoof claim portals and trick users into signing off-chain **Permit** or \`setApprovalForAll\` authorizations.

## Rule 1: Strict Wallet Segmentation

- **Vault (Hardware Cold Storage):** Holds long-term BTC, ETH, and core stablecoins. Signs zero experimental apps.
- **Active DeFi Wallet:** Interacts strictly with audited tier-1 protocols.
- **Experimental Burner:** Funded only with small gas for new apps and testnets.

## Rule 2: Inspect EIP-712 Fields

Never sign typed data containing \`spender\`, \`value\`, or \`deadline\` unless you deliberately intend to grant spending rights to that exact verified contract.`,
  },
  {
    id: 'art-social-engineering-rug-patterns',
    title: 'Identifying Rug Pulls, Sybil Traps & Compromised Discord/X Claims',
    category: 'Security & Anti-Scam',
    summary:
      'Recognize fake "emergency migration" announcements, address-poisoning dust attacks, and spoofed launchpad links before signing transactions.',
    author: 'Qryntex Security Desk',
    readingTimeMin: 5,
    publishedAt: '2026-12-03',
    chainTag: 'all',
    sourceUrl: 'https://www.rekt.news',
    sourceName: 'Rekt Research',
    keyTakeaways: [
      'Address-poisoning bots send $0 or 0.001 dust transfers from lookalike addresses sharing your first and last 4 hex characters.',
      'Always verify emergency token migration claims across multiple official channels (docs, GitHub, governance forums) before acting.',
      'Bookmark canonical protocol URLs instead of clicking sponsored search-engine ads.',
      'Treat "urgent 2-hour snapshot claim" countdowns as primary phishing red flags.',
    ],
    body: `## Common Operational Attack Vectors

Even flawless smart contracts cannot protect users tricked into visiting lookalike URLs or copying poisoned addresses from transaction histories.

## Address Poisoning Defense

Never copy a destination address from an explorer's recent transfer log without checking **every middle character**, or rely strictly on saved address books and verified ENS records.

## Compromised Social Accounts

Verify major claims independently on official documentation domains and governance portals rather than acting hastily on a single urgent X post.`,
  },
  {
    id: 'art-token-unlocks-supply-dynamics',
    title: 'Token Unlocks & Supply Dynamics: Modeling Cliff Dilution & Float Shock',
    category: 'Tokenomics & Venture Research',
    summary:
      'Evaluate circulating market cap vs. FDV ratios, investor cliff unlocks vs. linear emissions, and volume absorption ahead of major unlock dates.',
    author: 'Qryntex Quantitative Desk',
    readingTimeMin: 7,
    publishedAt: '2026-12-05',
    chainTag: 'arbitrum',
    sourceUrl: 'https://defillama.com/unlocks',
    sourceName: 'DefiLlama Unlocks',
    keyTakeaways: [
      'A low circulating float paired with a massive FDV amplifies downside elasticity during early investor cliffs.',
      'Compare unlock USD value against 30-day average daily spot volume—not just percentage of total supply.',
      'Private seed/Series A unlocks often behave differently from locked DAO ecosystem grant emissions.',
      'Monitor upcoming 7d/30d schedules inside Qryntex Alpha & Unlocks before sizing positions.',
    ],
    body: `## Circulating Market Cap vs. Fully Diluted Valuation (FDV)

Headline token price alone reveals nothing about supply overhang. A token trading with only 12% circulating supply carries an FDV over eight times higher than its liquid market capitalization, meaning 88% of tokens remain scheduled for future issuance.

## Quantitative Impact Framework

1. **Float Shock Ratio:** Divide newly unlocked tokens by *current circulating float* rather than total supply.
2. **Volume Absorption Days:** Compare unlock USD value against daily spot volume across CEXs and DEXs.
3. **Recipient Cohort:** Private venture tranches entering after 12-month cliffs often hedge or distribute differently from long-horizon ecosystem grants.`,
  },
  {
    id: 'art-institutional-capital-flows',
    title: 'Venture Capital Intelligence: Reading Seed, Series A Valuations & Non-Dilutive Grants',
    category: 'Tokenomics & Venture Research',
    summary:
      'Decode what venture fundraising stages, undisclosed strategic rounds, and retroactive grants signal about builder runway and future token supply.',
    author: 'Qryntex Venture Research',
    readingTimeMin: 6,
    publishedAt: '2026-12-07',
    chainTag: 'all',
    sourceUrl: 'https://www.rootdata.com',
    sourceName: 'RootData',
    keyTakeaways: [
      'Separate equity/SAFT venture rounds—which carry future investor unlock obligations—from non-dilutive ecosystem grants.',
      'Check whether round valuations or amounts are officially disclosed versus "Undisclosed" strategic placements.',
      'Lead investor reputation matters less than verified on-chain product usage, retention, and organic fee revenue.',
      'Cross-reference VC raises against Qryntex Project Profiles and Token Unlocks.',
    ],
    body: `## Following Capital Flows With Evidence Rigor

Venture fundraising headlines are widely watched across Web3—and frequently misinterpreted. A $50M Series A indicates strong engineering runway, yet it also represents future token or equity distribution overhang.

## Evidence-First Fundraising Due Diligence

- **Verify Disclosure:** Treat unconfirmed rumors carefully; Qryntex explicitly marks unannounced figures as *Undisclosed* rather than inventing estimates.
- **Stage Context:** Pre-Seed/Seed funds initial R&D; Series A/B scales security audits, compliance, and institutional integrations.
- **Non-Dilutive Grants:** Programs like Ethereum ESP, Optimism Retro Funding, and Arbitrum DAO fund open-source infrastructure without investor SAFT overhang.`,
  },
  {
    id: 'art-tokenomics-value-accrual',
    title: 'Protocol Value Accrual Models: Fee Switches, ve-Tokenomics & Buyback Burns',
    category: 'Tokenomics & Venture Research',
    summary:
      'Analyze how modern governance tokens capture protocol revenue through fee sharing, vote-escrow locks (ve), and programmatic buybacks.',
    author: 'Qryntex Venture Research',
    readingTimeMin: 7,
    publishedAt: '2026-12-08',
    chainTag: 'all',
    sourceUrl: 'https://defillama.com/fees',
    sourceName: 'DefiLlama Fees',
    keyTakeaways: [
      'Governance-only tokens without fee accrual or buybacks often trade purely on narrative momentum.',
      'Vote-escrow models (Curve veCRV, Aerodrome veAERO) route 100% of swap fees and bribes to time-locked stakers.',
      'Compare Protocol Fees vs. Protocol Revenue in DefiLlama to distinguish LP payouts from treasury/tokenholder capture.',
      'Inspect revenue sustainability relative to token inflation emissions.',
    ],
    body: `## From Pure Governance Memes to Cash-Flow Tokens

Many 2020-era DeFi tokens served purely as signaling votes while LPs and treasuries captured all economic fees. Increasingly, institutional investors scrutinize **real protocol revenue** and verifiable value accrual.

## Four Accrual Archetypes

1. **Direct Staker Fee Distribution:** Protocols like GMX and Hyperliquid/Aerodrome route trading fees directly to stakers or lockers.
2. **Programmatic Buybacks:** Using net protocol revenue to retire circulating supply from open markets.
3. **Collateral / Gas Utility:** Native L1/L2 tokens required for blockspace settlement and validator staking.
4. **Governance & Treasury Control:** Pure DAO voting power over protocol upgrades and treasury reserves.`,
  },
  {
    id: 'art-ai-agents-in-defi',
    title: 'AI Agents in DeFi: Intent Solvers, Scoped Session Keys & Non-Custodial Guardrails',
    category: 'AI + Web3 Convergence',
    summary:
      'Examine how deterministic intent solvers, smart accounts (ERC-4337), and AI intelligence pipelines safely separate reasoning from asset custody.',
    author: 'Qryntex AI & Infra Lab',
    readingTimeMin: 8,
    publishedAt: '2026-12-10',
    chainTag: 'all',
    sourceUrl: 'https://eips.ethereum.org/EIPS/eip-4337',
    sourceName: 'EIP-4337 Spec',
    keyTakeaways: [
      'AI models excel at compressing multi-source risk flags, liquidity depth, and cross-chain telemetry into structured briefs.',
      'Safe architecture never hands unrestricted private keys to an LLM; smart accounts enforce deterministic spend & contract bounds.',
      'Intent networks guarantee minimum execution outputs independently of off-chain reasoning.',
      'Always separate verified Facts from Estimates and subjective Interpretations in AI research outputs.',
    ],
    body: `## Why Programmable Money Fits Autonomous Software

Traditional banking APIs rely on manual identity verification and batch business hours. Public blockchains enable deterministic settlement, verifiable escrow, and programmable authorization bounds.

## Architectural Guardrails: Intelligence vs. Custody

1. **Telemetry & Reasoning Layer:** Aggregates live on-chain RPC state, GoPlus security flags, and market liquidity into structured evidence briefs.
2. **Policy Contract Layer:** ERC-4337 smart accounts enforce daily spend ceilings, approved destination contracts, and hard slippage limits—preventing prompt injection from draining funds.
3. **Human Sign-Off:** High-value actions require explicit human review and hardware signature confirmation.`,
  },
  {
    id: 'art-verifiable-ai-web3-infra',
    title: 'Verifiable AI & Evidence-Based Intelligence: Attestations, Provenance & Open Feeds',
    category: 'AI + Web3 Convergence',
    summary:
      'How open public APIs, timestamped cryptographic proofs, and strict Fact vs. Estimate separation combat AI hallucinations in financial research.',
    author: 'Qryntex AI & Infra Lab',
    readingTimeMin: 6,
    publishedAt: '2026-12-09',
    chainTag: 'all',
    sourceUrl: 'https://attest.org',
    sourceName: 'EAS Protocol',
    keyTakeaways: [
      'Financial intelligence platforms should trace every metric back to open, auditable primary sources rather than opaque scores.',
      'Separating Facts, Estimates, and Interpretations prevents LLM extrapolation from masquerading as verified truth.',
      'EIP-191 personal_sign receipts and attestation schemas create timestamped verification trails.',
      'Client-side keyless architectures minimize user tracking and centralized censorship.',
    ],
    body: `## Solving the Provenance Crisis in AI Market Commentary

As synthetic commentary floods social feeds, distinguishing verifiable on-chain reality from invented statistics has become critical for serious analysts.

## Evidence-Based Architecture Principles

- **Source Transparency:** Link every claim directly to CoinGecko, DefiLlama, GoPlus, Blockscout, RootData, or official project docs.
- **Honest Uncertainty:** Display *Undisclosed* or *Data Unavailable* explicitly when public endpoints omit figures or experience downtime.
- **Structured AI Briefs:** Divide outputs rigorously into **Facts** (raw observed data), **Estimates** (clearly labeled derivations), and **Interpretations** (risk/impact synthesis).`,
  },
  {
    id: 'art-decentralized-compute-ai-depin',
    title: 'Decentralized AI Compute, Data Rollups & DePIN Economics',
    category: 'AI + Web3 Convergence',
    summary:
      'Analyze the infrastructure stack connecting GPU compute markets, verifiable inference, and crowdsourced AI training datasets on-chain.',
    author: 'Qryntex AI & Infra Lab',
    readingTimeMin: 7,
    publishedAt: '2026-12-06',
    chainTag: 'solana',
    sourceUrl: 'https://docs.grass.io',
    sourceName: 'DePIN & AI Research',
    keyTakeaways: [
      'Decentralized AI projects span three distinct layers: compute marketplaces, verifiable training data (DePIN), and agent coordination.',
      'Verify genuine external customer demand (burn/usage revenue) rather than solely token emission subsidies.',
      'Data provenance rollups timestamp scraped multimodal datasets cryptographically on-chain.',
      'Evaluate token emissions vs. hardware operator payback periods carefully.',
    ],
    body: `## Beyond Narrative Hype in Crypto x AI

Evaluating AI + Web3 infrastructure requires separating genuine utility from buzzwords. Analysts examine three tangible layers:

1. **Compute & Inference Networks:** Coordinating distributed GPUs for open-weight model fine-tuning and inference.
2. **Data Provenance & DePIN:** Incentivizing edge nodes to collect and verify structured training datasets with cryptographic attribution.
3. **Agent Payments & Identity:** Enabling software agents to pay micro-fees for API access and data retrieval programmatically.`,
  },
  {
    id: 'art-onchain-macro-future-finance',
    title: 'Onchain Macro & Sovereign Liquidity: Stablecoins, Tokenized Treasuries & Future Finance',
    category: 'Macro & Finance',
    summary:
      'Analyze how $200B+ in programmable dollar stablecoins and tokenized U.S. Treasuries connect global macro liquidity with public blockchains.',
    author: 'Qryntex Macro & Future Finance Desk',
    readingTimeMin: 8,
    publishedAt: '2026-12-10',
    chainTag: 'ethereum',
    sourceUrl: 'https://defillama.com/stablecoins',
    sourceName: 'DefiLlama Stablecoins',
    keyTakeaways: [
      'Stablecoins serve as 24/7 programmable dollar settlement rails across global fintech and DeFi markets.',
      'Tokenized RWAs (BUIDL, USDY, OUSG) bring sovereign money-market yields natively on-chain.',
      'Aggregate stablecoin supply growth and BTC dominance act as key liquidity barometers across cycles.',
      'Low-fee L2 networks and high-throughput L1s enable institutional and cross-border settlement at scale.',
    ],
    body: `## From Speculative Sandbox to Global Settlement Rails

Digital asset markets have evolved into programmable financial infrastructure: 24/7 dollar settlement, tokenized money-market funds, and institutional custody integrated with public blockchains.

## Reading On-Chain Macro Liquidity

- **Aggregate Stablecoin Supply:** Sustained net minting signals fresh fiat capital entering on-chain rails; contractions indicate capital returning off-chain.
- **Tokenized U.S. Treasuries (RWAs):** Allow treasuries and DAOs to earn sovereign yields directly on-chain while maintaining auditability.
- **BTC Dominance & Sentiment:** Tracks defensive institutional allocation versus high-beta ecosystem risk rotation.`,
  },
  {
    id: 'art-etf-flows-global-liquidity',
    title: 'Spot Crypto ETFs, Global M2 Liquidity & Cross-Asset Correlation Regimes',
    category: 'Macro & Finance',
    summary:
      'Examine how U.S. & global spot ETFs, central bank interest rate expectations, and dollar strength drive digital asset liquidity cycles.',
    author: 'Qryntex Macro & Future Finance Desk',
    readingTimeMin: 7,
    publishedAt: '2026-12-08',
    chainTag: 'all',
    sourceUrl: 'https://www.coingecko.com',
    sourceName: 'Macro Market Research',
    keyTakeaways: [
      'Spot Bitcoin and Ethereum ETFs integrate digital assets directly into pension, RIA, and institutional wealth portfolios.',
      'Crypto risk assets historically exhibit sensitivity to real interest rates, global M2 expansion, and US Dollar (DXY) cycles.',
      'Monitor Fear & Greed extremes alongside perpetual funding rates to spot crowded leverage.',
      'Macro liquidity shifts frequently lead altcoin and DeFi TVL rotations by several weeks.',
    ],
    body: `## Institutional Plumbing Meets Global Macro

With spot crypto ETFs operating inside traditional brokerage rails, capital flows respond directly to Federal Reserve policy expectations, Treasury yields, and global liquidity conditions.

## Multi-Signal Macro Dashboard Framework

1. **Dollar & Rates Backdrop:** Easing real yields generally expand risk-asset liquidity budgets.
2. **BTC Dominance vs. Altcoin Breadth:** Early bull expansions frequently concentrate in BTC/ETF flows before rotating into L1/L2 ecosystems.
3. **Stablecoin Minting Velocity:** Confirms whether spot rallies are backed by fresh on-chain dollar inflows or purely derivatives leverage.`,
  },
  {
    id: 'art-rwa-tokenization-legal-infra',
    title: 'Real-World Assets (RWA): Legal Wrappers, Proof of Reserve & On-Chain Treasuries',
    category: 'Macro & Finance',
    summary:
      'Understand the legal SPV structures, custodian attestations, and compliance rails behind tokenized U.S. Treasuries and private credit.',
    author: 'Qryntex Macro & Future Finance Desk',
    readingTimeMin: 7,
    publishedAt: '2026-12-09',
    chainTag: 'ethereum',
    sourceUrl: 'https://ondo.finance',
    sourceName: 'RWA Architecture Guide',
    keyTakeaways: [
      'Every tokenized RWA depends on both on-chain smart contracts and off-chain bankruptcy-remote legal wrappers (SPVs/Trusts).',
      'Verify custodian banks, third-party audit cadence, and redemption settlement timelines (T+0 vs T+1 banking hours).',
      'Permissioned tokens (BUIDL, OUSG) enforce KYC allowlists; permissionless yield notes (USDY) restrict jurisdictional eligibility.',
      'Explore live institutional RWA TVL benchmarks inside Qryntex’s DeFi Explorer.',
    ],
    body: `## Bridging Off-Chain Collateral Into Programmable DeFi

Tokenized Real-World Assets represent one of the fastest-growing bridges between traditional finance and public blockchains. Unlike pure crypto-native collateral, RWAs rely on legal enforceability in real-world courts.

## RWA Due Diligence Pillars

1. **Legal Structure:** Is the token backed by a bankruptcy-remote SPV holding short-duration T-bills or direct fund shares?
2. **Custody & Attestations:** Which regulated custodian holds the underlying securities, and how frequently are Chainlink Proof-of-Reserve or CPA attestations published?
3. **Liquidity & Redemptions:** Can holders redeem into USDC 24/7 via instant liquidity pools or strictly during Fedwire settlement windows?`,
  },
];
