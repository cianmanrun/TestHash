// Proof of work shared by the browser, the command-line miner and the tests.
// proof = SHA256(SHA256(challenge[32] || miner[32] || nonce_le[8])), good when it starts with `bits` zero bits
export const K = new Int32Array(64), IV = new Int32Array(8);
const W = new Int32Array(64);
{ // First 32 fraction bits of the cube and square roots of the first primes.
  const root = (n, k) => { let lo = 0n, hi = 1n << 40n; const x = BigInt(n) << BigInt(32 * k); while (hi - lo > 1n) { const m = (lo + hi) >> 1n; if (m ** BigInt(k) <= x) lo = m; else hi = m; } return Number(lo & 0xffffffffn); };
  for (let n = 2, i = 0; i < 64; n++) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false; if (prime) { if (i < 8) IV[i] = root(n, 2); K[i++] = root(n, 3); } }
}
function compress(s, out) {
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15], y = W[i - 2];
    W[i] = (W[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + W[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
  }
  let a = s[0], b = s[1], c = s[2], d = s[3], e = s[4], f = s[5], g = s[6], h = s[7];
  for (let i = 0; i < 64; i++) {
    const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
    const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  out[0] = (s[0] + a) | 0; out[1] = (s[1] + b) | 0; out[2] = (s[2] + c) | 0; out[3] = (s[3] + d) | 0;
  out[4] = (s[4] + e) | 0; out[5] = (s[5] + f) | 0; out[6] = (s[6] + g) | 0; out[7] = (s[7] + h) | 0;
}
const bswap = (x) => ((x << 24) | ((x & 0xff00) << 8) | ((x >>> 8) & 0xff00) | (x >>> 24)) | 0;

/** SHA-256 state after the 64 bytes that stay the same (challenge and miner address). */
export function midstate(challenge, miner) {
  const v = new DataView(new ArrayBuffer(64)), out = new Int32Array(8);
  for (let i = 0; i < 32; i++) { v.setUint8(i, challenge[i]); v.setUint8(32 + i, miner[i]); }
  for (let i = 0; i < 16; i++) W[i] = v.getInt32(i * 4);
  compress(IV, out);
  return out;
}
const h1 = new Int32Array(8), h2 = new Int32Array(8);
function hashNonce(mid, lo, hi) {
  W.fill(0, 3, 15); W[0] = bswap(lo); W[1] = bswap(hi); W[2] = 0x80000000 | 0; W[15] = 576;
  compress(mid, h1);
  W.set(h1); W.fill(0, 9, 15); W[8] = 0x80000000 | 0; W[15] = 256;
  compress(IV, h2);
}
export function proofHash(challenge, miner, nonce) {
  const n = BigInt(nonce);
  hashNonce(midstate(challenge, miner), Number(n & 0xffffffffn) | 0, Number(n >> 32n) | 0);
  const v = new DataView(new ArrayBuffer(32));
  for (let i = 0; i < 8; i++) v.setInt32(i * 4, h2[i]);
  return new Uint8Array(v.buffer);
}
export const zeroBits = (h) => { const a = Math.clz32((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]); return a < 32 ? a : 32 + Math.clz32((h[4] << 24) | (h[5] << 16) | (h[6] << 8) | h[7]); };

/** Slow but works everywhere. Tries `count` nonces from (hi, lo): how many come before the first good one, or -1. */
export function scan(mid, hi, lo, count, bits) {
  for (let i = 0; i < count; i++) {
    hashNonce(mid, (lo + i) | 0, hi);
    if (Math.clz32(h2[0]) >= Math.min(bits, 32) && (bits <= 32 || Math.clz32(h2[1]) >= bits - 32)) return i;
  }
  return -1;
}
/** The fast version, four nonces at a time. Null where it is not supported. */
export async function fastScan(bytes) {
  try {
    const { instance: { exports: x } } = await WebAssembly.instantiate(bytes), at = new Int32Array(x.memory.buffer, x.mid(), 8);
    return (mid, hi, lo, count, bits) => { at.set(mid); return x.scan(hi, lo, count, bits); };
  } catch { return null; }
}
