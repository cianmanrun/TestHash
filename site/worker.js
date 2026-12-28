// Mining worker, the same for the browser and for miner/cli.mjs.
// Gets { id, challenge, miner, bits }, or null to stop; reports { id, hashes, nonce? } about four times a second.
import { fastScan, midstate, scan as slowScan } from './pow.js';

const browser = typeof WorkerGlobalScope !== 'undefined', port = browser ? self : (await import('node:worker_threads')).parentPort;
const listen = (f) => (browser ? (port.onmessage = (e) => f(e.data)) : port.on('message', f));
const read = async () => { const u = new URL('./hasher.wasm', import.meta.url); return browser ? (await fetch(u)).arrayBuffer() : (await import('node:fs')).readFileSync(u); };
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
