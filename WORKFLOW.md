# Surfcast — workflow

How work actually lands in this repo. `AGENTS.md` is the thin router
(build commands, traps, doc budget); this file is the process around it.
Git history is the record — no plans, handoffs, or session summaries in git.

## Branching and remotes

- Work directly on `master`; no feature branches or PRs in the recent
  history. All recent commits are single-author, straight to `master`.
- `fork` (`rgworldz/surfcast`) is the push target and `master` tracks
  `fork/master`. `origin` (`gdh1995/vimium-c`) is upstream — read-only
  reference for the fork base. Never push to `origin`.
- The only merges in history are old upstream/dependabot merges; new work
  does not go through review PRs. If a change is substantial and risky,
  state the risk first and get approval before committing.

## Commits

- Subject: imperative summary, one line, often grouping several related
  changes in one commit (`Leader keys, tab groups and search polish;
  bump to 0.3.2`). No Conventional Commits prefix.
- Body: present only for multi-part commits — a `- ` bullet list of what
  changed, or a one-paragraph why for a non-obvious change. Single-purpose
  commits get no body.
- Commit directly; do not split one logical change across commits. A
  version bump rides in the same commit as the feature that justifies it,
  not in a separate `bump version` commit.
- Leave publishing to the user: no merging PRs, no releases, no push to
  protected branches without being asked.

## Versioning

- Bump `package.json` and `manifest.json` together (`version` and
  `version_name`); `check-ui-contracts.js` enforces the sync. Minor for
  feature sets, major for breaking changes. `manifest.v2.json` has no
  version field.
- Fold the bump into the feature commit, suffixing the subject
  `; bump to X.Y.Z`. No separate version-only commits.
- Icons regenerate with `npm run prepare` (`scripts/icons-to-blob.js`)
  when the logo changes; `icons/` PNGs are committed, `dist/` and
  `dist-chrome/` are gitignored build output.

## Develop loop

1. `npm install` once (Node ≥ 18). `npm run tsc` for a fast typecheck.
2. Edit, then `npm run debug` → `dist/`. Reload the extension card in
   `chrome://extensions`, then hard-refresh already-open tabs (they keep
   the old content script otherwise).
3. Before committing, run `npm run verify` (full). Locally during work,
   `npm run verify -- --quick` skips only the rebuild. Never pipe a build
   through `| tail`/`| head` — it hides the exit code.
4. `npm run rebuild` is the real production gate (gulp + custom mangler).
   Debug `tsc` can pass code the rebuild rejects, e.g. `let`/`const`
   inside loops captured by a closure — run the full verify once before
   committing, not just `tsc`.
5. `npm run snapshot` checkpoints git SHA/diff, env, and gate results to
   gitignored `.snapshot/` before substantive edits; restore is by checking
   out the recorded SHA, not by the snapshot itself.

## Verification

- `npm run verify` gates, in order: `check-ui-contracts.js`,
  `check-docs.js`, `tests/unit/leader-key-recorder.js`, `tsc`, then
  `rebuild`. CI (`.github/workflows/check.yml`) runs exactly this on push
  and PR, Node 18, `npm ci`.
- Edge cases the change names (inputs, orderings, error paths, limits)
  must be run as a test, script, or CLI call after the last edit —
  reasoning a case through is not verification.
- UI changes are verified on the actual surface: rebuilt extension,
  reloaded card, hard-refreshed tab. `npm test` (`gulp test`) runs the
  remaining `tests/unit/*` suites.

## Builds and release

| Command | Output | When |
|---|---|---|
| `npm run debug` | `dist/` (MV3, MinCVer 89) | Day-to-day |
| `npm run rebuild` | production `dist/` | Verify gate |
| `npm run cws` | `surfcast-<version>.zip` | Web Store upload |
| `scripts/make-dist-chrome.sh` | coexisting `dist-chrome/` copy | Running beside official Vimium C |

- `npm run cws` requires a clean tree (it refuses a dirty one so the
  package embeds a real commit) and strips upstream `key`/`update_url`
  from the manifest — CWS rejects a package carrying the upstream key.
- `dist-chrome/` is a copy of `dist/` with the same fields stripped plus
  `chrome://` host permissions removed; the script also fails on empty
  build artifacts (truncated incremental builds persist).
- Keep the shipped extension lightweight: no new runtime deps/assets
  without need; `gulpfile.js` `_clean_build` drops intermediates from
  `dist/`. Other browser variants live in `package.json` scripts
  (`edge`, `mv3-firefox`, `mv2-*`) and are not the default path.

## Docs

- Tracked markdown totals ≤ 700 LOC; `AGENTS.md` ≤ 60, `MODERN_UI.md`
  ≤ 120 — enforced by `scripts/check-docs.js`. New facts go into code,
  types, or a check script, not prose.
- User-facing docs that stay: `README.md`, `PRIVACY-POLICY.md`,
  `LICENSE.txt`, `.github/ISSUE_TEMPLATE/`, `examples/README.md`.
- New `surfcast.css`/theme/command changes must update the enforcing
  check in the same commit (`check-ui-contracts.js`, `check-docs.js`),
  not just the code — contracts are the trap enforcers, see `AGENTS.md`.
