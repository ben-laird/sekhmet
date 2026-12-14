# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with
code in this repository.

## Essential Commands

### Running Tests

```bash
# Run all tests
deno test --no-prompt --parallel --allow-env --allow-read --allow-write --allow-run

# Run tests with coverage analysis
deno task gaps

# Run tests for specific package (packages/workflow/ also needs
# --allow-write --allow-run)
deno test packages/enum/

# Run a single test file
deno test packages/enum/src/core/mini/eliminate.test.ts
```

### Code Quality

```bash
# **ALWAYS run this after making changes to verify your work**
CI_AI=true deno task ci

# This runs ALL quality checks (full list: scripts/ci/main.ts and
# CONTRIBUTING.md, "Documenting your change" and "Testing Guidelines"):
# Biome format and lint, deno lint (sekhmet/room-to-breathe, scripts/ci/src/lint/;
# deno lint --fix), type check, one doc lint over every package's export set,
# publish readiness (scripts/ci/src/readiness/: package files, module docs,
# README examples, imports and specifiers, Given/When/Then, test-forms,
# assertion-messages, glossary, american-english, module-state, todo,
# as-casts; known failures in allowlisted.ts, dropped after a migration by
# `deno task readiness:ratchet`), the docs-site dead-link check
# (`deno task docs:assemble --check`), the JSR publish dry run (slow types),
# and all tests with coverage

# For manual formatting only (the pinned Biome from deno.json):
deno task fmt
```

**IMPORTANT**: After implementing any feature, fix, or refactor, you MUST run
`CI_AI=true deno task ci` to verify your work passes all checks before
considering the task complete.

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

**Handling CI Failures**: If CI fails:

- **Analyze the failure**: Test failures, type errors, or lint issues may reveal
  bugs in your implementation OR in existing code
- **Don't assume you're wrong**: CI failures might catch mistakes in the
  original codebase that your changes exposed
- **Fix the root cause**: Whether it's your new code or a pre-existing bug,
  address the actual issue rather than working around it
- **Communicate findings**: If CI reveals issues in existing code, explain what
  you found and what you're fixing

### Package Management

```bash
# Add a new workspace/package
deno task add
```

## Architecture Overview

### Monorepo Structure

This is a **Deno workspace monorepo** for the Sekhmet TypeScript framework
collection. The workspace is defined in the root `deno.json` with packages under
`packages/` and build tools under `scripts/`.

Packages (`packages/`) and scripts (`scripts/`, all unpublished), each named
`@sekhmet/<name>`. Details live in each package's `README.md`,
`docs/glossary.md` and decision record, `docs/decisions/<pkg>.md` (scripts:
their `README.md` and CONTRIBUTING.md), so read those before working in a
package. A prototype has `"publish": false`.

| Package        | Status    | Purpose                                                               | Decision record  |
| -------------- | --------- | --------------------------------------------------------------------- | ---------------- |
| `atum`         | prototype | Solid-style reactivity (signals, memos, effects, stores) on nun       | `atum.md`        |
| `breaker`      | prototype | a circuit breaker on `machine`, guarding a `Recovery`                 | `breaker.md`     |
| `dispatch`     | published | a typed one-shot signal: `AbortController` with a value               | `dispatch.md`    |
| `effect`       | published | effects, fibers, continuations, runtime and scheduler                 | `effect.md`      |
| `enum`         | published | the enum framework, `Option`, `Result`, `Poll` and the rest, slots    | `enum.md`        |
| `issue`        | published | `Issue`, a coded description of a problem; a panic's cause            | `issue.md`       |
| `job`          | published | named jobs run as a dependency graph                                  | `job.md`         |
| `lifetime`     | published | RAII: a `Resource` starts a `Lifetime`, torn down in reverse          | `lifetime.md`    |
| `machine`      | prototype | state machines over enums                                             | `machine.md`     |
| `matrix`       | published | `matrix()`, a Cartesian product for parameterized tests               | none             |
| `nun`          | prototype | synchronous push streams: channels, combinators, graph, tracing       | `nun.md`         |
| `panic`        | published | `Panic`, the panic runtime and boundary, `Outcome`                    | `panic.md`       |
| `primordials`  | published | foundation primitives (`Struct`, `sealer`); depends on no package     | `primordials.md` |
| `schema`       | published | typed validation and transformation; Standard Schema bridge           | `schema.md`      |
| `seshat`       | prototype | synchronous in-memory transactions any resource joins                 | `seshat.md`      |
| `thoth`        | prototype | a debug layer for nun: a tracer and a JSON-safe trace                 | `thoth.md`       |
| `vow`          | published | `Vow`, a synchronous promise-like value                               | `vow.md`         |
| `workflow`     | published | `todo`, `unreachable` and invariant checks that panic with an issue   | `workflow.md`    |
| `add`          | script    | scaffolds a workspace from `scripts/add/templates/` (`deno task add`) | none             |
| `ci`           | script    | the gate (`deno task ci`) and the commit-gate hooks                   | none             |
| `compat`       | script    | package tests on other runtimes (`deno task compat:test`), not in ci  | none             |
| `compat-smoke` | script    | smoke-tests what's on JSR (`compat:smoke`, by `compat-smoke.yml`)     | none             |
| `docs-site`    | script    | the VitePress docs site, deployed with each release run               | none             |
| `dv`           | script    | the pinned dv release CLI, run frozen (`deno task dv <args>`)         | none             |
| `dv-plugin`    | script    | the dv plugin that versions and publishes `packages/*` to JSR         | none             |
| `gen-main`     | script    | generates each main `main/mod.ts` from mini (`deno task gen:main`)    | none             |
| `playground`   | script    | `deno task play:notebook` and `play:link` (CONTRIBUTING.md)           | none             |
| `release`      | script    | the daily or manual release run (`release.yml`), never on a merge     | none             |

### Core Design Principles

1. **Primitive-driven development**: Start with simple primitives that compose
   into complex systems
2. **Zero external dependencies**: Only uses Deno standard library (`@std/*`)
   and internal monorepo code
3. **Tree-shakable architecture**: Packages use `main`/`mini` export paths for
   large features; small features use a flat structure (see [patterns.md](patterns.md))
4. **Environment-agnostic**: Code runs in any JavaScript runtime (Deno, Node,
   browser)
5. **ESM-native**: Exclusively uses ES modules

### Package Structure Pattern

Large features use a dual-export `main`/`mini` structure. Small features (one or
two files) use a flat structure with no split. See [patterns.md](patterns.md) for
the full decision guide.

**Large feature (main/mini split):**

```txt
package-name/
├── src/
│   ├── core/
│   │   ├── main/mod.ts    # Full-featured "kitchen sink" exports
│   │   └── mini/          # Tree-shakable individual exports
│   │       ├── mod.ts     # Collects all mini exports
│   │       └── feature.ts # Individual feature export
│   ├── feature1/
│   │   ├── main/mod.ts
│   │   └── mini/
│   └── feature2/
├── deno.json              # Package config with dual export paths
└── mod.ts                 # Top-level re-export
```

**Small feature (flat, no split):**

```txt
package-name/
├── src/
│   └── feature/
│       ├── mod.ts          # Single barrel re-export
│       └── feature.ts      # Implementation
├── deno.json
└── mod.ts
```

**Export path convention**:

- `@sekhmet/package` → full kitchen sink, only where features don't collide
  (enum and primordials have no root export; import a feature subpath)
- `@sekhmet/package/feature` → full feature exports (main/mini or flat)
- `@sekhmet/package/feature/mini` → tree-shakable feature exports (main/mini only)
- `@sekhmet/package/feature/mini/function` → individual functions (main/mini only)

### Key Primitives

Detail and examples: [patterns.md](patterns.md) ("Access tiers", struct
storage, enum narrowing) and [templates.md](templates.md).

- `Struct<T>` (`@sekhmet/primordials/struct`): tier-2 storage, one value's params
  under the registered struct key, read with `getStructParams`. Its params are
  subtle API, readable and writable by any code, so never the home of a
  package's intrinsics.
- `sealer<T>()` (`@sekhmet/primordials/seal`): tier 3. Each package keeps its
  sealers private; a value holds one `Sealed` box in its `sealed` slot, filled
  with `sealInto({ target, box })` (never `this[sealed] = …`: `readonly`
  doesn't stop a write), and an entry point unseals a caller's value before
  trusting it.
- `Panic<T>`, `panic()`, `panicWithoutCause()`: the throw for a broken
  invariant; import them from `@sekhmet/panic` unless the package sits below
  it.
- `Enum<T>` (`@sekhmet/enum`): built on `Struct`; variants are tuples,
  `[kind: K]` or `[kind: K, value: V]`, narrowed with `Isolate<T, K>`,
  `Eliminate<T, K>` and `Split<T>`.

### Path Aliases

- `@~/`: Repository root (globally available)
- `@/`: Package-local root (within each package's `deno.json`)

## TypeScript Configuration

This codebase uses **maximum TypeScript strictness**:

```json
{
	"strict": true,
	"exactOptionalPropertyTypes": true,
	"useUnknownInCatchVariables": true,
	"noImplicitOverride": true,
	"noUncheckedIndexedAccess": true,
	"isolatedDeclarations": true
}
```

**Critical**: All code MUST compile with `isolatedDeclarations: true`. This
means:

- All exported functions need explicit return types
- All exported variables need explicit type annotations
- No inferred types on public API boundaries

## Code Style

- **Indentation**: Tabs (configured in Biome and `deno.json`)
- **Quotes**: Double quotes for strings
- **Naming**:
  - `camelCase` for variables and functions
  - `PascalCase` for types and interfaces
  - `SCREAMING_SNAKE_CASE` for constants
- **Spelling**: American English everywhere: docs, comments, identifiers,
  tests and commit messages (readiness `american-english`; CONTRIBUTING.md,
  "American English")
- **Prefer functions over classes** except when needed (like `Struct` or `Enum`)
- **Pure functions over stateful logic**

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

## Infrastructure Code Conventions

Code in `scripts/`, CI configuration, and other infrastructure has **relaxed
conventions** compared to published packages:

- **No package structure requirements**: Infrastructure code doesn't need to
  follow the `main/`/`mini/` pattern
- **No export conventions**: Scripts don't need dual export paths or specific
  export patterns
- **Backwards compatibility not required**: Breaking changes to internal tooling
  are acceptable
- **Pragmatic over pure**: Use classes, state, or any patterns that make the
  tool easier to maintain
- **Dependencies allowed**: Infrastructure can use external dependencies if they
  improve maintainability
- **TypeScript strictness still applies**: Infrastructure must still compile
  with the global strict TypeScript settings (including `isolatedDeclarations`),
  but the architectural constraints and API design principles for packages don't
  apply

**Still required for infrastructure**:

- Pass `deno task ci` checks (formatting, linting, tests)
- Clear code that future maintainers can understand
- Tests for complex logic
- Conventional commit messages

Infrastructure exists to support package development—optimize for
maintainability and developer experience over architectural purity.

## Adding New Features

When adding new functionality to a package, first decide the structure (see
[patterns.md](patterns.md) — "When to use main/mini split vs. flat structure").

**For features using a main/mini split:**

1. **Add to `mini/` first**: Create the individual export in
   `src/feature/mini/function.ts`
2. **Export from `mini/mod.ts`**: Re-export from the mini barrel file
3. **Regenerate main**: Run `deno task gen:main` (main is generated from mini;
   never edit a generated `main/mod.ts`) and commit it with the mini change
4. **Update package `deno.json`**: Add explicit export path if it's a new mini
   entry point
5. **Write tests**: Place `function.test.ts` next to `function.ts`
6. **Document**: Add JSDoc comments to all exported functions and types, and
   update the README, guides, glossary and decision record of every public
   surface you change in the same PR (CONTRIBUTING.md, "Documenting your
   change")

**For flat features (no main/mini split):**

1. **Create `src/feature/feature.ts`**: Implementation file at the feature root
2. **Create `src/feature/mod.ts`**: Barrel re-exporting from the implementation
3. **Update package `deno.json`**: Add `./feature` and `./feature/feature` export paths
4. **Write tests**: Place `feature.test.ts` next to `feature.ts`
5. **Document**: Add JSDoc comments to all exported functions and types, and
   update the README, guides, glossary and decision record of every public
   surface you change in the same PR (CONTRIBUTING.md, "Documenting your
   change")

## Working with Enums

`@sekhmet/enum` is central: see [patterns.md](patterns.md) for narrowing
(`isolate`, `eliminate`, `exit`, `assertIsolated`), matching and the
`Option`/`Result` shape every enum follows.

- An enum never changes; hold it in a slot (`OptionSlot`, `LatchSlot`) to
  replace it ([patterns.md](patterns.md), "Enums are immutable; slots change")

## Testing Guidelines

The rules in full, with examples: CONTRIBUTING.md, "Testing Guidelines" (and
"Tests are exemplary", "Every assertion says what should hold", "A leaking
test fails", "Integration tests").

- **Co-locate unit tests**: `feature.ts` → `feature.test.ts`, importing source
  through `@/`, asserting with `@std/assert`.
- **Integration tests** between a package's own modules go in its `tests/`,
  importing it through its public `@sekhmet/<pkg>/…` specifiers, not `@/`;
  cross-package ones go in the root `tests/` (an unnamed workspace member),
  importing only `@sekhmet/*` and `@std/*`. Keep helpers in `*.test.ts` files
  for now (readiness reads other files there as package source).
- **Given/When/Then comments in every test** (`deno task ci` enforces them on
  every `Deno.test` and `t.step`; a marker covers its block and nested steps),
  each with a blank line before it unless it opens its block.
- **Tests are exemplary**: incidental setup in helpers named for their intent,
  the call under test inline, a `/** … */` file doc comment before the
  imports.
- **A should-string message on every assertion**, with a blank line before
  it; `assertThrows` and `assertRejects` take it fourth (the third is the
  error-text matcher).
- **Name magic values**: a literal the behavior depends on, or one used more
  than once in a test, is a doc-commented `SCREAMING_SNAKE_CASE` constant at
  the top of that test.
- **Tests use their package's forms**: a mini test mini values, imports,
  `@sekhmet/matrix/mini` and `@sekhmet/panic/mini`; a main test (and an
  unsplit package, and the root `tests/`) main ones; only a namespace import
  of the other form (readiness `test-forms`).
- **Sanitizers are on**: a test that leaks a timer or an open file fails; fix
  the leak at its cause.

```ts ignore
Deno.test("feature does something", () => {
	// Given: initial state or setup
	const input = createInput();

	// When: action being tested
	const result = feature(input);

	// Then: expected outcome
	assertEquals(result, expected, "feature should return the expected value");
});
```

## Additional Resources

- **[patterns.md](patterns.md)**: implementation patterns (enum narrowing,
  matching, access tiers, struct storage, error handling, main/mini vs. flat)
- **[templates.md](templates.md)**: code templates for features, tests, enums,
  Struct wrappers, JSDoc and packages
- **[CONTRIBUTING.md](../CONTRIBUTING.md)**: the contributor guide (structure,
  standards, testing, PR process, releasing)
