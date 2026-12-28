#!/usr/bin/env node
// Solana Testnet Miner for the command line. https://solanatestnetminer.tech
// Usage: node miner.mjs <your Solana address> [--threads <number>]
//
// One file, nothing to install but Node.js 20 or newer. It looks for proofs with the processor and sends them to the test
// network. It talks only to the site and to the node that the site names. It makes a key of its own for test SOL and keeps
// it in the folder .solana-testnet-miner in your home folder. It never asks for a private key or a seed phrase.
import { createHash, createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, workerData } from 'node:worker_threads';

// ---- web/layout.js
const layout = (() => {
// The program's account and instructions, for the page, the command-line miner and the keeper alike.
// Works with bytes only; the classes of web3.js are passed in, because the page gets them another way than Node.
const LEN = 176, MAGIC = [84, 77, 118, 49], MIN_BITS = 16, MAX_BITS = 48; // "TMv1"
const HASHES = 'SysvarS1otHashes111111111111111111111111111';

const minerAddress = (miner, program, PublicKey) => PublicKey.findProgramAddressSync([new TextEncoder().encode('miner'), miner.toBytes()], program)[0];
function parseMiner(d, PublicKey) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d.length !== LEN || MAGIC.some((b, i) => d[i] !== b)) throw new Error('not a miner account');
  return {
    bits: d[4], payout: new PublicKey(d.slice(8, 40)).toBase58(), challenge: d.slice(40, 72), proofs: Number(v.getBigUint64(72, true)),
    rounds: Array.from({ length: 6 }, (_, i) => 80 + 16 * i).map((o) => ({ round: v.getUint32(o, true), proofs: v.getUint32(o + 4, true), score: v.getBigUint64(o + 8, true) })).filter((r) => r.round),
  };
}
const keys = (W, program, miner, writable) => [[miner, true, writable], [minerAddress(miner, program, W.PublicKey), false, true], [new W.PublicKey(HASHES), false, false]].map(([pubkey, isSigner, isWritable]) => ({ pubkey, isSigner, isWritable }));
const ix = (W, program, list, ...data) => new W.TransactionInstruction({ programId: program, keys: list, data: Uint8Array.from(data.flat()) });
const registerIx = (W, program, miner, bits, payout) => ix(W, program, [...keys(W, program, miner, true), { pubkey: W.SystemProgram.programId, isSigner: false, isWritable: false }], 0, bits, [...payout.toBytes()]);
const proofIx = (W, program, miner, nextBits, nonce) => ix(W, program, keys(W, program, miner, false), 1, nextBits, Array.from({ length: 8 }, (_, i) => Number((BigInt(nonce) >> BigInt(8 * i)) & 255n)));
/** Takes a new challenge without a proof, to change how hard the next one is. */
const retuneIx = (W, program, miner, nextBits) => ix(W, program, keys(W, program, miner, false), 2, nextBits);
return { LEN, MAGIC, MAX_BITS, MIN_BITS, minerAddress, parseMiner, proofIx, registerIx, retuneIx };
})();

// ---- web/pow.js
const pow = (() => {
// Proof of work shared by the browser, the command-line miner and the tests.
// proof = SHA256(SHA256(challenge[32] || miner[32] || nonce_le[8])), good when it starts with `bits` zero bits
const K = new Int32Array(64), IV = new Int32Array(8);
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
function midstate(challenge, miner) {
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
function proofHash(challenge, miner, nonce) {
  const n = BigInt(nonce);
  hashNonce(midstate(challenge, miner), Number(n & 0xffffffffn) | 0, Number(n >> 32n) | 0);
  const v = new DataView(new ArrayBuffer(32));
  for (let i = 0; i < 8; i++) v.setInt32(i * 4, h2[i]);
  return new Uint8Array(v.buffer);
}
const zeroBits = (h) => { const a = Math.clz32((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]); return a < 32 ? a : 32 + Math.clz32((h[4] << 24) | (h[5] << 16) | (h[6] << 8) | h[7]); };

/** Slow but works everywhere. Tries `count` nonces from (hi, lo): how many come before the first good one, or -1. */
function scan(mid, hi, lo, count, bits) {
  for (let i = 0; i < count; i++) {
    hashNonce(mid, (lo + i) | 0, hi);
    if (Math.clz32(h2[0]) >= Math.min(bits, 32) && (bits <= 32 || Math.clz32(h2[1]) >= bits - 32)) return i;
  }
  return -1;
}
/** The fast version, four nonces at a time. Null where it is not supported. */
async function fastScan(bytes) {
  try {
    const { instance: { exports: x } } = await WebAssembly.instantiate(bytes), at = new Int32Array(x.memory.buffer, x.mid(), 8);
    return (mid, hi, lo, count, bits) => { at.set(mid); return x.scan(hi, lo, count, bits); };
  } catch { return null; }
}
return { IV, K, fastScan, midstate, proofHash, scan, zeroBits };
})();

// ---- web/miner.js
const mining = (() => {
// One miner: registers its testnet key, lets the workers search, and sends every proof to testnet by itself.
// Used by the page and by miner/cli.mjs. `W` holds the classes of web3.js, `workers` are started by the caller.
const { MAX_BITS, minerAddress, parseMiner, proofIx, registerIx, retuneIx } = layout;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TARGET_SECONDS = 30; // about this long for one proof
const LOST = 'not taken in time', LIFE = 150; // blocks
/** How hard a proof should be for this many hashes a second. */
const bitsFor = (rate, seconds = TARGET_SECONDS) => Math.max(18, Math.min(MAX_BITS, Math.round(Math.log2(Math.max(rate, 1) * seconds))));

class Miner {
  constructor({ W, conn, program, key, payout, workers, on = () => {}, target = TARGET_SECONDS }) {
    Object.assign(this, { W, conn, program, key, payout, workers, on, target, address: minerAddress(key.publicKey, program, W.PublicKey), running: false, job: 0, hashes: 0, rate: 0, sent: 0, times: [] });
  }
  async read() { const a = await this.conn.getAccountInfo(this.address, 'confirmed'); return a && parseMiner(a.data, this.W.PublicKey); }

  async stamp() { return (this.hash = { ...(await this.conn.getLatestBlockhash('confirmed')), at: Date.now() }); }
  /**
   * Sends one instruction and waits for it. The answer is the error code of the program, or null when it worked. A transaction is
   * good for 150 blocks after its block hash, on testnet about 30 seconds: so the hash is always a new one, and LOST is only said
   * once the transaction cannot be taken any more.
   */
  async send(ix) {
    if (!this.hash || Date.now() - this.hash.at > 5000) await this.stamp(); const last = this.hash.lastValidBlockHeight;
    // The compute limit differs from time to time only so that two transactions are never the same.
    const limit = this.W.ComputeBudgetProgram.setComputeUnitLimit({ units: 40_000 + (this.sent++ % 1000) });
    const tx = new this.W.Transaction({ feePayer: this.key.publicKey, blockhash: this.hash.blockhash, lastValidBlockHeight: last }).add(limit, ix); tx.sign(this.key);
    const raw = tx.serialize(), signature = await this.conn.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 3 });
    for (let i = 1, over = false; ; i++) {
      await sleep(i < 6 ? 300 : 800);
      const s = (await this.conn.getSignatureStatuses([signature])).value[0];
      if (s?.err) { const c = s.err.InstructionError?.[1]?.Custom; return { signature, error: c ?? JSON.stringify(s.err) }; }
      if (s && s.confirmationStatus !== 'processed') return { signature, error: null };
      if (over || i > 150) return { signature, error: LOST };
      if (i % 3 === 0) await this.conn.sendRawTransaction(raw, { skipPreflight: true }).catch(() => {});
      if (i > 12 && i % 4 === 0) over = (await this.stamp()).lastValidBlockHeight - LIFE > last; // one more look after that
    }
  }

  /** Runs until stop(). Trouble with the network never ends it, it only waits and tries again. */
  async start() {
    if (this.running) return; this.running = true; this.rate = await this.measure();
    for (let trouble = 0; this.running;) try {
      let me = await this.read();
      if (!me) {
        this.on('register');
        const r = await this.send(registerIx(this.W, this.program, this.key.publicKey, bitsFor(this.rate, this.target), this.payout));
        if (r.error !== null && r.error !== 3) throw new Error(`registering failed: ${r.error}`);
        me = await this.fresh(() => true);
      } else if (me.payout !== this.payout.toBase58()) throw Object.assign(new Error('this key already mines for another wallet'), { fatal: true });
      while (this.running) {
        const best = bitsFor(this.rate, this.target), old = me.challenge.join();
        // Far too hard or too easy, for example because the computer has changed: ask for another challenge.
        if (Math.abs(me.bits - best) > 2) { await this.send(retuneIx(this.W, this.program, this.key.publicKey, best)); me = await this.fresh((x) => x.challenge.join() !== old); continue; }
        this.on('search', { bits: me.bits });
        const nonce = await this.search(me); if (nonce === null) break; if (nonce === undefined) continue;
        this.on('found', { bits: me.bits });
        let r; // a proof that got lost on the way is still good: it is signed again, as long as the challenge is the same
        for (let i = 0; i < 5 && this.running; i++) { r = await this.send(proofIx(this.W, this.program, this.key.publicKey, bitsFor(this.rate, this.target), nonce)); if (r.error !== LOST) break; this.on('lost', r); if ((await this.fresh(() => true)).challenge.join() !== old) { r.error = null; break; } }
        if (r?.error === null) { trouble = 0; this.on('proof', { bits: me.bits, signature: r.signature }); me = await this.fresh((x) => x.challenge.join() !== old); }
        else { if (r) this.on('refused', r); me = await this.fresh(() => true); }
      }
    } catch (e) {
      this.on('trouble', { message: e.message }); if (e.fatal) { this.running = false; throw e; }
      await sleep(Math.min(30_000, 1000 * 2 ** trouble++));
    }
  }
  /** Goes on with other workers. The caller starts and ends them. */
  swap(workers) { this.workers = workers; this.times = []; this.finish?.(undefined); }
  stop() { this.running = false; for (const w of this.workers) w.postMessage(null); this.finish?.(null); }

  /** The account as soon as it looks as expected: the node asked may be a moment behind. */
  async fresh(ok) { for (let i = 0; i < 30; i++) { const m = await this.read(); if (m && ok(m)) return m; await sleep(300); } throw new Error('testnet does not show the last change yet'); }

  search(me) {
    const id = ++this.job, miner = this.key.publicKey.toBytes(); this.bits = me.bits;
    return new Promise((done) => {
      this.finish = (n) => { this.finish = null; for (const w of this.workers) w.postMessage(null); done(n); };
      this.take = (m) => { if (m.id !== id) return; this.count(m.hashes); if (m.nonce !== undefined) this.finish?.(m.nonce); };
      for (const w of this.workers) w.postMessage({ id, challenge: me.challenge, miner, bits: me.bits });
      if (!this.running) this.finish?.(null);
    });
  }
  /** Called by the owner of the workers with every message of a worker. */
  message(m) { this.take?.(m); }
  count(n) {
    const now = performance.now(); this.hashes += n; this.on('count', { hashes: n }); this.times.push([now, n]); while (now - this.times[0][0] > 10_000) this.times.shift();
    const span = now - this.times[0][0]; if (span > 3000) { this.rate = this.times.slice(1).reduce((s, x) => s + x[1], 0) / span * 1000; this.on('rate', { rate: this.rate }); }
    // Much slower or faster than before, for example without the graphics card: start() then asks for a fitting challenge.
    if (span > 6000 && this.finish && now - (this.tuned ?? 0) > 20_000 && Math.abs(bitsFor(this.rate, this.target) - this.bits) > 2) { this.tuned = now; this.finish(undefined); }
  }
  /** A first idea of the speed, on work that cannot succeed. */
  async measure() {
    const id = ++this.job, began = performance.now(); let n = 0; this.take = (m) => { if (m.id === id) n += m.hashes; };
    for (const w of this.workers) w.postMessage({ id, challenge: new Uint8Array(32), miner: new Uint8Array(32), bits: 64 });
    await sleep(1500); const rate = n / (performance.now() - began) * 1000; for (const w of this.workers) w.postMessage(null); return rate;
  }
}
return { Miner, TARGET_SECONDS, bitsFor };
})();

// ---- miner/solana.mjs
const solana = (() => {
// The little that a miner needs of Solana, so that the command-line miner is one file without other packages: addresses,
// signed transactions and the questions to a node. The names are those of web3.js, because web/miner.js uses either.

const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encode58(bytes) {
  let n = BigInt('0x0' + Buffer.from(bytes).toString('hex')), s = ''; while (n) { s = ABC[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b) break; s = '1' + s; } return s;
}
function decode58(text) {
  let n = 0n; for (const c of text) { const i = ABC.indexOf(c); if (i < 0) throw new Error('not base58'); n = n * 58n + BigInt(i); }
  const hex = n ? n.toString(16) : '', zeros = /^1*/.exec(text)[0].length; return Uint8Array.from([...Array(zeros).fill(0), ...Buffer.from(hex.length % 2 ? '0' + hex : hex, 'hex')]);
}

// An address that a program owns must not be a point of the curve Ed25519, or somebody could have a key for it.
const P = 2n ** 255n - 19n, mod = (x) => ((x % P) + P) % P, power = (b, e) => { let r = 1n; for (b = mod(b); e; e >>= 1n) { if (e & 1n) r = r * b % P; b = b * b % P; } return r; };
const D = mod(-121665n * power(121666n, P - 2n));
function onCurve(bytes) {
  const y = BigInt('0x' + Buffer.from(bytes).reverse().toString('hex')) & (2n ** 255n - 1n); if (y >= P) return false;
  const x2 = mod((y * y - 1n) * power(D * y * y + 1n, P - 2n)); if (x2 === 0n) return bytes[31] < 128; return power(x2, (P - 1n) / 2n) === 1n;
}

const sha = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest(); };
class PublicKey {
  constructor(from) { this.bytes = typeof from === 'string' ? decode58(from) : Uint8Array.from(from); if (this.bytes.length !== 32) throw new Error('not an address'); }
  toBytes() { return this.bytes; }
  toBase58() { return encode58(this.bytes); }
  toString() { return this.toBase58(); }
  static findProgramAddressSync(seeds, program) {
    for (let bump = 255; bump >= 0; bump--) { const h = sha(...seeds, Uint8Array.of(bump), program.toBytes(), 'ProgramDerivedAddress'); if (!onCurve(h)) return [new PublicKey(h), bump]; }
    throw new Error('no address');
  }
}

const FRAME = Buffer.from('302e020100300506032b657004220420', 'hex'); // what comes before the 32 secret bytes in a PKCS #8 key
class Keypair {
  /** The usual 64 bytes: the secret half, then the address. */
  constructor(secretKey) { this.secretKey = secretKey; this.publicKey = new PublicKey(secretKey.slice(32)); this.key = createPrivateKey({ key: Buffer.concat([FRAME, secretKey.slice(0, 32)]), format: 'der', type: 'pkcs8' }); }
  static generate() { const { privateKey: k } = generateKeyPairSync('ed25519'), { d, x } = k.export({ format: 'jwk' }); return new Keypair(Uint8Array.from(Buffer.concat([Buffer.from(d, 'base64url'), Buffer.from(x, 'base64url')]))); }
  static fromSecretKey(bytes) { return new Keypair(Uint8Array.from(bytes)); }
}

const SystemProgram = { programId: new PublicKey(new Uint8Array(32)) };
class TransactionInstruction { constructor({ programId, keys, data }) { Object.assign(this, { programId, keys, data }); } }
const BUDGET = new PublicKey('ComputeBudget111111111111111111111111111111');
const ComputeBudgetProgram = { setComputeUnitLimit: ({ units }) => new TransactionInstruction({ programId: BUDGET, keys: [], data: Uint8Array.of(2, units & 255, (units >> 8) & 255, (units >> 16) & 255, units >>> 24) }) };

/** A length before a list: seven bits in every byte. */
const size = (n) => { const out = []; do { out.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return out; };
class Transaction {
  constructor({ feePayer, blockhash }) { Object.assign(this, { feePayer, blockhash, list: [] }); }
  add(...list) { this.list.push(...list); return this; }
  message() {
    const all = new Map(), note = (key, signer, writable) => { const id = key.toBase58(), a = all.get(id) ?? { id, key, signer: false, writable: false }; a.signer ||= signer; a.writable ||= writable; all.set(id, a); };
    note(this.feePayer, true, true); for (const i of this.list) for (const k of i.keys) note(k.pubkey, k.isSigner, k.isWritable); for (const i of this.list) note(i.programId, false, false);
    const order = (a) => (a.signer ? 0 : 2) + (a.writable ? 0 : 1), accounts = [...all.values()].sort((a, b) => order(a) - order(b)), at = new Map(accounts.map((a, i) => [a.id, i])), count = (f) => accounts.filter(f).length;
    return Uint8Array.from([
      count((a) => a.signer), count((a) => a.signer && !a.writable), count((a) => !a.signer && !a.writable), ...size(accounts.length), ...accounts.flatMap((a) => [...a.key.toBytes()]), ...decode58(this.blockhash),
      ...size(this.list.length), ...this.list.flatMap((i) => [at.get(i.programId.toBase58()), ...size(i.keys.length), ...i.keys.map((k) => at.get(k.pubkey.toBase58())), ...size(i.data.length), ...i.data]),
    ]);
  }
  sign(key) { this.signed = this.message(); this.signature = sign(null, this.signed, key.key); }
  serialize() { return Buffer.concat([Uint8Array.of(1), this.signature, this.signed]); }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Connection {
  constructor(url) { this.url = url; this.id = 0; }
  async ask(method, ...params) {
    for (let i = 0; ; i++) {
      let r; try { r = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++this.id, method, params }), signal: AbortSignal.timeout(20_000) }); } catch (e) { if (i === 3) throw new Error(`no answer (${e.cause?.code ?? e.name})`); }
      if (r?.status === 429 && i < 5) { await wait(1000 * 2 ** i); continue; } if (!r) { await wait(300 * 2 ** i); continue; }
      const a = await r.json().catch(() => null); if (!a || a.error) throw new Error(a?.error?.message ?? (typeof a?.error === 'string' ? a.error : `the node answered ${r.status}`)); return a.result;
    }
  }
  async getBalance(key) { return (await this.ask('getBalance', key.toBase58(), { commitment: 'confirmed' })).value; }
  async getAccountInfo(key) { const { value: v } = await this.ask('getAccountInfo', key.toBase58(), { commitment: 'confirmed', encoding: 'base64' }); return v && { data: Uint8Array.from(Buffer.from(v.data[0], 'base64')) }; }
  async getLatestBlockhash() { return (await this.ask('getLatestBlockhash', { commitment: 'confirmed' })).value; }
  getSignatureStatuses(list) { return this.ask('getSignatureStatuses', list); }
  sendRawTransaction(raw, { maxRetries } = {}) { return this.ask('sendTransaction', raw.toString('base64'), { encoding: 'base64', skipPreflight: true, ...(maxRetries !== undefined && { maxRetries }) }); }
}
return { ComputeBudgetProgram, Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, decode58, encode58, onCurve };
})();

// ---- web/worker.js, one of these runs in every thread
async function work() {
// Mining worker, the same for the browser and for miner/cli.mjs.
// Gets { id, challenge, miner, bits }, or null to stop; reports { id, hashes, nonce? } about four times a second.
const { fastScan, midstate, scan: slowScan } = pow;

const browser = typeof WorkerGlobalScope !== 'undefined', port = browser ? self : (await import('node:worker_threads')).parentPort;
const listen = (f) => (browser ? (port.onmessage = (e) => f(e.data)) : port.on('message', f));
const read = async () => Buffer.from(HASHER, 'base64');
// Lets new messages in between two pieces of work. Node would go on with a channel of its own 1000 times before it looks at them.
const next = new MessageChannel(), soon = browser ? () => next.port2.postMessage(0) : () => setImmediate(work);
let job = null, waiting = false, chunk = 1 << 16;
listen((m) => {
  if (m?.bench) { // how fast this computer is, with the plain hasher or the fast one
    const f = m.bench === 'plain' ? slowScan : scan, mid = midstate(new Uint8Array(32), new Uint8Array(32)), began = performance.now(); let n = 0; while (performance.now() - began < 450) { f(mid, 7, n, 32768, 64); n += 32768; }
    port.postMessage({ bench: m.bench, rate: n / (performance.now() - began) * 1000 }); return;
  }
  // A random upper half of the nonce keeps workers and machines from doing the same work twice.
  job = m && { id: m.id, mid: midstate(m.challenge, m.miner), bits: m.bits, hi: crypto.getRandomValues(new Int32Array(1))[0], lo: 0 };
  if (job && !waiting) { waiting = true; soon(); }
});
const scan = (await read().then(fastScan).catch(() => null)) ?? slowScan;
next.port1.onmessage = work; if (!browser) next.port1.close();
function work() {
  waiting = false; if (!job) return;
  const { id, mid, bits, hi, lo } = job, began = performance.now(), i = scan(mid, hi, lo | 0, chunk, bits), took = performance.now() - began;
  if (i >= 0) { port.postMessage({ id, hashes: i + 1, nonce: ((BigInt(hi >>> 0) << 32n) | BigInt((lo + i) >>> 0)).toString() }); job = null; return; }
  port.postMessage({ id, hashes: chunk });
  job.lo = lo + chunk;
  // Pieces of about a quarter of a second: a new job never waits long.
  if (took < 120 && chunk < 1 << 26) chunk *= 2; else if (took > 500 && chunk > 1 << 14) chunk /= 2;
  if (job.lo + chunk > 0xffffffff) { job.lo = 0; job.hi = (hi + 1) | 0; }
  waiting = true; soon();
}
port.postMessage({ ready: true, fast: scan !== slowScan });
}

// ---- miner/alone.mjs
const { Miner, TARGET_SECONDS } = mining;
const W = solana;

const { Connection, Keypair, PublicKey } = W, FILE = fileURLToPath(import.meta.url), MARK = 'testnet-miner';
const HELP = `Solana Testnet Miner for the command line

  node miner.mjs <your Solana address> [--threads <number>] [--site <address>]

  --threads   how many threads of the processor to use, normally all but one
  --site      another site than https://solanatestnetminer.tech

It needs only your address, never a private key or a seed phrase. Stop it with Ctrl+C.`;
const say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a), quit = (why) => { console.error(why); process.exit(1); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms)), whole = (n) => Math.floor(n).toLocaleString('en-US'), points = (s) => whole(Number(s ?? 0) / 1e6), speed = (m) => `${(m.rate / 1e6).toFixed(1)} million hashes a second`;

function options(list) {
  const o = { site: 'https://solanatestnetminer.tech', threads: Math.max(1, os.cpus().length - 1) }, rest = [];
  for (let i = 0; i < list.length; i++) { const [, name, value] = /^--([a-z]+)(?:=(.*))?$/.exec(list[i]) ?? []; if (!name) rest.push(list[i]); else if (name === 'help') { console.log(HELP); process.exit(0); } else if (name === 'threads' || name === 'site') o[name] = value ?? list[++i]; else quit(`There is no --${name}.\n\n${HELP}`); }
  if (rest.length > 1 || rest[0]?.length > 60) quit('That is not an address. If it was a private key or a seed phrase: never give it to any program. This one needs only your address.');
  if (!rest.length) quit(HELP); try { o.wallet = new PublicKey(rest[0]); } catch { quit('That is not a Solana address. It has 32 to 44 letters and digits.'); }
  o.threads = Number(o.threads); if (!Number.isInteger(o.threads) || o.threads < 1 || o.threads > 1024) quit('--threads needs a whole number from 1 on.');
  try { const u = new URL(o.site); if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) throw 0; o.site = u.origin; } catch { quit('--site needs an address that starts with https://'); }
  return o;
}
/** The key that signs on testnet. It is made here, stays here and only ever holds free test SOL. */
function testnetKey(file) {
  if (!fs.existsSync(file)) { fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); fs.writeFileSync(file, JSON.stringify([...Keypair.generate().secretKey]), { mode: 0o600, flag: 'wx' }); }
  try { return Keypair.fromSecretKey(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return quit(`${file} is damaged. Delete it, a new one is made then. Your points are safe, they belong to your address.`); }
}
/** Two miners with one key would only be in each other's way, so the first one holds a door that the second one finds taken. */
async function alone(file) {
  const id = createHash('sha256').update(file).digest('hex').slice(0, 16), door = process.platform === 'win32' ? `\\\\.\\pipe\\${MARK}-${id}` : path.join(os.tmpdir(), `${MARK}-${id}.sock`);
  if (await new Promise((ok) => { const c = net.connect(door); c.once('connect', () => { c.destroy(); ok(true); }); c.once('error', () => ok(false)); })) quit('It already mines for this address on this computer. For more speed give that one more threads.');
  if (process.platform !== 'win32') fs.rmSync(door, { force: true }); await new Promise((ok) => { const s = net.createServer((c) => c.destroy()); s.once('error', ok); s.listen(door, ok); s.unref(); });
}

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 20) quit(`This needs Node.js 20 or newer, here is ${process.versions.node}. Get it at https://nodejs.org`);
  const { site, threads, wallet } = options(process.argv.slice(2)), me = wallet.toBase58(), file = path.join(os.homedir(), '.solana-testnet-miner', `${me}.json`), key = testnetKey(file), id = key.publicKey.toBase58(); await alone(file);
  const ask = async (p, body) => { const r = await fetch(site + p, { signal: AbortSignal.timeout(20_000), ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }), a = await r.json().catch(() => ({})); if (!r.ok) throw new Error(a.error ?? `the site answered ${r.status}`); return a; };
  /** Which network the site mines on. It can change, for example from a network for tests to Solana testnet. */
  const network = async () => { const { ids, low } = await ask('/api/state'), rpc = ids.testnet ?? `${site}/rpc`; new PublicKey(ids.program); if (ids.testnet && !ids.testnet.startsWith('https://')) throw new Error('the site names a node without https'); return { program: ids.program, rpc, low, real: !!ids.testnet }; };
  const first = async () => { for (let i = 0; ; i++) try { return await network(); } catch (e) { say(`No answer from ${site}, trying again. (${e.cause?.code ?? e.message})`); await pause(Math.min(60_000, 2000 * 2 ** i)); } };
  // The site knows this file by its hash and answers 304 as long as it is the same.
  fetch(`${site}/miner.mjs`, { headers: { 'if-none-match': `"${createHash('sha256').update(fs.readFileSync(FILE)).digest('hex').slice(0, 20)}"` }, signal: AbortSignal.timeout(20_000) }).then((r) => { if (r.status === 200) say(`There is another version of this program at ${site}/miner.mjs`); r.body?.cancel(); }).catch(() => {});

  // Nothing could be claimed with the address of a token or a program. If the site cannot tell now, mining starts all the same.
  const wrong = await ask(`/api/wallet?address=${me}`).then((w) => w.wrong, () => null); if (wrong) quit(`${wrong} Start it with the address of your wallet.`);

  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* then with the normal one */ } // other programs come first
  let miner = null, proofs = 0; const crew = await Promise.all(Array.from({ length: threads }, () => new Promise((ok) => { const w = new Worker(FILE, { workerData: MARK }); w.once('message', () => { w.on('message', (m) => miner?.message(m)); ok(w); }); w.on('error', (e) => quit(`A thread has stopped: ${e.message}`)); })));
  const end = () => { say('Stopped. Your points stay yours.'); process.exit(0); }; process.on('SIGINT', end); process.on('SIGTERM', end);
  const hear = (what, x) => {
    if (what === 'register') say('Registering.'); else if (what === 'trouble') say(`No luck with the network, trying again. (${x.message})`); else if (what === 'refused') say(`A proof was not taken, going on. (${x.error})`);
    else if (what === 'proof') { proofs++; if (process.stdout.isTTY || proofs === 1) say(`Proof ${whole(proofs)} accepted, ${speed(miner)}`); }
  };
  let told = ''; const tell = (s) => { if (s !== told) say(told = s); };

  for (let now = await first(), later; ; now = later) { // once for every network
    later = null; const conn = new Connection(now.rpc), balance = () => conn.getBalance(key.publicKey);
    /** Asks the site for test SOL if there is too little. False if there still is too little. */
    const fuel = async () => { if ((await balance()) >= now.low) return true; await ask('/api/fuel', { miner: id }); for (let i = 0; i < 10; i++) { await pause(1000); if ((await balance()) >= now.low) return true; } return false; };
    while (!later) {
      for (let i = 0; ; i++) { // mining pays its network fees with test SOL
        try { if (i % 10 ? (await balance()) >= now.low : await fuel()) break; } catch (e) { tell(`Waiting for test SOL. ${e.message}${now.real ? ` You can also send some from https://faucet.solana.com (testnet) to ${id}` : ''}`); }
        await pause(i ? 60_000 : 5000);
      }
      told = ''; miner = new Miner({ W, conn, program: new PublicKey(now.program), key, payout: wallet, workers: crew, target: Number(process.env.TARGET_SECONDS || TARGET_SECONDS), on: hear });
      say(`Mining for ${me} with ${threads} ${threads === 1 ? 'thread' : 'threads'}${now.real ? ' on Solana testnet' : ' on the test network of the site'}.`); const run = miner.start(), m = miner; let over = false; run.finally(() => { over = true; }).catch(() => {});
      for (let i = 1; !over; i++) {
        await Promise.race([pause(60_000), run]); if (over) break;
        try { const has = await balance(); if (has < now.low && !(await fuel().catch(() => false)) && has < now.low - 80_000) { m.stop(); break; } } catch { /* the miner says it when the network is gone */ }
        if (i % 10 === 0) try {
          const [w, next] = [await ask(`/api/wallet?address=${me}`), await network()]; say(`${whole(proofs)} proofs, ${speed(m)}, ${points(w.today)} points today${w.place ? `, place ${w.place} of ${w.places}` : ''}`);
          if (next.program !== now.program || next.rpc !== now.rpc) { say('The site has moved to another network.'); later = next; m.stop(); } else now.low = next.low;
        } catch { /* next time */ }
      }
      await run;
    }
  }
}

// The fast hasher (WebAssembly), made by miner/build.mjs from SHA-256 written out in AssemblyScript. The slow one above gives the same results.
const HASHER = `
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
`;
if (isMainThread) main().catch((e) => quit(e.message)); else if (workerData === MARK) work();
