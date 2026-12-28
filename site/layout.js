// The program's account and instructions, for the page, the command-line miner and the keeper alike.
// Works with bytes only; the classes of web3.js are passed in, because the page gets them another way than Node.
export const LEN = 176, MAGIC = [84, 77, 118, 49], MIN_BITS = 16, MAX_BITS = 48; // "TMv1"
const HASHES = 'SysvarS1otHashes111111111111111111111111111';

export const minerAddress = (miner, program, PublicKey) => PublicKey.findProgramAddressSync([new TextEncoder().encode('miner'), miner.toBytes()], program)[0];
export function parseMiner(d, PublicKey) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d.length !== LEN || MAGIC.some((b, i) => d[i] !== b)) throw new Error('not a miner account');
  return {
    bits: d[4], payout: new PublicKey(d.slice(8, 40)).toBase58(), challenge: d.slice(40, 72), proofs: Number(v.getBigUint64(72, true)),
    rounds: Array.from({ length: 6 }, (_, i) => 80 + 16 * i).map((o) => ({ round: v.getUint32(o, true), proofs: v.getUint32(o + 4, true), score: v.getBigUint64(o + 8, true) })).filter((r) => r.round),
  };
}
const keys = (W, program, miner, writable) => [[miner, true, writable], [minerAddress(miner, program, W.PublicKey), false, true], [new W.PublicKey(HASHES), false, false]].map(([pubkey, isSigner, isWritable]) => ({ pubkey, isSigner, isWritable }));
const ix = (W, program, list, ...data) => new W.TransactionInstruction({ programId: program, keys: list, data: Uint8Array.from(data.flat()) });
export const registerIx = (W, program, miner, bits, payout) => ix(W, program, [...keys(W, program, miner, true), { pubkey: W.SystemProgram.programId, isSigner: false, isWritable: false }], 0, bits, [...payout.toBytes()]);
export const proofIx = (W, program, miner, nextBits, nonce) => ix(W, program, keys(W, program, miner, false), 1, nextBits, Array.from({ length: 8 }, (_, i) => Number((BigInt(nonce) >> BigInt(8 * i)) & 255n)));
/** Takes a new challenge without a proof, to change how hard the next one is. */
export const retuneIx = (W, program, miner, nextBits) => ix(W, program, keys(W, program, miner, false), 2, nextBits);
