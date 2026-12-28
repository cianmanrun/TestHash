"""Rebuild the read-only GitHub Pages edition without changing the archive."""
import json, re
from pathlib import Path
import preview as archive

root=Path(__file__).resolve().parent
out=root/'docs'
prefix='/TestHash/'
host='https://cianmanrun.github.io'+prefix
archive.verify()
out.mkdir(exist_ok=True)
(out/'.nojekyll').touch()
def put(name,data):
    p=out/name
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes(data.encode('utf8') if isinstance(data,str) else data)
for src in archive.site.rglob('*'):
    if src.is_file() and src.suffix!='.html' and not src.relative_to(archive.site).parts[0].startswith('_'):
        put(src.relative_to(archive.site),src.read_bytes())
for group,rows in archive.rank.items():
    put('data/'+group+'.json',json.dumps(rows,separators=(',',':')))
for key in archive.items:
    if key.startswith('/api/') and key.split('?')[0][5:] not in archive.rank:
        put('data/'+key.split('?')[0][5:]+'.json',archive.get(key))
notice=archive.notice.decode().replace('Local archive','Archive 2026-12-28').replace('location.port && ','')
notice=notice.replace('[data-w],','#join,#wallets button,[data-w],')
notice=notice[:notice.index(' const a=e.target')] + notice[notice.index('},true);'):]
put('snapshot.js',notice+'\n'+(root/'snapshot-api.js').read_text('utf8'))
csp="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; worker-src 'none'"
pages=(root/'pages.txt').read_text('utf-8-sig').splitlines()
for route in pages:
    s=archive.lookup(route)[0].decode('utf8')
    s=s.replace('<head>',f'<head><meta http-equiv="Content-Security-Policy" content="{csp}"><meta name="referrer" content="no-referrer">',1)
    s=s.replace('/__local.js','/snapshot.js')
    s=s.replace('https://solanatestnetminer.tech/',host)
    s=s.replace("href = 'https://solanatestnetminer.tech' + (page === 'home' ? '/' : '/' + page)", "href = location.origin + '"+prefix+"' + (page === 'home' ? '' : page + '/')")
    s=s.replace('url(/archivo.woff2)','url('+prefix+'archivo.woff2)')
    def link(m):
        name=m[2]
        return m[1]+prefix+name.lstrip('/')+('/' if name!='/' and name in pages else '')+'"'
    s=re.sub(r'((?:href|src)=")(/[^"]*)"',link,s)
    s=s.replace("from './","from '"+prefix).replace('src: '+chr(96)+'/nft/', 'src: '+chr(96)+prefix+'nft/').replace('.src = '+chr(96)+'/nft/', '.src = '+chr(96)+prefix+'nft/')
    s=s.replace('location.pathname]', 'window.archivePath(location.pathname)]')
    s=s.replace("pageOf = (path) => (path ===", "pageOf = (raw) => { const path=window.archivePath(raw);return (path ===").replace(': null); let at = pageOf', ': null); }; let at = pageOf')
    s=s.replace('a[href^="/"]','a[href^="'+prefix+'"]')
    s=re.sub(r'async function ask\(path, body\) \{.*?\n\}', 'const ask = window.archiveRead;', s, count=1, flags=re.S)
    s=s.replace("import { connect, findWallets } from '"+prefix+"wallets.js';","const findWallets=cb=>cb([]);")
    s=s.replace("function openWallets() {", "function openWallets() { return window.archiveNotice();")
    s=s.replace('<meta charset="utf-8">','',1).replace('<head>',"<head><meta charset=\"utf-8\"><script>window.archivePath=p=>'/'+p.slice("+str(len(prefix))+").replace(/\\/?(?:index\\.html)?$/,'');</script>",1)
    put(route.strip('/')+'/index.html' if route!='/' else 'index.html',s)
print('Published',len(pages),'routes', {k:len(v) for k,v in archive.rank.items()})
