# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with
code in this repository.

## Essential Commands

```bash
deno test --no-prompt --parallel --allow-env --allow-read --allow-write --allow-run  # all tests
deno test packages/enum/   # one package (packages/workflow/ also needs --allow-write --allow-run)
deno task gaps             # tests with coverage analysis
deno task fmt              # format only (the pinned Biome from deno.json)
deno task add              # scaffold a new workspace/package
deno task claude:check     # .claude/ layout check (vendored, scripts/claude-layout)
```

**ALWAYS run `CI_AI=true deno task ci` after any feature, fix or refactor,**
and don't call the work done until it passes. It runs Biome and deno lint,
type checks, doc lint, the publish-readiness checks, the docs-site link check,
the JSR publish dry run and every test with coverage (the full list:
`scripts/ci/main.ts` and `scripts/ci/src/readiness/`).

**Commit gate**: with the hooks on (`deno task hooks`, which installs shims in
the shared `.git/hooks/` and unsets `core.hooksPath`), each worktree's
`.githooks/pre-commit` refuses a commit whose staged tree has no green
`deno task ci` run (markdown-only commits are exempt unless they touch a code
block `deno test --doc` runs; the hook checks their staged copies with Biome
instead, and `deno task fmt <files>` fixes a refused one). Stage first, run the gate, then commit; never
bypass it with `--no-verify`, and never set `core.hooksPath` (it disables the
shims). See CONTRIBUTING.md, "Commit gate".

**AI Mode (`CI_AI=true`)**: Always use the `CI_AI=true` environment variable
when running CI as an AI agent. This mode outputs structured JSON for
programmatic parsing. Every local run (AI or not) allows a dirty worktree: the
JSR publish dry run passes `--allow-dirty`, so staged changes can be gated
before they are committed; only CI (`CI=true`) requires a clean tree.

## Architecture Overview

This is a **Deno workspace monorepo** for the Sekhmet TypeScript framework
collection. The workspace is defined in the root `deno.json` with packages under
`packages/` and build tools under `scripts/`.

Packages (`packages/`) and scripts (`scripts/`, all unpublished), each named
`@sekhmet/<name>`. Details live in each package's `README.md`,
`docs/glossary.md` and decision record (scripts: their `README.md` and
CONTRIBUTING.md), so read those before working in a package. A package's
decision record is its `docs/design/<pkg>.md` and the records scoped to it in
`docs/decisions/`, except `matrix` and the scripts, which have none.
Decisions are managed with hu (`hu decide`, `hu check`; see hu's README). A
prototype has `"publish": false`.

| Package        | Status    | Purpose                                                   |
| -------------- | --------- | --------------------------------------------------------- |
| `atum`         | prototype | Solid-style reactivity on nun: signals, memos, stores     |
| `breaker`      | prototype | a circuit breaker on `machine`, guarding a `Recovery`     |
| `dispatch`     | published | a typed one-shot signal: `AbortController` with a value   |
| `effect`       | published | effects, fibers, continuations, runtime, scheduler        |
| `enum`         | published | the enum framework, `Option`, `Result`, slots and more    |
| `issue`        | published | `Issue`, a coded problem description; a panic's cause     |
| `job`          | published | named jobs run as a dependency graph                      |
| `lifetime`     | published | RAII: a `Resource` starts a `Lifetime`                    |
| `machine`      | prototype | state machines over enums                                 |
| `matrix`       | published | `matrix()`, a Cartesian product for parameterized tests   |
| `nun`          | prototype | synchronous push streams, their graph and tracing         |
| `panic`        | published | `Panic`, the panic runtime and boundary, `Outcome`        |
| `primordials`  | published | foundation primitives; depends on no other package        |
| `schema`       | published | typed validation and transformation                       |
| `seshat`       | prototype | synchronous in-memory transactions                        |
| `thoth`        | prototype | a debug layer for nun: a tracer and a JSON-safe trace     |
| `vow`          | published | `Vow`, a synchronous promise-like value                   |
| `workflow`     | published | `todo`, `unreachable` and invariant checks                |
| `add`          | script    | scaffolds from `scripts/add/templates/` (`deno task add`) |
| `ci`           | script    | the gate (`deno task ci`) and the commit-gate hooks       |
| `compat`       | script    | package tests on other runtimes (`compat:test`)           |
| `compat-smoke` | script    | smoke-tests what's on JSR (`compat:smoke`)                |
| `docs-site`    | script    | the VitePress docs site, deployed with each release       |
| `dv`           | script    | the pinned dv release CLI (`deno task dv <args>`)         |
| `dv-plugin`    | script    | the dv plugin that publishes `packages/*` to JSR          |
| `gen-main`     | script    | generates each main from mini (`deno task gen:main`)      |
| `playground`   | script    | `play:notebook` and `play:link` (CONTRIBUTING.md)         |
| `release`      | script    | the daily or manual release run, never on a merge         |

**Core design principles**: primitives that compose into complex systems; no
external dependencies, only `@std/*` and monorepo code; tree-shakable, with
`main`/`mini` export paths for large features and a flat structure for small
ones (the `patterns` skill, [skills/patterns/](skills/patterns/SKILL.md)); runs in any JavaScript runtime (Deno, Node,
browser); ES modules only.

**Path aliases**: `@~/` is the repository root (globally available); `@/` is
the package-local root (within each package's `deno.json`).

## Code Style

Tabs and double quotes (Biome and `deno.json`); `camelCase` variables and
functions, `PascalCase` types and interfaces, `SCREAMING_SNAKE_CASE`
constants; functions over classes except where needed (`Struct`, `Enum`), and
pure functions over stateful logic. **American English everywhere**: docs,
comments, identifiers, tests and commit messages (readiness
`american-english`; CONTRIBUTING.md, "American English").

## Branches and Pull Requests

Sekhmet follows GitHub Flow. `main` is protected by a ruleset: never push to
it, not even a fast-forward. Every change lands through a pull request,
merged by squash or rebase (no merge commits), once these required checks
pass: `ci`, `validate` (dv-validate) and the seven compat `suite (…)` jobs.
The only direct pusher is the release workflow, which pushes the
`chore(release):` commit and tags with the `DV_PAT` secret. A merge releases
nothing by itself: its Records wait on main for the daily or a manual run. See
CONTRIBUTING.md, "Pull Request Process" and "Releasing".

## Commit Convention

Follow **Conventional Commits** with package scopes:

```txt
type(scope): description

feat(@sekhmet/enum): add eliminate function
test(@sekhmet/enum): add exit tests
chore(@sekhmet/enum): add eliminate mini exports
fix(@sekhmet/primordials): correct Struct type inference
```

**Types**: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`

**Scopes**: the package's or script's name, `@sekhmet/<name>`

## Additional Resources

- **Skills in [skills/](skills/)**, which Claude Code loads on demand when a
  task matches their description (each `SKILL.md` is a table of contents for
  its `reference.md`):
  - `patterns`: implementation patterns (enum narrowing, matching, access
    tiers, struct storage, error handling, main/mini vs. flat)
  - `templates`: code templates for features, tests, enums, Struct wrappers,
    JSDoc and packages
- **Rules in [rules/](rules/)**, loaded by Claude Code: `lessons.md` always;
  the rest only when Claude reads a matching file (their `paths`
  frontmatter):
  - `testing.md`: the testing rules, for `**/*.test.ts` and `tests/**`
  - `packages.md`: package structure, export paths, key primitives,
    TypeScript strictness, adding features and enums, for `packages/**`
  - `scripts.md`: infrastructure conventions, for `scripts/**` and
    `.github/**`
  - `legacy.md`: retired patterns and their replacements, for `packages/**`,
    `scripts/**` and `tests/**`
- **[CONTRIBUTING.md](../CONTRIBUTING.md)**: the contributor guide (structure,
  standards, testing, PR process, releasing)
