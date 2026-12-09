# Bugs — F3 testing

Format: ID, severity, steps, expected, actual, evidence, fix.

## Fixed (found during F2/F3 browser testing)

- **BUG-01 S2** — Voice picker row was a `<button>` containing the preview
  `<button>`: invalid HTML; automated clicks and assistive tech refuse the
  row. Steps: open picker → click any row. Expected: voice applies. Actual:
  click never lands on the row. Fix: row is `div role="option" tabindex="0"`
  with Enter/Space handler (commit afc5f04 follow-up, F3 session).
- **BUG-02 S2** — `openPicker()` reset the `onPick` callback to null on every
  open, so "Use" closed the modal without applying the voice. Steps: open
  picker → click row. Expected: block voice changes. Actual: modal closes,
  voice unchanged. Fix: removed the reset (F3 session).
- **BUG-03 S3** — History v1 stored the WAV blob inside the meta object;
  `listHistory` read every blob on each open (a 10-min WAV ≈ 57 MB, ×20
  entries ≈ >1 GB per list render). Fix: split `meta` + `audio` stores
  (schema v2); listing reads meta only.
- **BUG-04 S4** — favicon.ico 404 + textarea without `name` attr (console
  noise). Fix: 204 route + `name="script"`.

## Found during F3, fixed immediately

- **BUG-05 S3** — `restoreGeneration` assigned block ids by hand (1..n),
  colliding with `createBlock`'s counter — a later "Add speaker" could
  duplicate ids and break `getBlock`. Fix: `restoreBlocks()` in state.js uses
  the same counter.
- **BUG-06 S2** — History row was `<button>` containing the delete
  `<button>` (same invalid-HTML mistake as BUG-01, made again in the F3
  history UI). Fix: div `role="button"` `tabIndex=0` + Enter/Space.
- **BUG-07 S3** — "Done — N segments cached" reported the total Map size
  (grows across edits), not the job count of the current render. Fix: track
  `lastTotal` from progress events.
- **BUG-08 S4** — Seed input forwarded out-of-range values to the backend
  (422 on every segment) and restore crashed on a corrupted entry without
  `blocks`. Fix: clamp 0..2^32-1 + guard `Array.isArray`.

## To check (not reproduced as bugs)

- Retry-after-failed-segment live path: no segment failed during testing
  (error path code exists; cache semantics covered by selftest + browser
  cache-path test).
- IndexedDB corrupt/unavailable: `listHistory` catch renders "History
  unavailable" — code path present, not artificially broken in a test.
- Live full regenerate after editing one block: verified via job-key
  semantics (selftest) + `renderAll` cache-path in the browser (3 jobs
  cached → 1 ms, correct concat); a full CPU render was not repeated
  (throttled to ~48 s/it → ~2 h/segment at test time).
