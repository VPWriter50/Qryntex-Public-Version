# Qryntex Network — experimental testnet

**Status: design and local-development preparation only. No Qryntex rollup has been deployed.**

This workspace is separate from the existing Qryntex AI Studio pilot. It does not modify the Phase 2.5 source ZIP or production configuration.

## Selected direction
- Target: Ethereum-compatible OP Stack L2.
- Initial development: local EVM development chain, then Ethereum Sepolia contract tests.
- Later milestone: independently operated OP Stack rollup testnet settling to Sepolia.
- Token plan: QRYNT ERC-20 test asset first; native gas-token configuration only after the selected OP Stack release and deployment mode are verified.
- Purpose: non-commercial protocol and fintech integration testing. Test assets have no promised or intended monetary value.

## Important architecture boundary
A token contract on Sepolia is not an independent Qryntex L2. A local Hardhat/Anvil chain is not a public testnet. A rollup is only considered deployed after its sequencer, execution client, batcher, proposer, settlement contracts, RPC and explorer are independently verified.

Google AI Studio is the application-development environment. It is not a validator/sequencer host and must not contain private keys or signing secrets in client code.

## Stages
1. Repository foundation and isolated feature branch.
2. Local contract compilation and tests.
3. Deploy QRYNT test token to Ethereum Sepolia only after explicit environment setup and wallet confirmation.
4. Design and deploy OP Stack rollup testnet with persistent infrastructure.
5. Integrate verified chain RPC and explorer into Qryntex fintech applications.

## Required before public L2 deployment
- Pin a supported OP Stack release and follow its official deployment guide.
- Select Sepolia settlement contracts and data availability configuration.
- Provision persistent sequencer, execution, batcher and proposer services.
- Configure monitoring, backups, rate limits, RPC access and recovery.
- Independently verify chain ID, genesis, block production, L1 batch posting, deposits and withdrawals.
- Publish an explicit non-commercial testnet disclaimer.

## Security
Never commit .env files, mnemonic phrases, private keys, service-account credentials or RPC secrets. Do not use real funds. Do not represent test tokens as investments, deposits, balances or redeemable assets.
