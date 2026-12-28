(() => {
  const root = new URL('.', document.currentScript.src);
  const cache = new Map();
  const unavailable = 'This read-only snapshot has no matching public record.';
  window.archiveNotice = () => {
    const toast = document.createElement('p');
    toast.textContent = 'Read-only archive. Wallet connections are disabled.';
    toast.setAttribute('role','status');
    toast.style.cssText = 'position:fixed;bottom:80px;left:10%;max-width:80%;padding:12px;background:#202128;color:white;z-index:99999';
    (document.querySelector('dialog[open]') || document.body).appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  };
  async function read(file) {
    if (!cache.has(file)) {
      cache.set(file, fetch(new URL(file, root)).then(r => {
        if (!r.ok) throw Error(unavailable);
        return r.json();
      }).catch(e => { cache.delete(file); throw e; }));
    }
    return cache.get(file);
  }
  window.archiveRead = async (path, body) => {
    if (body) throw Error('Transactions are disabled in this archive.');
    const {pathname,searchParams:q} = new URL(path, root);
    if (/^\/nft\/\d+\.json$/.test(pathname)) return read(pathname.slice(1));
    if (!/^\/api\/(board|claims|state|net|analytics|proofs|market|mint\/quote)$/.test(pathname)) throw Error(unavailable);
    const name=pathname.slice(5);
    const data=await read('data/'+name+'.json');
    if (!['board','claims'].includes(name)) return structuredClone(data);
    const term=(q.get('find')||'').trim().toLowerCase();
    const rows=term ? data.filter(r => {
      const key=String(r[1]).toLowerCase();
      return key.startsWith(term) || key.endsWith(term);
    }) : data;
    const pages=Math.max(1,Math.ceil(rows.length/10));
    const page=Math.max(1,Math.min(pages,parseInt(q.get('page'),10)||1));
    return {all:data.length,found:rows.length,pages,page,me:null,list:rows.slice(page*10-10,page*10)};
  };
})();
