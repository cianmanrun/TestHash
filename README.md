# TestHash

[Open the TestHash desktop](https://cianmanrun.github.io/TestHash/)

This is a read-only copy of the public frontend captured on 2026-12-28. Rankings, markets, proof records and payouts are historical snapshots. It has no live backend and cannot connect a wallet, sign transactions or start mining.

## TestHash desktop

The desktop uses the provided Kontora visual reference, its office backdrop, pixel icons and desktop fonts. The custom animated TestHash rigs are drawn on a canvas in docs/ui/rigs.js. These illustrations link to the console, market, ranking and analytics. They never start computation on a visitor's machine. The wallet window looks up public addresses without requesting signatures. Original historical records belong to the archived project. TestHash does not have a published mint.

The desktop and window markup is built by desktop.py. Edit the desktop CSS and client scripts in docs/ui. The raw site and local launcher remain intact. Launch the static desktop locally for review using the test server in test_pages.py or mount docs under /TestHash/.

## Contents

- The original files are at the repository root, including the raw responses under `site/`, the checksum manifest, the desktop and mobile previews, and the local launcher.
- `docs/` is the static GitHub Pages edition. It serves the ten routes in pages.txt under /TestHash/, including the white paper and its PDF. Snapshot data is read locally by snapshot-api.js.
- Original data and branding belong to their respective owners. Source details are in project.json and manifest.json.

## Run and verify

With Python 3.10 or newer, run the following from the repository root.

    python -B preview.py --verify
    python -B preview.py

For GitHub Pages, run `python -B build_pages.py` and publish the docs directory on main. The optional browser check needs Playwright and installed Chrome.

    python -m pip install playwright
    python -B test_pages.py
    python -B test_pages.py --remote
