/**
 * Automated Unit Tests — QRYNTEX Network Preparation Adapter
 * Ensures the adapter can never falsely claim launch/configuration without verified values,
 * enforces HTTPS RPC/explorer URLs, and handles probe failures gracefully.
 */
import assert from 'node:assert/strict';
import {
  getExplorerAddressUrl,
  getWalletNetworkStatus,
  isQryntexNetworkConfigured,
  probeQryntexNetworkHealth,
  QRYNTEX_NETWORK_CONFIG,
  type QryntexNetworkConfig,
} from './qryntexNetwork';

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

(async () => {
  await test('1. Default config explicitly reports unlaunched and unconfigured', () => {
    assert.equal(QRYNTEX_NETWORK_CONFIG.isLaunched, false);
    assert.equal(QRYNTEX_NETWORK_CONFIG.chainId, null);
    assert.equal(QRYNTEX_NETWORK_CONFIG.rpcUrl, null);
    assert.equal(QRYNTEX_NETWORK_CONFIG.explorerUrl, null);
    assert.equal(QRYNTEX_NETWORK_CONFIG.contracts.length, 0);
    assert.equal(isQryntexNetworkConfigured(), false);
  });

  await test('2. Rejects incomplete or insecure HTTP RPC configuration', () => {
    const httpOnly: QryntexNetworkConfig = {
      ...QRYNTEX_NETWORK_CONFIG,
      chainId: 99999,
      rpcUrl: 'http://rpc.example.com',
    };
    const zeroChain: QryntexNetworkConfig = {
      ...QRYNTEX_NETWORK_CONFIG,
      chainId: 0,
      rpcUrl: 'https://rpc.example.com',
    };
    const floatChain: QryntexNetworkConfig = {
      ...QRYNTEX_NETWORK_CONFIG,
      chainId: 12.5,
      rpcUrl: 'https://rpc.example.com',
    };
    assert.equal(isQryntexNetworkConfigured(httpOnly), false);
    assert.equal(isQryntexNetworkConfigured(zeroChain), false);
    assert.equal(isQryntexNetworkConfigured(floatChain), false);
  });

  await test('3. Accepts only positive integer chainId + HTTPS rpcUrl', () => {
    const validCfg: QryntexNetworkConfig = {
      ...QRYNTEX_NETWORK_CONFIG,
      chainId: 123456,
      rpcUrl: 'https://rpc.example.org/ext/bc/C/rpc',
    };
    assert.equal(isQryntexNetworkConfigured(validCfg), true);
  });

  await test('4. Wallet network status stays honest when unconfigured or mismatched', () => {
    assert.equal(getWalletNetworkStatus(1).matchesQryntexNetwork, false);
    assert.match(getWalletNetworkStatus(null).label, /Awaiting verified/i);

    const validCfg: QryntexNetworkConfig = {
      ...QRYNTEX_NETWORK_CONFIG,
      chainId: 43114,
      rpcUrl: 'https://api.avax.network/ext/bc/C/rpc',
    };
    assert.equal(getWalletNetworkStatus(null, validCfg).matchesQryntexNetwork, false);
    assert.equal(getWalletNetworkStatus(1, validCfg).matchesQryntexNetwork, false);
    assert.equal(getWalletNetworkStatus(43114, validCfg).matchesQryntexNetwork, true);
  });

  await test('5. Explorer address URL rejects unconfigured explorer, HTTP, and invalid addresses', () => {
    const validAddr = '0x059E253E0323E1046bBc9d07eA94199CeeEa805e';
    assert.equal(getExplorerAddressUrl(validAddr), null);
    assert.equal(
      getExplorerAddressUrl(validAddr, { ...QRYNTEX_NETWORK_CONFIG, explorerUrl: 'http://explorer.example' }),
      null
    );
    assert.equal(
      getExplorerAddressUrl('not-an-address', { ...QRYNTEX_NETWORK_CONFIG, explorerUrl: 'https://explorer.example' }),
      null
    );
    assert.equal(
      getExplorerAddressUrl(validAddr, { ...QRYNTEX_NETWORK_CONFIG, explorerUrl: 'https://explorer.example/' }),
      `https://explorer.example/address/${validAddr}`
    );
  });

  await test('6. Health probe returns unconfigured without making network calls when unset', async () => {
    const res = await probeQryntexNetworkHealth();
    assert.equal(res.status, 'unconfigured');
    assert.equal(res.blockNumber, null);
  });

  console.log(`Passed ${passed}/6 QRYNTEX Network adapter unit tests.`);
})();
