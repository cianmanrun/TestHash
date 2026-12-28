"""Desktop presentation for the TestHash workstation."""
import html, json, re
from pathlib import Path
base='/TestHash/'
names={'/':'Mining console','/profile':'Profile','/nfts':'Mining machines','/market':'Market','/burn':'Burn','/payouts':'Payouts','/ranking':'Ranking','/analytics':'Analytics','/how':'How it works','/whitepaper':'White paper'}
icons=['computer','wallet','desk-1','folder','play','case','trophy','graph','guide','file']
def icon(name,size=20):
    return f'<svg aria-hidden="true" width="{size}" height="{size}" shape-rendering="crispEdges"><use href="{base}ui/icons.svg#{name}"/></svg>'
def link(route):
    return base+route.strip('/')+'/' if route!='/' else base+'#console'
def controls():
    return '<div class="controls">'+''.join(f'<button title="{a}" aria-label="{a}" data-win="{i}">{icon(i,16)}</button>' for i,a in [('minimize','Minimize'),('maximize','Maximize'),('close','Close')])+'</div>'
def desk():
    shortcuts=''.join(f'<a href="{link(r)}">{icon(i+"-large",44)}<span>{t}</span></a>' for r,i,t in [('/','computer','My Miner'),('/market','folder','Market'),('/ranking','trophy','Ranking'),('/how','guide','Readme.txt')])
    hovers=''.join(f'<a href="{link(r)}" aria-label="{names[r]}" class="station"><span>{icon(icons[list(names).index(r)],18)} {names[r]}</span></a>' for r in ['/','/market','/ranking','/analytics'])
    return f'''<div id="desktop" class="shell">
      <div class="shortcuts">{shortcuts}</div>
      <div class="quick"><a href="https://x.com/testhashrun" target="_blank" rel="noopener" class="key xbtn" title="TestHash on X" aria-label="TestHash on X"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg></a>
      <button class="key" data-address>{icon('wallet',24)} Connect wallet</button></div>
      <div class="rigscroll"><div class="bench"><canvas id="benchArt" width="1000" height="334" aria-hidden="true"></canvas>{hovers}</div></div>
      <button class="key shift" aria-label="Next mining machine">{icon('next',16)}</button>
      <div class="win" id="welcome"><div class="winbar" id="dragbar">{icon('computer',21)}<b>Welcome to TestHash</b>{controls()}</div>
      <div class="splash"><canvas id="mast" width="520" height="156" aria-hidden="true"></canvas><strong>TESTHASH</strong></div>
      <div class="intro"><p>Mine in your browser.<br>Publish proofs on Solana Testnet.</p>
        <div class="keys"><a class="key primary" href="#console">{icon('computer',22)} Open miner</a><a class="key" href="{link('/payouts')}">{icon('trophy',22)} Payouts</a></div>
        <div class="links"><button type="button" class="ca" data-ca disabled>CA &nbsp; TBA</button><a href="{link('/whitepaper')}">White paper</a><a data-pump href="https://pump.fun/" target="_blank" rel="noopener">Pump.fun</a></div>
      </div></div>
    </div>'''
def shell(route):
    rows=''.join(f'<a href="{link(r)}">{icon(i)}{n}</a>' for (r,n),i in zip(names.items(),icons))
    return f'''<div class="shell" id="dock">
    <div id="startmenu" class="win" hidden><div class="winbar">{icon('computer')}TestHash</div>
    <a href="{base}">{icon('computer')}Desktop</a>{rows}<hr><a href="https://x.com/testhashrun" target="_blank" rel="noopener">{icon('history')}@testhashrun</a></div>
    <button class="key" id="startKey" aria-expanded="false" aria-controls="startmenu">{icon('computer',24)}Start</button><i></i>
    <button class="key" id="taskKey">{icon('computer',19)}TestHash</button>
    <button id="consoleKey" class="key">{icon(icons[list(names).index(route)])}{names[route]}</button>
    <div id="tray"><button id="sounds" aria-label="Enable sounds" title="Enable sounds">{icon('mute')}</button><button data-address aria-label="Wallet and profile" title="Wallet and profile">{icon('wallet')}</button><time></time></div></div>
    <dialog id="walletInfo" class="shell win"><div class="winbar">{icon('wallet')} Wallet &amp; profile<button aria-label="Close wallet panel" data-shut>{icon('close',16)}</button></div>
    <div class="inside"><h3>Solana wallets</h3><p>Connecting shares your public address. Publishing a proof requires a separate Testnet signature.</p><div id="choices"></div><p role="status" id="feedback"></p>
    <form id="manual"><label for="walletSearch">Or use a public address</label><input id="walletSearch" autocomplete="off" maxlength="44" required>
    <div class="keys"><button class="key primary">Use address</button><a href="{link('/profile')}" class="key">Profile</a></div></form></div></dialog>'''
def library():
    machines=[]
    for n in range(1,29):
        obj=json.loads(Path('docs/nft/'+str(n)+'.json').read_bytes())
        kind=obj['attributes'][0]['value']
        machines.append(f'<button type="button" data-model="{n}" data-rarity="{html.escape(kind)}"><img loading="lazy" src="{base}nft/{n}.png" width="116" height="116" alt="Machine {n}"><span>#{n:02} · {html.escape(kind)}</span></button>')
    return '''<section class="part" id="catalog" data-page="nfts market"><div class="title"><h2>Machine catalog</h2>
    <select id="filterKind" aria-label="Filter by rarity"><option value="">All machines</option><option>Normal</option><option>Rare</option><option>Legendary</option></select></div>
    <p class="read">Open a machine to inspect its parts and point multiplier. These catalog designs illustrate the planned collection. No items have been minted.</p><div id="machineGrid">'''+''.join(machines)+'''</div><p id="emptyGrid" hidden>No machines of this kind.</p></section>'''
