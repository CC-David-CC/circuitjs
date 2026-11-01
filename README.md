# CircuitJS

This experimental, browser-local application embeds CircuitJS as an interactive
analog simulator. It starts with a working 10 V equal-resistor divider; the
output is 5 V. Each window owns a separate simulator iframe. The desktop's
example selector also offers an RC low-pass filter and a half-wave rectifier.
Loading an example starts a new unsaved circuit; it does not replace the file
that was open. The wider CircuitJS example library remains available inside
the simulator.

The simulator's **File → Open from My files**, **Save** and **Save As to My files** actions read and write `.circuit`
or `.txt` files using the signed-in account's browser-first storage and server
sync. Upload from your computer in Files, then open the `.circuit` file in Files or from the simulator. Unsaved changes prompt before closing or replacing the circuit; saving checks for conflicts and asks before replacing another file. CircuitJS's
own Save As / Ctrl+S command routes to the same My files save action. Closing a
window stops its simulation and removes its iframe. A source-and-license link
is included in the application.

Invalid file loads preserve the current simulation when rejected. Saved `.circuit` files open directly from Files. The simulator can edit graphical circuits; it is not ngspice and does not claim
full SPICE or PCB support. It runs on the browser main thread inside its iframe;
complex circuits can consume CPU. Desktop and phone-sized Chrome viewport
tests passed, but this is not a physical-phone test. Saving is explicit.

## Rebuild

From the SIMPLIFIED root, with Node 24 and Python 3.12 available:

```
python3 apps/system/circuitjs/prepare.py
```

The preparer downloads the pinned source archive, verifies SHA-256, installs
its lockfile-pinned build dependencies with `npm ci --ignore-scripts`, and
builds into ignored `apps/system/circuitjs/node_modules/circuitjs-build/`.
It verifies the output file list against the checked-in `app.json`; use
`--update-manifest` only after reviewing an intentional upstream or build
change. Then use the normal app builder with the `circuitjs` entry. Generated
bundles and `node_modules` do not belong in the source backup.

The desktop integration replaces the upstream standalone local-download Save
As action with a same-origin message to the host save function. It removes the
upstream Dropbox loader, remote manifest and stylesheet links, and disables
CircuitJS's standalone service-worker registration. The initial example is
passed through the upstream `cct` parameter to avoid its asynchronous default
loader replacing the host's circuit. A small JS API extension exports the
design without live simulation state for change detection; saves still include
the full circuit and state. After interacting with the simulator, change checks
also conservatively compare the full export to protect scope-only edits, so a
running circuit can sometimes prompt even after a non-editing interaction.
These changes are included in the source
archive prepared alongside the application.

## Source and licenses

Upstream CircuitJS1 source: commit
[`8ac55f22a03606579b822b3dccd4dc10de1ddc5b`](https://github.com/pfalstad/circuitjs1/tree/8ac55f22a03606579b822b3dccd4dc10de1ddc5b),
archive SHA-256 `9090e3553566e11be1fce0f53139987d76a43cd0526ac005ff06ff80295e6a72`.
CircuitJS1 is GPL-2.0-or-later; its complete upstream source and COPYING notice,
the host integration, patched source files, and `lz-string` runtime dependency
source are included in `corresponding-source.zip`. The app assets also include
CircuitJS's GPL notice, the MIT license for `lz-string`, the font attribution
file supplied by CircuitJS, and the SIL Open Font License 1.1 text. The app
builder includes these as explicit static files, not generated dependencies in
the source repository. Verify that a deployment serves the source archive and
notices alongside the program before distributing it.
The upstream TypeScript package metadata says ISC, while its root README and
source-file notices say GPL-2.0-or-later; this integration follows the latter
and preserves the original notices for review.

Two independent preparations with the same Node 24 environment produced
identical hashes for the built application JavaScript and source archive. This
is a same-environment check, not a claim of byte-for-byte reproducibility on
every operating system or toolchain.

## Tests

`tests/circuitjs-account-browser.test.mjs` tests a real local account service
and desktop under its normal CSP. It checks the 5 V output, modifies the
circuit to produce approximately 6.67 V, saves using Ctrl+S, synchronizes My
files to the account server, signs in from a fresh phone-sized browser context,
reopens the saved circuit, checks the output, and verifies iframe disposal.
For the isolated test only, build this app under the `arduino-simulator` alias,
launch an isolated preview on port 18182, and provide a Chromium debugging
endpoint on port 19255. The test creates disposable account state and defaults to loopback. With the explicit `CIRCUITJS_TEST_LIVE=1` setting and a disposable account name it may also be run against the live test site; remove that account after the test.

A separate notice stays visible when My files detects that the saved circuit changed, has a conflict, or is unavailable. The current simulation remains open: save a copy or reopen the file after resolving any conflict in Files. Detection depends on My files synchronizing; it is not an instant server notification. A save uses the destination selected when it started and retains later circuit changes as unsaved.

The local candidate uses desktop-styled confirmations for replacing unsaved circuits and existing files. It checks for changes while a confirmation is open and reports file conflicts. Local desktop and emulated-phone tests passed cancellation, concurrent changes, saving and sync; the example and real-account upload/reopen tests passed locally. This candidate is not live. Embedded CircuitJS menus and remaining native dialogs still need review; physical touch is unverified.

The local candidate routes the simulator’s File → Open from My files action through the desktop picker and removes its Dropbox File-menu, command-palette and startup-import paths. Desktop and emulated-phone account tests activate the native File menu, open from My files and verify the Dropbox item is absent; a packaged-source check covers the removed paths. The duplicate host toolbar remains under review, other upstream network features have not been fully audited, and this candidate is not live.

The current local candidate moves the My files actions and three examples into CircuitJS’s own File menu and hides the duplicate host toolbar; fallback controls remain if the menu cannot be identified. Save prompts for a path when the circuit has not been saved before. Local desktop mouse and emulated-phone tap workflows cover open, save, Save As, an example, sync and fallback. The Dropbox import paths are removed in the candidate; other upstream file and network features still need review. It is not live.

The local candidate also routes File → Export As Image and Export As SVG to My files, with destination and replacement confirmation. Desktop, emulated-phone and 4K menu workflows verify PNG and SVG signatures, sync, cancellation and changed-target protection. An initial PNG test exposed a CSP-blocked data URL fetch; the export now decodes locally in chunks. Exports are snapshots; inspect the result before sharing or fabrication. Other upstream export and network actions still need review.
