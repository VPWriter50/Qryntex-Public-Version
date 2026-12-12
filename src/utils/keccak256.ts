// Pure TypeScript Keccak-256 (Ethereum / EIP-55) implementation — zero dependencies

const MASK_64 = (1n << 64n) - 1n;

const ROUND_CONSTANTS: readonly bigint[] = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

const RHO_OFFSETS = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
] as const;

function rotl64(x: bigint, n: number): bigint {
  if (n === 0) return x;
  const shift = BigInt(n);
  return ((x << shift) | (x >> (64n - shift))) & MASK_64;
}

function keccakF1600(state: bigint[]): void {
  const c = new Array<bigint>(5).fill(0n);
  const d = new Array<bigint>(5).fill(0n);
  const b = new Array<bigint>(25).fill(0n);

  for (let round = 0; round < 24; round++) {
    // Theta
    for (let x = 0; x < 5; x++) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      d[x] = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
    }
    for (let i = 0; i < 25; i++) {
      state[i] = (state[i] ^ d[i % 5]) & MASK_64;
    }

    // Rho and Pi
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        const idx = x + 5 * y;
        const newX = y;
        const newY = (2 * x + 3 * y) % 5;
        b[newX + 5 * newY] = rotl64(state[idx], RHO_OFFSETS[idx]);
      }
    }

    // Chi
    for (let y = 0; y < 5; y++) {
      const y5 = 5 * y;
      for (let x = 0; x < 5; x++) {
        state[x + y5] =
          (b[x + y5] ^ ((~b[((x + 1) % 5) + y5] & MASK_64) & b[((x + 2) % 5) + y5])) & MASK_64;
      }
    }

    // Iota
    state[0] = (state[0] ^ ROUND_CONSTANTS[round]) & MASK_64;
  }
}

export function keccak256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const rateBytes = 136; // (1600 - 2*256)/8
  const paddedLen = Math.ceil((bytes.length + 1) / rateBytes) * rateBytes;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] ^= 0x01; // Original Keccak-256 domain padding
  padded[paddedLen - 1] ^= 0x80;

  const state = new Array<bigint>(25).fill(0n);

  for (let offset = 0; offset < paddedLen; offset += rateBytes) {
    for (let lane = 0; lane < 17; lane++) {
      let val = 0n;
      const base = offset + lane * 8;
      for (let b = 0; b < 8; b++) {
        val |= BigInt(padded[base + b]) << BigInt(b * 8);
      }
      state[lane] = (state[lane] ^ val) & MASK_64;
    }
    keccakF1600(state);
  }

  let out = '';
  for (let lane = 0; lane < 4; lane++) {
    const val = state[lane];
    for (let b = 0; b < 8; b++) {
      const byte = Number((val >> BigInt(b * 8)) & 0xffn);
      out += byte.toString(16).padStart(2, '0');
    }
  }
  return out;
}

export function isHexEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
}

export function toChecksumAddress(address: string): string | null {
  const trimmed = address.trim();
  if (!isHexEvmAddress(trimmed)) return null;
  const lower = trimmed.slice(2).toLowerCase();
  const hash = keccak256Hex(lower);
  let checksum = '0x';
  for (let i = 0; i < 40; i++) {
    const ch = lower[i];
    checksum += parseInt(hash[i], 16) >= 8 ? ch.toUpperCase() : ch;
  }
  return checksum;
}

export function inspectEvmAddress(address: string): {
  isValidSyntax: boolean;
  isAllLowerOrUpper: boolean;
  isChecksumValid: boolean;
  checksummed: string | null;
} {
  const trimmed = address.trim();
  const isValidSyntax = isHexEvmAddress(trimmed);
  if (!isValidSyntax) {
    return {
      isValidSyntax: false,
      isAllLowerOrUpper: false,
      isChecksumValid: false,
      checksummed: null,
    };
  }
  const body = trimmed.slice(2);
  const isAllLowerOrUpper = body === body.toLowerCase() || body === body.toUpperCase();
  const checksummed = toChecksumAddress(trimmed);
  const isChecksumValid = checksummed === trimmed;
  return {
    isValidSyntax: true,
    isAllLowerOrUpper,
    isChecksumValid,
    checksummed,
  };
}
