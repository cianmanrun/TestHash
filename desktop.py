"""Desktop presentation for the immutable public Solana Testnet Miner snapshot."""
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
      <div class="intro"><p>Mine on Solana’s testnet.<br>Track proofs, points and SOL payouts.</p>
        <div class="keys"><a class="key primary" href="#console">{icon('computer',22)} Open miner</a><a class="key" href="{link('/payouts')}">{icon('trophy',22)} Payouts</a></div>
        <div class="links"><span class="ca">CA &nbsp; TBA</span><a href="{link('/whitepaper')}">White paper</a><a href="https://pump.fun/" target="_blank" rel="noopener">Pump.fun</a></div>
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
    <div class="inside"><h3>Explore a public address</h3><p>This edition is read-only. Wallet signing, mining and transfers are unavailable. Look up a wallet in the saved leaderboard instead.</p>
    <form action="{link('/ranking')}" method="get"><label for="walletSearch">Wallet address or prefix</label><input id="walletSearch" name="find" autocomplete="off" maxlength="44" pattern="[1-9A-HJ-NP-Za-km-z]{{1,44}}" required>
    <div class="keys"><button class="key primary">Find wallet</button><a href="{link('/profile')}" class="key">Profile</a></div></form></div></dialog>'''
def library():
    machines=[]
    for n in range(1,29):
        obj=json.loads(Path('site/nft/'+str(n)+'.json').read_bytes())
        kind=obj['attributes'][0]['value']
        machines.append(f'<button type="button" data-model="{n}" data-rarity="{html.escape(kind)}"><img loading="lazy" src="{base}nft/{n}.png" width="116" height="116" alt="Machine {n}"><span>#{n:02} · {html.escape(kind)}</span></button>')
    return '''<section class="part" id="catalog" data-page="nfts market"><div class="title"><h2>Machine catalog</h2>
    <select id="filterKind" aria-label="Filter by rarity"><option value="">All machines</option><option>Normal</option><option>Rare</option><option>Legendary</option></select></div>
    <p class="read">Open a machine to inspect its parts and point multiplier. These are archived designs, not new listings.</p><div id="machineGrid">'''+''.join(machines)+'''</div><p id="emptyGrid" hidden>No machines of this kind in this snapshot.</p></section>'''
def wrap(s,r):
    s=s.replace('Solana Testnet Miner','TestHash').replace('solanaminertech','testhashrun')
    s=s.replace('Solana</span> <span>Testnet</span> <span>Miner','TestHash</span> <span>Mining</span> <span>Console')
    s=s.replace('state = await ask(\'/api/state\');',"state = await ask('/api/state'); state.name='TestHash';")
    s=s.replace('href="/TestHash/icon.svg"', 'href="/TestHash/ui/miner.svg"').replace('src="/TestHash/logo.svg"','src="/TestHash/ui/miner.svg"')
    s=s.replace('<div id="coin" class="full" hidden><div class="in"><b>Token</b>','<div id="coin" class="full" hidden><div class="in"><b>Archived token</b>')
    s=s.replace('>pump.fun</a>','>Original listing</a>')
    s=s.replace("a[href^=\"/TestHash/\"]","a[data-local-page]")
    s=s.replace('<a class="trial" href="/TestHash/ranking/">Ranking</a>','<a href="/TestHash/ranking/">Ranking</a>')
    s=s.replace('</head>','<link rel="stylesheet" href="/TestHash/ui/desktop.css"></head>',1)
    s=s.replace('href="https://solanatestnetminer.tech"','href="/TestHash/"')
    s=s.replace('Everything in this paper is running.', 'This paper documents the original system. The public copy here is read-only.')
    s=s.replace('id="mintCopy"','id="mintCopy" title="Copy historical mint"')
    if r=='/ranking':
        s=s.replace('<h2><span class="full">Payouts</span><span class="trial">Ranking</span></h2>','<h2>Ranking</h2>')
    s=s.replace('id="coin" class="full" hidden><div class="in">','id="coin" class="full" hidden><details><summary>Historical token details</summary><div class="in">').replace('>Original listing</a></div></div>','>Original listing</a></div></details></div>')
    s=s.replace('id="claimGo"','data-address id="claimGo"')
    s=s.replace('href="/TestHash/nfts/">NFTs</a>', 'href="/TestHash/nfts/">NFTs</a><a href="/TestHash/market/">Market</a>')
    s=s.replace('/TestHash/share.png','/TestHash/ui/share.png')
    s=s.replace('content="Mine on Solana\'s testnet with the processor and graphics card of this computer, in the browser."', 'content="Explore testnet mining, machine designs, historical proofs and SOL payout records on the TestHash desktop."')
    s=s.replace('id="startStop">Start mining','id="startStop">Start mining · Offline')
    s=s.replace('id="bench">Test the speed','id="bench">Test the speed · Offline')
    s=s.replace("const list_ = { page: 1, find: '',", "const list_ = { page: 1, find: (new URLSearchParams(location.hash.slice(1)).get('find')||'').slice(0,44),")
    for old,new in {'6d5ab3':'35462f','cbc6db':'a89c80','5f5b6d':'534831','eceaf3':'e8e2d3','dcd8ea':'cec5b2','fbfafd':'faf8ed','23202e':'211f19','6d59b3':'465940','bbb2d6':'baae91','6e6293':'736750','dad5ea':'d5c8a3','9d8fd0':'a4987a','bbb6ca':'a69d89','a79bca':'b0966d','a796d8':'b79f77','a79fc4':'baa78a','8a7fb4':'80724e','d3cce8':'dbd2b9','8173a9':'776748','b9abe0':'c6b38b','c8bee7':'d8c69f','e5e2ee':'ddd7c5','6d6191':'756345','bdb7d0':'ae9c7a','cbc4e2':'c5b390','b1a2dd':'bcab80','9182bd':'857756','9484c0':'827257','e5e0f3':'e2dac2','ddd9e9':'ddd4b6','b4a6de':'ccb688','cec5ea':'d3c09c','6d6194':'695f47','7e70a6':'77644c'}.items():
        s=s.replace('#'+old,'#'+new)

    if r=='/profile':
        profile="""<section class="part" id="lookup" data-page="profile"><h2>Wallet history</h2>
        <p class="read">Check an address against the archived ranking and payout records. No signature is required.</p>
        <form id="lookupForm"><input name="address" required pattern="[1-9A-HJ-NP-Za-km-z]{32,44}" maxlength="44" placeholder="Solana wallet address" aria-label="Public Solana address"><button class="big">Look up</button></form>
        <div id="historyResult" role="status"></div></section>"""
        s=s.replace('<section class="part" data-page="profile" id="own">',profile+'<section class="part" data-page="profile" id="own">')
    if r in ('/nfts','/market'):
        start=s.index('<section class="part first" data-page="burn"')
        s=s[:start]+library().replace('nfts market',r[1:])+s[start:]
    top=f'''<div class="workwin" id="console"><div class="shell winbar workbar">{icon(icons[list(names).index(r)])}<b>TestHash · {names[r]}</b><a href="{base}" title="Return to desktop">{icon('close',16)}</a></div>
    <div class="archiveNote">Read-only snapshot · 28 Dec 2026 &nbsp; / &nbsp; Original network data and documentation. Mining, wallet signing and payouts are offline.</div>'''
    if r=='/whitepaper':top=top.replace('class="workwin"','class="workwin paperwin"')
    s=s.replace('<body>','<body>'+(desk() if r=='/' else '')+top,1)
    s=s.replace('</body>','</div>'+shell(r)+('<script src="/TestHash/ui/rigs.js"></script>' if r=='/' else '')+'<script src="/TestHash/ui/desktop.js"></script></body>',1)
    return s

