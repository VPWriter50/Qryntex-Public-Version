/**
 * Automated Unit Tests — Central Provider Registry
 * Verifies registration, duplicate IDs, access classification, enable/disable overrides,
 * cache & timeout metadata, config validation, network errors, missing data, and timeouts.
 */
import assert from 'node:assert/strict';
import {
  classifyProviderError,
  deduplicateProviders,
  getProviderRegistrySummary,
  inferAccessTier,
  isProviderEnabled,
  listRegisteredProviders,
  resetProviderOverrides,
  setProviderEnabled,
  validateProviderConfig,
  type ProviderPolicy,
} from './providerRegistry';

// Provide minimal in-memory localStorage mock for Node test execution
const memStore = new Map<string, string>();
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: {
    localStorage: {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v);
      },
      removeItem: (k: string) => {
        memStore.delete(k);
      },
    },
  },
});

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('1. Registers 76 total providers (67 canonical + 9 protocol adapters)', () => {
  const list = listRegisteredProviders();
  const summary = getProviderRegistrySummary();
  assert.equal(summary.canonicalSources, 67);
  assert.equal(summary.protocolAdapters, 9);
  assert.equal(summary.totalRegistered, 76);
  assert.equal(list.length, 76);
});

test('2. Contains zero duplicate provider identifiers', () => {
  const list = listRegisteredProviders();
  const { unique, duplicateIds } = deduplicateProviders(list);
  assert.deepEqual(duplicateIds, []);
  assert.equal(unique.length, list.length);
});

test('3. deduplicateProviders catches injected duplicates', () => {
  const sample: ProviderPolicy[] = [
    {
      id: 'dup-1',
      name: 'Alpha',
      category: 'Test',
      domain: 'a.example',
      endpointUrl: 'https://a.example/api',
      accessTier: 'live_api',
      timeoutMs: 10000,
      cacheTtlMs: 60000,
      enabled: true,
      lastSessionStatus: 'standby',
      lastFetched: null,
    },
    {
      id: 'dup-1',
      name: 'Alpha Duplicate',
      category: 'Test',
      domain: 'a.example',
      endpointUrl: 'https://a.example/api',
      accessTier: 'live_api',
      timeoutMs: 10000,
      cacheTtlMs: 60000,
      enabled: true,
      lastSessionStatus: 'standby',
      lastFetched: null,
    },
  ];
  const { unique, duplicateIds } = deduplicateProviders(sample);
  assert.equal(unique.length, 1);
  assert.deepEqual(duplicateIds, ['dup-1']);
});

test('4. Accurate access classifications for key sources', () => {
  const list = listRegisteredProviders();
  const byId = new Map(list.map((p) => [p.id, p]));
  assert.equal(byId.get('src-base-network')?.accessTier, 'live_api');
  assert.equal(byId.get('src-snapshot')?.accessTier, 'live_api');
  assert.equal(byId.get('src-clanker-base')?.accessTier, 'live_api');
  assert.equal(byId.get('src-rootdata')?.accessTier, 'reference_only');
  assert.equal(byId.get('src-freecryptoapi')?.accessTier, 'requires_key_omitted');
  assert.equal(byId.get('src-coindesk')?.accessTier, 'rss_proxy');
  assert.equal(byId.get('src-qryntex-original')?.accessTier, 'static_curated');
  assert.equal(
    inferAccessTier({
      id: 'custom-local',
      name: 'Local',
      category: 'Test',
      domain: 'local',
      endpointUrl: 'local://desk',
      url: 'https://example.com',
      description: 'Local',
    }),
    'static_curated'
  );
});

test('5. All registered providers pass timeout, cache, and URL config validation', () => {
  const list = listRegisteredProviders();
  for (const p of list) {
    const check = validateProviderConfig(p);
    assert.equal(check.valid, true, `${p.id} invalid: ${check.errors.join(', ')}`);
  }
});

test('6. Protocol adapter URLs match verified live endpoints', () => {
  const byId = new Map(listRegisteredProviders().map((p) => [p.id, p]));
  assert.equal(byId.get('adapter-aave')?.endpointUrl, 'https://api.v3.aave.com/graphql');
  assert.equal(byId.get('adapter-morpho')?.endpointUrl, 'https://api.morpho.org/v0/blue/markets');
  assert.equal(byId.get('adapter-pendle')?.endpointUrl, 'https://api-v2.pendle.finance/core/v2/markets/all');
  assert.equal(byId.get('adapter-jupiter')?.endpointUrl, 'https://lite-api.jup.ag/tokens/v2/toporganicscore/24h?limit=5');
});

test('7. Enable/disable overrides persist and reset cleanly', () => {
  resetProviderOverrides();
  assert.equal(isProviderEnabled('src-coingecko'), true);
  assert.equal(isProviderEnabled('src-freecryptoapi'), false);

  setProviderEnabled('src-coingecko', false);
  assert.equal(isProviderEnabled('src-coingecko'), false);

  setProviderEnabled('src-coingecko', true);
  assert.equal(isProviderEnabled('src-coingecko'), true);

  resetProviderOverrides();
  assert.equal(isProviderEnabled('src-freecryptoapi'), false);
});

test('8. Invalid provider configs are rejected cleanly', () => {
  const bad = validateProviderConfig({
    id: 'bad id with spaces!',
    name: '',
    endpointUrl: 'http://insecure.example/feed',
    timeoutMs: -5,
    cacheTtlMs: 9999999999,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 4);
});

test('9. Error classification distinguishes timeout, rate limit, blocked, missing data, and network failure', () => {
  const timeoutErr = Object.assign(new Error('Request aborted'), { name: 'TimeoutError' });
  assert.deepEqual(classifyProviderError(timeoutErr, true), {
    status: 'cached',
    code: 'TIMEOUT',
    staleServed: true,
  });
  assert.deepEqual(classifyProviderError(new Error('HTTP 429 rate limit'), false), {
    status: 'unavailable',
    code: 'RATE_LIMITED',
    staleServed: false,
  });
  assert.deepEqual(classifyProviderError(new Error('HTTP 403 forbidden'), true), {
    status: 'cached',
    code: 'BLOCKED',
    staleServed: true,
  });
  assert.deepEqual(classifyProviderError(new Error('empty payload'), false), {
    status: 'unavailable',
    code: 'MISSING_DATA',
    staleServed: false,
  });
  assert.deepEqual(classifyProviderError(new Error('ECONNRESET'), false), {
    status: 'unavailable',
    code: 'NETWORK_ERROR',
    staleServed: false,
  });
});

console.log(`Passed ${passed}/9 provider registry unit tests.`);
