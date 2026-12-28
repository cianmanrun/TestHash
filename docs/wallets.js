// Finds the Solana wallets installed in this browser (Phantom, Solflare, Backpack and others) by the Wallet Standard
// and signs with them. The site only ever asks for a signature; the wallet shows the transaction and never gives away its key.

const usable = (w) => w?.features?.['standard:connect'] && w.features['solana:signTransaction'] && w.chains?.some((c) => c.startsWith('solana:'));

/** Calls `onChange` whenever a wallet appears. Wallets may load before or after this page. */
export function findWallets(onChange) {
  const found = [];
  const register = (...list) => {
    for (const w of list) if (usable(w) && !found.some((x) => x.name === w.name)) found.push(w);
    onChange(found);
    return () => { for (const w of list) if (found.includes(w)) found.splice(found.indexOf(w), 1); onChange(found); };
  };
  window.addEventListener('wallet-standard:register-wallet', (e) => e.detail({ register }));
  window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: { register } }));
  return found;
}

/** Null if the wallet gives no account. `silent` never opens a window: it only works if the site was allowed before. */
export async function connect(W, wallet, { silent = false, onChange = () => {} } = {}) {
  const { accounts } = await wallet.features['standard:connect'].connect(silent ? { silent: true } : undefined);
  const account = accounts?.find((a) => a.chains.some((c) => c.startsWith('solana:')));
  if (!account) return null;
  const off = wallet.features['standard:events']?.on('change', (c) => { if (c.accounts) onChange(c.accounts.find((a) => a.chains.some((x) => x.startsWith('solana:')))?.address ?? null); });
  return {
    name: wallet.name, key: new W.PublicKey(account.address), supportsTestnet:account.chains.includes('solana:testnet'),
    async sign(tx) {
      if (!account.chains.includes('solana:testnet')) throw Error('Select a wallet account that supports Solana Testnet.');
      const transaction = tx.serialize();
      const [r] = await wallet.features['solana:signTransaction'].signTransaction({ account, chain: 'solana:testnet', transaction: new Uint8Array(transaction) }).catch(() => { throw new Error('It was not signed in ' + wallet.name + ', so nothing was sent.'); });
      return r.signedTransaction;
    },
    /** Stops listening, without telling the wallet to forget this site. */
    leave() { off?.(); },
    async close() { off?.(); await wallet.features['standard:disconnect']?.disconnect().catch(() => {}); },
  };
}
