# CircuitJS

This experimental, browser-local application embeds CircuitJS as an interactive
analog simulator. It starts with a working 10 V equal-resistor divider; the
output is 5 V. Each window owns a separate simulator iframe. The File menu also offers an RC low-pass filter and a half-wave rectifier.
Loading an example starts a new unsaved circuit; it does not replace the file
that was open. The wider CircuitJS example library remains available inside
the simulator.

The simulator's **File → Open from My files**, **Save** and **Save As to My files** actions read and write `.circuit`
or `.txt` files using the signed-in account's browser-first storage and server
sync. The phone toolbar also has **Save As**. Type a name such as `Voltage divider` to save `Voltage divider.circuit` in My files. Upload from your computer in Files, then open the `.circuit` file in Files or from the simulator. Before closing or replacing a circuit, the app asks what to do with unsaved changes. Saving checks for conflicts and asks before replacing another file. CircuitJS's
own Save As / Ctrl+S command routes to the same My files save action. Closing a
window stops its simulation and removes its iframe. A source-and-license link
is included in the application.

Invalid file loads preserve the current simulation when rejected. Saved `.circuit` files open directly from Files. The simulator can edit graphical circuits; it is not ngspice and does not claim
full SPICE or PCB support. It runs on the browser main thread inside its iframe;
complex circuits can consume CPU. See the [physical-phone test and screenshots](docs/webos-qa/PHONE.md) for the verified workflows. Saving is explicit.

The signed-in desktop's in-page `inspect` command describes the current
circuit window, and `read-probes` returns a simulated instant for up to 256
output probes in simulator element order. Readings require a running
simulation that has advanced and finite voltages. These commands do not edit
or save the circuit and are not an external agent connection. Local desktop
and emulated-phone and live emulated-phone account tests checked a 5 V divider,
an edited circuit, stop behavior, window isolation, save, sync and reopen.
They do not establish accuracy for other circuits or physical hardware.

If opening a circuit and restoring the previous circuit both fail, the app
reports that the displayed circuit is uncertain and blocks saves and image
exports until a saved circuit or example loads successfully. Closing still asks
before discarding. Tests injected both failures in desktop and emulated-phone
sessions and checked that the original synced file remains unchanged; this
does not establish recovery from every upstream simulator failure.

For XML circuits, the app checks for missing positions and verifies that all
top-level component entries were loaded. If a component is unrecognized, the
open fails and the previous circuit is restored instead of silently simulating
an incomplete design. This count check does not validate every component value,
model or metadata field; it does not cover the legacy text format. Inspect
imported circuits and their simulated results before using them.

## Rebuild

From the WebOS root, with Node 24 and Python 3.12 available:

```
python3 apps/circuitjs/prepare.py
```

The preparer downloads the pinned source archive, verifies SHA-256, installs
its lockfile-pinned build dependencies with `npm ci --ignore-scripts`, and
builds into ignored `apps/circuitjs/node_modules/circuitjs-build/`.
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

The window asks before closing while a circuit save or image export is in
progress, including when the circuit itself is unchanged. A write already sent
to storage may still complete after the window closes.

The local desktop-layout candidate updates the My files reference on open and
save and clears it when the user chooses a new example. Previously, an old
launch reference could cause a circuit opened from Files to return after the
user had switched to a different example and reloaded. Local desktop,
emulated-phone and 4K account tests cover saving a filter, sync, reload,
sign-in, choosing a different example and a second reload; the previous code
failed the stale-reference check. Tests also cover opening the saved file and
confirm that a second account cannot see it. This candidate has not been
deployed. Only saved circuits are restored; an unsaved example or later unsaved
changes are not a recovery snapshot.

File actions and the three examples are in CircuitJS's own File menu. Save prompts for a path when the circuit has not been saved before; fallback controls remain if the menu cannot be identified. File → Export As Image and Export As SVG save PNG and SVG snapshots to My files with destination and replacement checks. Inspect results before sharing or fabrication. The Dropbox import menu, command-palette entry and startup-import path are removed. Other upstream file, network and dialog features still need review.

New Blank Circuit and the built-in Circuits library go through the same
unsaved-change confirmation as the desktop examples. They start new unsaved
circuits, so Save asks for a destination instead of silently replacing the
previous account file. A saved empty circuit can be reopened. This protection covers those menu actions; other
upstream import and recovery actions still need review.

Local desktop mouse, emulated-phone tap and 4K workflows cover open, save, Save As, example selection, PNG/SVG exports, sync, cancellation and changed-target protection. An initial PNG test exposed a CSP-blocked data URL fetch; the export now decodes locally in chunks. Physical phone touch, complex circuits and all upstream formats remain unverified. Release status is recorded in `SIMPLIFIED_HANDOFF.md`.

If the circuit used to restore a window is missing or invalid, the failed file association is cleared and the voltage divider remains available. The original file is unchanged. Local desktop/phone tests cover saving the example, server sync and refresh; physical touch and hardware remain unverified.

During desktop restore, a confirmed missing or invalid circuit clears its stale
reference while leaving the original file unchanged. A conflict, temporary
storage failure, or an unclassified simulator error retains the reference for
recovery. Local desktop and emulated-phone account tests cover fallback, the
actual 5 V divider, saving and reopening; a separate injected-failure test
checks retention. Physical touch and arbitrary circuit correctness are not
established.

When a restored circuit cannot be read because storage is temporarily
unavailable or conflicted, **Retry opening saved circuit** reopens it without
refreshing the desktop. Retry asks before discarding changes to the fallback
circuit. Opening or saving another circuit, or choosing a new example, clears
the retry target. Local registered-account desktop and emulated-phone tests
cover a temporary read failure, preserving fallback edits when retry is
cancelled, retry confirmation, and reopening the original after server sync.
The read failure was injected; physical touch and hardware are not verified.

Open **Try the voltage divider** below the simulator for a short guide to the
10 V, equal-10 kΩ example, its expected 5 V output magnitude, the divider equation and
how to save. The guide describes that example, not measurements of arbitrary
opened circuits. Check physical behavior independently.

Image exports capture a snapshot. If the circuit design changes after the
host receives that snapshot and before the file write completes, the status
identifies it as an earlier image and says newer circuit changes are excluded.
Local registered-account desktop and phone-sized tests changed a resistor from
10 kΩ to 20 kΩ while the SVG Save dialog was open, confirmed the SVG still
showed 10 kΩ, declined close, saved the newer circuit, synchronized both and
reopened the 20 kΩ circuit in a fresh session. The change was made through the
simulator API; physical touch and changes before upstream hands off the image
remain unverified.

### Saving output-probe readings

With a simulation running, **File → Save probe readings to My files…** captures
one simulated instant as CSV. Each row contains the probe voltage relative to
simulated ground and simulation time in seconds. Output probes are numbered in
simulator element order, which is not necessarily their visual order; use one
probe when its identity would otherwise be unclear. The snapshot is not a
waveform, a measurement of a physical circuit, or proof that the simulated
circuit has settled. At most 256 output probes are included; a stopped simulation,
missing probes, nonfinite readings or unadvanced clock cannot be saved. The
normal My files synchronization and version-conflict protections apply.
