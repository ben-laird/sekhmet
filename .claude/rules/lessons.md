# Lessons

Rules learned from corrections in this repo. Each carries a one-line _why_.

- **Agents never rewrite history,** not even a `git reset --soft` on an unpushed
  branch. Add a new commit instead. _Why: an agent soft-reset its branch during
  the 0.1.0 prep (2026-11-16)._
- **Never commit on a red gate; the commit gate hook now enforces it.**
  Stage, run `deno task ci`, and commit only on green: `.githooks/pre-commit`
  refuses a staged tree without a green run (CONTRIBUTING.md, "Commit gate").
  After any fix or `git add`, re-run the gate; a format-then-commit chain
  proves formatting, not lint, types or doc lint. Agents never bypass it with
  `--no-verify`. _Why: fixes were committed on a red gate twice during the
  0.1.0 prep, then three more times in one session, so the prose rule became a
  hook (#27, 2026-11-16)._
- **Tests never provoke an unhandled rejection on purpose,** not even behind a
  runtime guard. The compat shim reports one as an uncaught error on Bun,
  workerd and the browsers, so a green `deno task ci` doesn't prove it's
  portable. Document a lost rejection in TSDoc, and run
  `deno task compat:test <runtime>` for any test that touches async error
  paths. _Why: such a test passed the gate but failed five compat suites on
  #45 (2026-11-17)._
- **Package tests never call Deno-only APIs** (`Deno.inspect`,
  `Deno.Command`, …) without a runtime guard such as
  `ignore: typeof Deno.Command !== "function"`. The compat suite runs every
  package test on seven runtimes, and a green `deno task ci` doesn't prove
  it's portable. _Why: nine schema test files used `Deno.inspect` and failed
  compat on Node and Bun while preparing the 0.1.0 release (2026-11-18)._
- **A closing keyword next to an issue number closes it,** wherever it sits in
  a PR description or commit message, even mid-sentence ("this fixes #105's
  double report"). The keywords are fix/fixes/fixed, close/closes/closed and
  resolve/resolves/resolved. Use one only when the change finishes that issue,
  and write `Refs #N` for partial work. _Why: #116's description closed #105
  while only one of its two holes was fixed; the other moved to #127
  (2026-11-28)._
- **`git cherry-pick`, `revert` and `rebase` commit without the pre-commit
  hook,** so the commit gate never sees their trees (`merge` is gated by the
  `pre-merge-commit` shim). Cherry-pick and revert with `-n`, stage, run
  `deno task ci`, then commit; after a rebase, run the gate on the result
  before pushing. _Why: an agent's plain cherry-pick committed an ungated tree
  while extracting gen-main's variant-payload conversion (2026-11-29)._
- **Agents never write shared scratch files under generic names** (`msg.txt`,
  `msg2.txt`): the session's scratchpad is shared by every agent running in
  parallel. Use a name unique to the agent (prefix it with the branch or agent
  id), or pass a commit message with `-m`. _Why: two parallel agents overwrote
  each other's commit-message files, and a breaker commit landed with the
  machine fix's message (2026-11-29)._
- **When main gains a new CI check, rerun it against every open branch before
  calling it green.** A branch's earlier run doesn't include the check. _Why:
  #267 passed its gate, then failed on #269's link check (2026-11-30)._
- **Prototype on a branch in its own worktree, not in `playground/` or a
  scratch folder.** Commit early and often, each commit on a green gate. Stub
  unfinished code with `@sekhmet/workflow`'s `todo`/`unimplemented`: list each
  `todo` in `scripts/ci/src/readiness/allowlisted.ts` while prototyping, and
  remove the entries before the branch becomes a PR. A candidate that can't
  pass the gate is kept as a patch on its issue. Back out an approach with a
  revert commit, so the history records what was rejected. `playground/` is
  for trying out an API while an agent builds it in a worktree. _Why: the owner
  wants prototypes version-controlled so earlier edits can be recovered
  (2026-11-21); #279's and #285's candidates were left uncommitted, in a
  worktree and a scratch folder (2026-12-01)._
- **A test that creates a git repository sets `maintenance.auto=false` in
  it.** `git commit` and `git merge` otherwise start a detached
  `git maintenance run --auto` that can still be writing into the repository
  when the test removes it, and the removal fails with os error 66. _Why: the
  commit gate's tests flaked this way at least seven times before #132's fix
  (2026-11-28 to 2026-12-01)._
- **A rule decided in a package's decision record also goes in `legacy.md` or
  the `patterns` skill** (`.claude/skills/patterns/reference.md`): `legacy.md`
  loads as a rule for code paths, and the skill loads on demand when a task
  matches it (`rules/packages.md` points to it); a decision record alone
  doesn't reach agents. Before adding a type-level device (a phantom member, a brand, a
  helper type), check `docs/decisions/` for one that was retired. _Why: enum
  decision 7 banned compiler-only members such as `"~types"` (2026-12-02), but
  it lived only in enum's record, and the nun redesign reintroduced one that
  two reviews missed (2026-12-08)._
- **Agents write in their own worktrees; the owner dogfoods in the main
  checkout.** The owner prefers that no subagent writes in the main checkout,
  dogfood scenarios included; override it only for a reason you can state.
  The main session may work there, though delegating usually makes that moot.
  To put an agent's work in front of the owner, free its branch once the agent
  has finished (`git worktree remove <tree>`, or
  `git -C <tree> switch --detach`; git won't check out one branch in two
  trees), then `git switch <branch>` in the main checkout, which must be clean.
  Ask first if it's dirty or another session is writing there. _Why: the owner
  couldn't see nun's round-two scenarios under `.claude/worktrees/`
  (2026-12-08), and wants to dogfood in the IDE without agents writing there
  (2026-12-09)._
- **Sekhmet writes American English,** in docs, comments, identifiers, tests
  and commit messages: color, behavior, canceled, "the other way around".
  Readiness `american-english` flags British spellings in `.ts` and `.md`
  files, `.claude/` included; commit messages it can't see, so check those
  yourself. _Why: the owner caught the British spellings of color and "the
  other way around" in the docs (#351, 2026-12-13)._
