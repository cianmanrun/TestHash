# TestHash

[Desktop](https://testhash.xyz/) · [Console](https://testhash.xyz/#console) · [Protocol](https://testhash.xyz/whitepaper/) · [X](https://x.com/testhashrun)

TestHash is a personal browser computing experiment with a Solana Testnet receipt reader. There is no mainnet settlement engine, mainnet token approval, active marketplace or entitlement to rewards. TestHash does not mine SOL. Testnet may reset.

## Try it

1. Select Open miner. Choose Practice ID or connect a Solana Wallet Standard account. A practice ID cannot sign. A pasted address alone is not ownership.
2. Choose processor threads. Start mining explicitly. Each run stops when hidden, after 20 seconds, or at 12 proofs. The desktop WebGL scene never starts computation.
3. Export the notebook and open the JSON verifier in How it works. The local notebook holds at most 500 recent proofs across addresses. Do not run concurrent sessions in multiple tabs.
4. Optional Testnet path: connect a Testnet-capable wallet with free test SOL **before** starting a batch. Publish while the challenge is fresh. Inspect the wallet prompt for a Memo-only transaction. The same blockhash must still be valid. No private key belongs in this app.
5. Ranking recomputes from recent finalized index entries. A test wallet signature is required for publication. Local proofs do not appear in public scores. Testnet publication is experimental until a funded end-to-end confirmation is recorded.

## Code map

- desktop.py, templates and build_pages.py generate ten GitHub Pages routes at /. The current deployment source is main /docs. No runtime build service is required.
- docs/ui/room.js builds four articulated Three.js machines with WebGL2. The console renders the same TH-01 model with driven fans and a thirty-proof indicator. The desktop illustration and prerendered console robot stay usable when graphics support is missing. Reduced motion and offscreen suspension are supported.
- docs/worker.js, docs/pow.js, docs/hasher.wasm and docs/gpu.js run the local experiment. The CLI docs/miner.mjs uses only Node built-ins, writes a local JSON file and never signs.
- docs/protocol.js defines the Testnet endpoint, genesis check, target, Memo format, index address, decoder and points. docs/ui/network.js reads recent receipts and activity. docs/ui/console.js handles bounded runs and an explicit Testnet publication action.
- The public reader merges the latest 250 index entries with the verified-ledger branch on a 20-second cycle. Only verified receipts contribute to the displayed window. This is not a full accounting database. The system cannot prevent multiple addresses per participant. Do not use the rolling score for financial settlement.
- docs/nft is the illustrative design catalog. Its images are not issued assets. The release does not load a predecessor's token, machine owners, balances, claims, payout snapshots or ranking.

## Run and check

Use Node 24, Python 3.11+ and Chrome. Run commands from the repository root.

    npm ci --ignore-scripts
    npm run build
    npm test
    npm start

Open http://127.0.0.1:8943/ . Browser tests use a private loopback server. The worker test is a short real CPU batch. The wallet and token fixtures cannot publish a transaction or modify public configuration.

    python -m pip install playwright
    python -B test_pages.py
    python -B tests/wallet.py
    python -B tests/ca_update.py
    python -B render_preview.py

The preview renderer updates the desktop and mobile screenshots, social card and printable technical paper. After a main deployment, run the browser and token tests with --remote.

## Public mint configuration

The token-config branch is an independent one-file branch. The site reads token.json from that branch on the pinned GitHub origin. The address is public. Never put credentials, keys or account data in this branch. The browser reads the GitHub API on load and reuses a verified-origin response in the same tab for up to a minute. An update hint bypasses this short cache. A public ntfy SSE channel carries only an untrusted cache invalidation signal. Clients reread the pinned GitHub endpoint on a signal, throttle hints and ignore old revisions. Hidden tabs pause. Transient notification failures trigger bounded retries. The reader checks GitHub raw every 30 seconds and rechecks the API every third poll when visible. Rate limits or stale CDN responses can still delay updates. Visitors connect directly to the GitHub, ntfy and Solana public endpoints. GitHub propagation and networking determine actual latency.

From an authenticated maintainer checkout, verify the intended public mint and run:

    node tools/set-ca.mjs PUBLIC_MINT
    node tools/set-ca.mjs TBA

The CLI uses the current contents SHA for conflict detection and writes only to token-config via GitHub CLI. No GitHub token is stored in the client. Publication changes the address, copy action, analytics mint and Pump.fun destination. Read-only reserve and market figures are pinned to the deployed mainnet mint and stop when it changes. It does not launch a token or enable money movement. The static HTML initially displays TBA until a valid revision arrives. Do not delete or reset the revision history.

## Live operations

The mainnet reader is limited to public data. Browser clients use PublicNode for the mint, associated token account and reserve, and DEX Screener for the SOL pair. Quotes and balances are read about every 30 seconds in visible tabs. The Testnet proof network remains separate. No mainnet spending key is stored on GitHub. The owner must independently fund the reserve and authorize any future payment system.

The receipts.yml workflow runs on demand and is scheduled every ten minutes, subject to GitHub scheduling delays. It writes only public data to the verified-ledger branch. Check the Actions run and latest.json updated field for liveness. The archive checks the cluster and uses the last finalized signature as a cursor. It stops on gaps or a regressing slot. Investigate resets manually and preserve old records. Reproduce reads using Node 24 with npm dependencies installed and node tools/index.mjs PATH_TO_LEDGER_CHECKOUT. Daily files are stored in days/<UTC day number>.json. The combined export includes only a recent window. Historical data remains in the day files.

The payout view uses one third of the observed reserve and checks that the preceding UTC day is complete before displaying a provisional calculation. It excludes the reserve address itself. It has no operator-exclusion list, automatic fee collector, claim contract, or double-payment protection. Never treat a preview as a signed payment order. The archive is a published server read, not a cryptographic finality proof. Recheck each signature on Testnet. The separate verified-ledger branch does not trigger a Pages deployment.

Run python -B tests/operations.py to exercise live market, reserve, archive and ranking reads, or add --remote to use the published site.

## Release limits

The Testnet RPC is public and may throttle or prune data. Use the transaction signature to check an individual receipt independently. The Testnet wallet must support unchanged legacy messages and explicitly advertise solana:testnet. The site never requests a mainnet signature. Before enabling any monetary features, deploy and review separate settlement contracts, provide a durable full-history index, and verify the funding sources. Verify rights to all third-party assets before commercial redistribution.

