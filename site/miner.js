// One miner: registers its testnet key, lets the workers search, and sends every proof to testnet by itself.
// Used by the page and by miner/cli.mjs. `W` holds the classes of web3.js, `workers` are started by the caller.
import { MAX_BITS, minerAddress, parseMiner, proofIx, registerIx, retuneIx } from './layout.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const TARGET_SECONDS = 30; // about this long for one proof
const LOST = 'not taken in time', LIFE = 150; // blocks
/** How hard a proof should be for this many hashes a second. */
export const bitsFor = (rate, seconds = TARGET_SECONDS) => Math.max(18, Math.min(MAX_BITS, Math.round(Math.log2(Math.max(rate, 1) * seconds))));

export class Miner {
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
