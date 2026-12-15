# Contributing to Sekhmet

Thank you for your interest in contributing to Sekhmet! This guide will help you
get started and understand the project conventions.

## Table of Contents

- [Standards & Conventions](#standards--conventions)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Commit Guidelines](#commit-guidelines)
- [Pull Request Process](#pull-request-process)
- [Releasing](#releasing)
- [Adding New Packages](#adding-new-packages)

## Standards & Conventions

This project follows established industry standards and conventions:

### Version Control & Releases

- **[Conventional Commits](https://www.conventionalcommits.org/)** - Structured
  commit messages for clear history and automated changelog generation
- **[Semantic Versioning](https://semver.org/)** - Version numbering scheme
  (MAJOR.MINOR.PATCH)
- **[dv](https://jsr.io/@dv-cli/dv)** - Records drive versions, changelogs and
  JSR releases (see [Releasing](#releasing))

### Code Quality

- **[Biome](https://biomejs.dev/)** - Fast formatter and linter for JavaScript
  and TypeScript
  - Configured in [biome.json](biome.json)
  - Enforces consistent formatting and code quality rules
- **[TypeScript Strict Mode](https://www.typescriptlang.org/tsconfig#strict)** -
  Maximum type safety with additional strict compiler options
- **[isolatedDeclarations](https://www.typescriptlang.org/tsconfig#isolatedDeclarations)** -
  Explicit type annotations for better compatibility

### Documentation

- **[JSDoc](https://jsdoc.app/)** - Inline code documentation for functions and
  types
- **[Markdown](https://commonmark.org/)** - CommonMark specification for all
  documentation files

### Module System

- **[ES Modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)** -
  Native JavaScript module system (ESM)
- **[Deno Workspaces](https://docs.deno.com/runtime/fundamentals/workspaces/)** -
  Monorepo management

### Testing Framework

- **[Deno Test](https://docs.deno.com/runtime/fundamentals/testing/)** -
  Built-in test runner with coverage support
- **[Behavior-Driven Development (BDD)](https://en.wikipedia.org/wiki/Behavior-driven_development)** -
  Tests use Given-When-Then structure for clarity

All contributions must adhere to these standards. The CI pipeline aims to
enforce compliance automatically.

## Getting Started

Sekhmet is a collection of frameworks for type-safe, composable development.
Before contributing:

1. Read the main [README.md](README.md) to understand the project philosophy
2. Explore existing packages to understand the patterns
3. Check open issues for tasks that need help

## Development Setup

### Prerequisites

- [Deno](https://deno.land/) (latest version recommended)
- Git

### Initial Setup

1. Fork and clone the repository:

   ```bash
   git clone https://github.com/YOUR_USERNAME/sekhmet.git
   cd sekhmet
   ```

2. The project uses Deno workspaces. All dependencies are managed through
   [deno.json](deno.json).

3. Turn on the [commit gate](#commit-gate) for your clone:

   ```bash
   deno task hooks
   ```

4. Run CI checks to ensure everything works:

   ```bash
   deno task ci
   ```

### Playground

`playground/` at the repository root is gitignored and never checked by
`deno task ci`, so keep scratch scripts, tests and notebooks there. Your editor
still covers it: the Deno language server (hovers, completions, type errors,
Deno's lint) and Biome (formatting, lint, organize imports) both see the
folder. Imports of `@sekhmet/*` resolve to the checked-out source, so you are
always playing with the current branch (or, after `deno task play:link`, with a
worktree's):

```bash
deno run playground/try.ts         # any script that imports @sekhmet/*
deno check playground/try.ts       # type-check it
deno test playground/              # run the Deno.test files in it
deno lint playground/              # Deno's lint rules
deno task fmt playground/          # format and lint-fix it with Biome
```

Playground tests are ordinary `Deno.test` files (`playground/try.test.ts`)
that import `@std/assert`, `@std/testing` and `@sekhmet/*` as the packages'
own tests do; `deno test playground/try.test.ts` runs one. They are scratch, so
the Given/When/Then comments the gate requires elsewhere are up to you.

The gate stays off it in two ways: Biome, `deno check`, `deno lint` and
`deno test` run over the paths git does not ignore
(`scripts/ci/gate-files.ts`; `deno test` gets the top-level directories they
live in, so its own discovery and the `deno.json` excludes still apply inside
them), and the publish-readiness scans skip it. `deno.json` excludes nothing
for it, so the commands above, and the editor, treat it like any other folder.

- **`deno task play:notebook`** copies a starter notebook to
  `playground/start.ipynb` (it never overwrites yours). Open it in VS Code with
  the Jupyter extension and pick the Deno kernel; if the kernel isn't listed,
  run `deno jupyter --install` once.
- **`deno task play:link <target>`** points `playground/` at another tree's
  packages, so you can dogfood a worktree's branch without switching the main
  checkout (see below).

#### Dogfooding a worktree

Your editor's `playground/` lives in the main checkout, but the branch you want
to try often lives in a worktree (`.claude/worktrees/…`). `play:link` writes a
`playground/deno.json` that links every `@sekhmet/*` package to that tree, so
hovers, completions and the `deno` commands in `playground/` use its source
(see "Which commands follow the link" below):

```bash
deno task play:link refactor/schema-declarative  # the worktree on that branch
deno task play:link ../some/checkout             # any checkout, by path
deno task play:link main                         # back to this checkout
deno task play:link                              # what is linked, and is it still there?
deno task play:link off                          # back to the root workspace
```

- **A target** is `main` (or `checkout`) for this clone's own checkout, a
  branch name for the worktree that has it checked out (it lists the branches
  that have one when yours does not), or a path starting with `/`, `.` or `~`.
  It works the same run from the main checkout or from any worktree, and always
  writes the main checkout's `playground/deno.json`.
- **The file is not a workspace member**, so Deno treats `playground/` as a
  standalone project and prints
  `Warning: config file …/playground/deno.json is not a member of the workspace … Ignoring the parent workspace config.`
  That warning is expected while linked. The root workspace no longer applies
  there, so `play:link` copies the target root `deno.json`'s other `imports`
  (`@std/assert`, `@std/testing`, `@~/`, …) into the file, rebasing relative
  paths onto `playground/`.
- **It owns what it writes**: the `@sekhmet/*` entries of `imports` (one
  `jsr:` specifier per package, which `links` overrides, so unpublished
  packages work too), the root imports it copied, `links` (every package of the
  target, relative to `playground/`), and `compilerOptions` (copied from the
  target's root `deno.json`, so strictness matches). It records the root
  imports it copied under a `playLink` key, so a relink or `off` removes
  exactly those. An import you set yourself keeps your value and is never
  recorded, and every other key you add is kept on relink and on `off`; `off`
  deletes the file only when nothing of yours is left in it.
- **Which commands follow the link** depends on where Deno looks for a
  config. `deno test`, `deno check` and `deno info` start from the current
  directory; `deno run` and `deno lint` start from the file. So run from inside
  the playground (`cd playground && deno test`), where every command uses the
  link. From the repository root, `deno run playground/try.ts` and
  `deno lint playground/` use the link, but `deno test playground/` and
  `deno check playground/try.ts` use the root workspace (this checkout's
  packages) unless you pass `--config playground/deno.json`.
- **Restart the Deno language server after switching** (VS Code:
  `Deno: Restart Language Server`) so it resolves through the new `links`.
- **Worktrees go away after their branch merges.** `deno task play:link` with no
  target reports links whose directories no longer exist; relink with
  `deno task play:link main` or drop the link with `off`.

#### Using your checkout from another Deno project

To try the packages in another Deno project, point its `deno.json` `links` at
your checkout. The `imports` keep their `jsr:` specifiers; `links` overrides
them with the local source, and works for unpublished packages too:

```json
{
	"imports": {
		"@sekhmet/schema": "jsr:@sekhmet/schema@^0.1.0"
	},
	"links": [
		"../sekhmet/packages/schema",
		"../sekhmet/packages/enum",
		"../sekhmet/packages/primordials"
	]
}
```

- **Link every sibling a linked package depends on**, or its `@sekhmet/*`
  imports go to JSR instead: `schema` needs `enum` and `primordials`.
- **Links follow your checkout's current branch.** Switching branches in the
  sekhmet repo changes what the other project runs.

## Project Structure

```txt
sekhmet/
├── packages/         # Framework packages
│   ├── atum/         # Fine-grained reactivity on nun: realm, signal, memo, effect (prototype, unpublished)
│   ├── breaker/      # Circuit breaker on machine, and the Recovery it guards (prototype, unpublished)
│   ├── dispatch/     # Typed one-shot signals (DispatchController, DispatchSignal)
│   ├── effect/       # Effect system (effects, fibers, runtime, scheduler)
│   ├── enum/         # Enum framework (core, option, option-slot, result, either, failure-mode, latch, latch-slot, poll, ordering, control-flow)
│   ├── issue/        # Issues that describe a problem (code, message, hint, docs, value)
│   ├── job/          # CI-runner-style job graphs (plans, runIf conditions, typed outcomes)
│   ├── lifetime/     # RAII: Resource (init/deinit) and Lifetime ownership trees
│   ├── machine/      # State machines over enums (prototype, unpublished)
│   ├── matrix/       # Cartesian-product test case generation
│   ├── nun/          # Synchronous push streams: Sender, Receiver, combinators, schedulers (prototype, unpublished)
│   ├── panic/        # The panic runtime and Outcome (hook, catchUnwind); re-exports Panic
│   ├── primordials/  # Core primitives (Struct, sealer, Subtle, Panic, scoping helpers)
│   ├── schema/       # Typed validation and transformation (Schema, composites, algebra)
│   ├── seshat/       # Synchronous transactions: an undo log, commit hooks, savepoints (prototype, unpublished)
│   ├── thoth/        # A debug layer for nun: traces of what a graph did (prototype, unpublished)
│   ├── vow/          # Synchronous promise-like values
│   └── workflow/     # Workflow helpers (todo/unimplemented, unreachable, invariant checks)
├── tests/            # Cross-package integration tests (an unnamed workspace member)
├── scripts/          # Build and development scripts
│   ├── add/          # Package scaffolding tool (deno task add)
│   ├── ci/           # CI workflow runner (deno task ci)
│   ├── claude-layout/ # Vendored .claude/ layout checker (deno task claude:check)
│   ├── dv-plugin/    # dv plugin: versions and publishes packages/* to JSR
│   └── release/      # Release driver run by .github/workflows/release.yml
├── .dv/              # dv config and pending Records
├── deno.json         # Workspace configuration
├── biome.json        # Linter/formatter config
├── LICENSE.md        # MIT license
└── README.md
```

### Package Structure

Each big package (any package with multiple feature exports and large classes)
follows this structure. Large features use a `main/`/`mini/` split; small
features (one or two files) use a flat structure with just a `mod.ts`:

```txt
package-name/
├── src/
│   ├── large-feature/
│   │   ├── main/        # Full-featured exports (large features only)
│   │   └── mini/        # Tree-shakable minimal exports (large features only)
│   ├── small-feature/
│   │   ├── mod.ts       # Flat barrel (small features — no main/mini split)
│   │   └── feature.ts   # Implementation
│   └── ...
├── tests/               # Integration tests between the package's modules
├── deno.json            # Package configuration
└── README.md
```

Medium-sized packages (any package with multiple feature exports) follow this
structure:

```txt
package-name/
├── src/
│   ├── feature-name/
│   │   ├── mod.ts       # Exports
│   │   ├── mod.test.ts  # Tests
│   │   └── ...
│   └── ...
├── deno.json            # Package configuration
└── README.md
```

Small packages will follow this structure:

```txt
package-name/
├── mod.ts               # Exports
├── mod.test.ts          # Tests
├── deno.json            # Package configuration
└── README.md
```

When in doubt, start with a small package, and start writing code in a
`mod.test.ts` file right next to your tests. Soon, you'll get a big enough file
that your main code you can move to a `mod.ts` file, and your tests will already
be written for you!

If you have multiple related `mod.ts` files written like this, refactor to the
medium-sized configuration. Then, if you have big enough features, refactor to
the big package configuration.

## Coding Standards

### TypeScript Configuration

We use the strictest TypeScript settings:

- `strict: true`
- `exactOptionalPropertyTypes: true`
- `useUnknownInCatchVariables: true`
- `noImplicitOverride: true`
- `noUncheckedIndexedAccess: true`
- `isolatedDeclarations: true`

All code must compile with these settings.

### Code Style

- **Formatting**: We use tabs for indentation (configured in Biome)
- **Quotes**: Double quotes for strings
- **Imports**: Use path aliases (`@~/` for root, `@/` within packages)
- **Naming**:
  - `camelCase` for variables and functions
  - `PascalCase` for types and interfaces
  - `SCREAMING_SNAKE_CASE` for constants
- **Spelling**: American English is required everywhere (see
  [American English](#american-english))

### American English

Sekhmet writes American English: docs, comments, identifiers, tests and
commit messages. Write color, behavior, canceled, labeled, recognize and
normalized, and "the other way around". Words that are American too stay
as they are: cancellation, round trip, realistic, toward and towards.

`deno task ci` checks spelling with the readiness check `american-english`
(`scripts/ci/src/readiness/american-english.ts`). It reads every `.ts` and
`.md` file the gate reads, the agent docs' markdown in `.claude/` included
(`CLAUDE.md`, `skills/`, `rules/`), and flags each British spelling from its word
list, matched whole and case-insensitively, with the American form to write
instead. It splits identifiers into words first, so a British word inside
`camelCase` or `SCREAMING_SNAKE_CASE` is caught, while a longer word that
only starts like a listed one (cancellation, realistic, precise) is not.
The list covers the `-our` words, the `-ise`, `-isation` and `-yse` forms
that are `-ize`, `-ization` and `-yze` in American English, a doubled `l`
before an ending, and single words such as the British spellings of
center, license, catalog, gray, while, among, learned and spelled, plus
the British form of the idiom "the other way around".

- **Not checked:** `CHANGELOG.md` files (release history), files in
  dot-directories other than `.claude/` (`.scratch/`, `.git/`), agent
  worktrees (`.claude/worktrees/`), `playground/`, the
  assembled docs site (`scripts/docs-site/content/`), and the check's own
  word list and test, which name British forms on purpose.
- **Quoting another tool:** a name another tool spells the British way
  (GitHub Actions' `if: cancelled()`) goes in the check's
  `EXTERNAL_NAMES`, which lets that exact text through and nothing else.
- To fix a finding, write the American form it names. To flag a new word,
  add it to the word list with its American form; the test that every
  American form passes keeps the list honest.

### Format and Lint

Run Biome (the version pinned in `deno.json`) to format and lint your code:

```bash
deno task fmt
```

Or use your editor's Biome integration.

### Core Principles

1. **Zero external dependencies**: Only use code within this monorepo for source
   code. You may use any dependencies necessary for test code; be sure to check
   the root `deno.json` for all external dependencies included, as you might
   find one that suits your needs already installed.
2. **Environment-agnostic**: Source code should work in all JavaScript runtimes.
   Test code only needs to work in Deno.
3. **Type-safe**: Leverage TypeScript's type system maximally
4. **Composable**: Design primitives that can be combined
5. **Tree-shakable**: Provide `mini` variants with granular exports
6. **ESM-native**: Use ES modules exclusively

### Architecture Patterns

- Start with simple primitives
- Build complex functionality through composition
- Avoid classes when functions suffice
- Prefer pure functions over stateful logic
- Export both "kitchen sink" and individual functions

#### Main is generated from mini

Write the functional API in `mini/`. The method-chaining `main/` API
(`Some(1).map(f).unwrapOr(0)`) is generated from it by `scripts/gen-main`;
generated files start with `// GENERATED by scripts/gen-main — do not edit`.

1. Write or change the mini function, with JSDoc.
2. Run `deno task gen:main`.
3. Commit the mini change and the regenerated `main/mod.ts` files together.

`deno task gen:main --check` fails, listing the stale files, when a checked-in
main module no longer matches its mini source. A new feature opts in with an
entry in `scripts/gen-main/src/config.ts`. A feature with no class of its own
(say, constructors for another feature's class) leaves out `primary`: its main
module re-declares each function returning a `wraps` target so it returns that
target's main class, and re-exports the rest.

**Main and mini behave the same, except for the values they hand out,** which is
the documented difference: the class of each, and so a new object where one is
converted, and an adapter in place of a callback whose arguments are. Timing,
order, steps, call counts, laziness, throws, reporting and the types a call
infers are all the same, because of Hyrum's law: any observable behavior will be
depended on by someone. A main method that shares a type parameter with its
argument is mini's own signature with `self` as `this` (gen-main's `joint`;
the patterns skill, "Joint type parameters"), and an `infers-as-mini.test.ts` writes its
calls through both forms.
Converting may take time. Where the generator's conversion would add more than
that, write the main function by hand and borrow it, and test the two forms side
by side (effect's `joinEffect`). See [the patterns skill](.claude/skills/patterns/reference.md), "What a
package hands out", for what still breaks the rule (#281). _Decided by the owner,
2026-12-01 (#281, #277); types included (#237)._

Mini functions that operate on a primary class instance name their first
parameter `self`. That is the signal that the function becomes a method on
the main class:

```ts ignore
// mini: free function with self
export function cancel<I, T, E>(self: Fiber<I, T, E>): void { … }

// main (generated): instance method delegating to mini
export class Fiber<I, T, E> extends mini.Fiber<I, T, E> {
  cancel(): void { mini.cancel(this); }
}
```

Functions whose first parameter is typed as a _different_ class (e.g. `fork`
takes `self: Runtime`, not `self: Fiber`) are not methods. When such a
function, or a method, returns the primary type, main returns the main class
(converted with its static `fromMini`), so calls keep chaining. See
[the patterns skill](.claude/skills/patterns/reference.md) for the full contract.

A class feature can also take methods from another feature's mini barrel
with `borrows` in its config entry, for a function that belongs to that
feature but reads best chained (`@sekhmet/schema`'s `Schema` takes
`optional`, `nullable` and `array` from composites). A borrowed function
takes `self` first, like any method's, or names the `field` of its single
options object that the receiver fills (`array({ item })` becomes
`.array()`, a method with no arguments). The generated module imports the
barrel as a namespace, and borrowed examples are rewritten to method form.
A borrow whose functions another entrypoint than `<entrypoint>/mini` exports
(effect's main `joinEffect`, from `@sekhmet/effect/concurrency`) names it as its
`specifier`.
When the function's prose talks about parameters the method doesn't take, a
borrow can give the method its own `doc` (description, params, returns,
example).

A class feature's `fromMini` can convert, not only view: `fromMini:
{ function, module }` names a hand-written converter, and the generated
static takes its overloads and docs, the way a borrow reads a method's
signature, keeps a main instance as it is, and hands any other to it
(nun's `Receiver` makes a mini receiver's ends main with `withMainEnds`).

A field method can also take one argument: `argument` names the other field
of the options object that it fills (`or({ left, right })` with
`field: "left", argument: "right"` becomes `.or(right)`). The argument is
typed by indexing the options type (`OrOptions<I, O, E, J, P, F>["right"]`),
whose type parameters past the class's become the method's own, so they are
inferred from the argument. A borrow with a `property` (`name`, `className`,
`doc`) puts its methods on a generated namespace class instead of the
primary: the primary gets a getter `name` returning a `className` that
holds the instance (`schema.with.or(other)`). Every namespace method needs
its own `doc`, since the function's examples aren't rewritten for it, and
gen-main rejects a getter, class or method name that is already taken.

#### A package hands out main values

A package with no main/mini split hands out main values, and so does a split
package's main: return the main `Option`, `Result`, `Poll`, `Vow` or
`Outcome`, never the mini one, so a main user never reaches for mini.
Parameters keep their mini types, which accept both. See
[the patterns skill](.claude/skills/patterns/reference.md), "What a package hands out" (#109).

#### Every enum is structured like `Option` and `Result`

Every enum has the shape of `Option` and `Result`, whether or not its package
has a main/mini split and whether or not it is exported. Mini holds an
exported `…Variants` type, a class extending `Enum`, a constructor function
per variant (`Some`, `None`), and predicates, accessors and unwraps as
`self`-first functions. An exported enum also gets a main, a class extending
the mini one with methods and `fromMini`, generated by `deno task gen:main`
with `construct: "variant"`; an unexported enum needs no main, since nothing
outside its package can reach it.
Almost every enum gets the `expect…`/`unwrap…` set, with `…Or`/`…OrElse` where
they apply; an exception needs a reason in the package's decision record
(`Vow` has no `unwrap`, since a pending vow has no value). An enum's own
definition (its variants and anything they hold) is built only from mini
enums.

A variant has one name: its kind and its constructor share one PascalCase
name, and its accessor, an `Option` of what the variant holds, is that name
in camelCase (kind `"Registered"`, constructor `Registered(…)`, accessor
`registered(self)`, as `Result`'s `Ok`/`ok` and `Err`/`err`). A variant that
holds nothing has no accessor. Predicates and unwraps carry the variant's
name too (`isX`, `isXAnd`, `expectX`, `unwrapX`, `unwrapXOr`,
`unwrapXOrElse`, and `xOr`, `mapX` and `inspectX` where they exist:
`FailureMode`'s `expectFailedOpen`, `Outcome`'s `isPanickedAnd`), never the
payload's (`expectResidue`, `unwrapValue`); the bare `expect`, `unwrap`,
`map` and `inspect` of an enum with a primary variant, as `Option` and
`Result` have, stay bare. A helper may span variants, named for what the
group means (`JobEnd`'s `isHealthy` and `unmet`, machine `Rejection`'s
`rejectedState`); an accessor for a single variant takes the variant's
name. Two kinds of enum are exempt. One that mirrors
Rust keeps Rust's names: `ControlFlow`'s `breakValue`/`continueValue` and
`Ordering`'s `isLt`/`isEq`/`isGt` and their siblings. An exotic one, whose
constructors don't take one payload per variant (a variant made some other
way, or with no constructor), keeps the names its shape needs: `Vow`, whose
`Pending` comes from `vowWithResolver()` and whose `resolved(value)` and
`value(vow)` stay as they are. Either exception is recorded, with its
reason, in the package's decision record. When two enums in a package share
a variant name, the package's root barrel leaves the colliding constructors
out and exports the classes; import the constructors from each enum's
subpath (job's event constructors come from `@sekhmet/job/event`, since
`JobEnd` has a `Skipped`, `Blocked` and `Canceled` too). See
[the patterns skill](.claude/skills/patterns/reference.md), "Every enum is structured like `Option`
and `Result`" (#110).

#### Enums are immutable; slots change

An enum value never changes: every function on one returns a new value. That
keeps an enum covariant and a narrowing of one true. Something that changes is
a slot, a separate type that holds an enum and replaces it: `OptionSlot` holds
an `Option`, and `LatchSlot` a `Latch`. A slot is
invariant, hands out an immutable snapshot from `state()`, and its own
predicates return booleans that don't narrow. Never write to an enum's
`variant`, and never add a function that changes the enum it is given. `Vow`,
which only goes from pending to resolved, is the recorded exception: its
`isPending` returns a boolean, so no narrowing of one goes stale. Effect's
`FiberState` and `SchedulerState` are tracked by #209. See
[the patterns skill](.claude/skills/patterns/reference.md), "Enums are immutable; slots change" (#98),
for a slot's shape and its type tests.

### Panics and panic boundaries

`throw` means panic. The protocol is in
[`.claude/skills/patterns/reference.md`, "Panics"](.claude/skills/patterns/reference.md#panics); in short, a
panic propagates unless your code runs on a stack nobody's waiting on, and
then the API takes a `PanicBoundary`. When you write an API:

- **Raise with an issue as the cause.** Your panics go through
  `@sekhmet/issue`'s `raiseToPanic` (or `toPanic`), coded
  `<package>/<PascalCase>`, with stable issue wording, runtime values in the
  panic's message via `describeThrown`, and the facts in a `<Code>Info`
  record; guards read the cause issue's code. See
  [`.claude/skills/patterns/reference.md`, "Raising a panic: an issue as the cause"](.claude/skills/patterns/reference.md#raising-a-panic-an-issue-as-the-cause).

- **Take a boundary only where no caller waits.** Running a callback inside
  your caller's call (a combinator, a resolved vow's `map`) takes no runtime
  and lets the panic propagate. Running it later (a listener another party
  triggers, a teardown, a promise continuation) takes
  `panics: PanicBoundary` from `@sekhmet/panic`. Never define your own alias
  for a slice of the runtime, and never take the whole `PanicRuntime` to
  catch: `PanicBoundary` can't replace the hook.
- **Catch only through the boundary.** Call `panics.catchUnwind(work)`: it
  reports once and hands back a `Vow<Outcome<T>>`. "Once"
  is per runtime: a payload that crosses another runtime's boundary is
  reported there too. A throw of anything but a `Panic` is wrapped in one at
  the first boundary, with the thrown value as its `cause`; pass the wrapper
  on, not its `cause`: a primitive thrown raw again is a new panic. Don't
  write a private `try`/`catch` that turns a throw into an `Outcome`
  without reporting it, and don't wrap `catchUnwind` in a package-private
  `guard`.
- **Read sync work at once.** A boundary settles sync work before it
  returns: read it with `expectReady(poll(vow), "…")`. Box a value that may
  be a thenable (`() => ({ value })`) so it isn't adopted.
- **Classify expected failures at the edge.** A rejection is `Panicked`.
  When it is an expected failure, return a `Result`
  (`promise.then(Ok, Err)`): the boundary settles `Ok` with it, an
  `Outcome<Result<T, E>>`, with no conversion. Chain a further fallible
  step with `andThenOk`.
- **Settle a caught panic as `Panicked(payload: unknown)`,** a `Panic`
  whatever was thrown, in an
  `Outcome` or in a `Panicked` variant of your own enum, never as `Err` or
  `Result<_, Panic>`; combinators pass it through.
- **Test async double faults without provoking them.** A hook that throws
  on async work makes an unhandled rejection by design, and tests never
  provoke one (see `.claude/rules/lessons.md`). Hand the boundary a promise
  subclass that keeps the promises its `then` returns, and catch the escaped
  rejection there, as `packages/panic/src/mini/runtime.test.ts` does; then
  run `deno task compat:test node` and `bun`.

### Infrastructure Code Conventions

Code in `scripts/`, CI configuration, GitHub Actions workflows, and other
infrastructure has **relaxed conventions** compared to published packages:

**Relaxed for infrastructure:**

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

**Still required for infrastructure:**

- Pass `deno task ci` checks (formatting, linting, tests)
- Clear code that future maintainers can understand
- Tests for complex logic
- Conventional commit messages

Infrastructure exists to support package development; optimize for
maintainability and developer experience over architectural purity.

#### The vendored `.claude/` layout checker

`scripts/claude-layout/` holds a pinned copy of a shared checker that keeps
`.claude/` to the documented Claude Code layout
(<https://code.claude.com/docs/en/claude-directory>): only known entries,
skills as `skills/<name>/SKILL.md` with documented frontmatter, a `CLAUDE.md`
under 200 lines, and local files gitignored. Run it with
`deno task claude:check`; CI runs it and its test in the `ci` job. It is not
a workspace member, and the root `deno.json` `exclude`, `biome.json` and the
readiness checks' `VENDORED_ROOTS` (`scripts/ci/src/readiness/readiness.ts`)
keep the gate off it, because the copy must stay byte-identical to its source:
never edit or format it, recopy it instead.

## Testing

### Writing Tests

- Place unit tests next to source files: `feature.ts` → `feature.test.ts`
- Put integration tests in a `tests/` directory (see
  [Integration tests](#integration-tests))
- Use Deno's built-in test runner
- Import from `@std/assert` and `@std/testing` (and other dependencies)
- Follow BDD principles using **Given-When-Then** structure

#### BDD Test Structure

We use Behavior-Driven Development with Given-When-Then comments to make tests
clear and maintainable:

```ts ignore
/** How `myFunction` treats its input, case by case. */

import { assertEquals } from "@std/assert";
import { myFunction } from "./feature.ts";

Deno.test("myFunction handles basic case", () => {
	// Given: setup test data and preconditions
	const input = "test";

	// When: execute the behavior being tested
	const result = myFunction(input);

	// Then: assert expected outcomes
	assertEquals(result, expected, "myFunction should return the expected value");
});
```

`deno task ci` enforces this (the Publish Readiness step): every `Deno.test`
and every `t.step` must be covered by `// Given:`, `// When:` and `// Then:`
comments (a bare `// Given` also counts, and `// When/Then:` names two). A
marker covers the block it is written in and every step nested inside it, and
a test is also covered by a marker that each of its steps has. So a test's
shared `// Given:` covers its steps, but a step never borrows a sibling's
markers.

For complex tests with multiple assertions, use nested steps:

```ts ignore
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

Deno.test("Feature behaves correctly", async (t) => {
	// Given: the test data
	const input = setupTestData();

	// When: the operation runs on it
	const result = performOperation(input);

	// Then: the output has the expected type and value
	await t.step("validates output type", () => {
		assertType<IsExact<typeof result, ExpectedType>>(true);
	});

	await t.step("validates output value", () => {
		assertEquals(
			result,
			expectedValue,
			"the output should equal the expected value",
		);
	});
});
```

#### BDD Guidelines

- **Given**: Set up test data, create instances, define preconditions
- **When**: Execute the specific behavior or function being tested
- **Then**: Assert expected outcomes using `assertEquals`, `assertType`, etc.,
  each with a should-string (see
  [Every assertion says what should hold](#every-assertion-says-what-should-hold))
- Use descriptive test names that describe the behavior, not implementation
- Group related assertions using `t.step()` for better test output

#### Tests are exemplary

Tests are examples and examples are tests, so a reader learns the API from
them. A test reads like a short, annotated use of the API: the call it is
about in plain sight, and the plumbing out of the way.

1. **Incidental setup goes into named helpers; the API under test stays
   inline.** Plumbing that isn't the point (pre-tripping a breaker, a
   deferred latch, building a fixture) moves into a function named for its
   intent, such as `breakerOneFailureFromTripping({ threshold, panics, clock })`,
   with TSDoc and object parameters. The call the test is about stays in the
   test body. A helper lives in its test file, or in a shared support module
   once two files need it (`tests/support/` for the root suite).
2. **One Given comment per concept, each short:** `// Given: a breaker one
   failure from tripping`, then `// Given: a quote call that waits until
   canceled`. A Given that needs a paragraph is several Givens. The same
   goes for When and Then where a test has several steps.
3. **A blank line before each Given/When/Then group.** Each `// Given:`,
   `// When:` or `// Then:` comment is preceded by a blank line, unless it
   opens its block.
4. **Why comments where a line's reason isn't visible in the code,** at most
   two lines. They explain intent (an ordering the scenario depends on, a
   bug the line guards against), never narrate what the code does.
5. **A file-level doc comment** at the top of every test file, a `/** … */`
   before the imports: one short paragraph saying what the file shows, and
   for an integration test which packages it exercises, like the
   introduction to a README section. An integration or e2e test's doc
   comment and Given/When/Then comments are published as its Examples page
   on the docs site ([Documenting your change](#documenting-your-change)),
   and the first clause of the doc's first sentence is the page's title, so
   keep that clause short.

Before, the setup buries the scenario, and one Given carries three concepts:

```ts ignore
import { Breaker, consecutiveFailures, failClosed } from "@sekhmet/breaker";
import { fail } from "@sekhmet/breaker/recovery";
import { assert } from "@std/assert";
import { fakeClock, recordingPanicRuntime } from "../support/mod.ts";

Deno.test("a breaker one failure from tripping opens on the next one", async () => {
	// Given: a breaker that trips after three failures, on a fake clock and a
	// recording panic runtime, that has already failed twice, and a guarded
	// call that times out
	const { panics } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({ clock, panics, trips: consecutiveFailures(3) });
	const timingOut = breaker.guard({
		recovery: fail<string, string>("timeout"),
		whenOpen: failClosed,
	});
	for (let failures = 1; failures < 3; failures++) {
		await timingOut.run("ping").wait();
	}
	// When: the call fails once more
	await timingOut.run("ping").wait();
	// Then: the breaker is open
	assert(breaker.isOpen(), "the third failure in a row should open it");
});
```

After, a helper named for its intent does the pre-tripping, the call under
test stays inline, and each concept has its own short Given:

```ts ignore
/**
 * How a `Breaker` trips: consecutive failures of a guarded call open it.
 * Exercises `@sekhmet/breaker` with its recoveries.
 */

import {
	Breaker,
	consecutiveFailures,
	failClosed,
	type GuardError,
} from "@sekhmet/breaker";
import { fail, type Recovery } from "@sekhmet/breaker/recovery";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { assert } from "@std/assert";
import { fakeClock, recordingPanicRuntime } from "../support/mod.ts";

/** A guarded call that always fails with a timeout. */
function timingOutCall(
	breaker: Breaker,
): Recovery<string, never, GuardError<string, never>> {
	return breaker.guard({
		recovery: fail<string, string>("timeout"),
		whenOpen: failClosed,
	});
}

/**
 * A breaker that trips after `threshold` failures in a row, with all but
 * one of them already counted.
 */
async function breakerOneFailureFromTripping({
	threshold,
	panics,
	clock,
}: {
	threshold: number;
	panics: PanicBoundary;
	clock: () => number;
}): Promise<Breaker> {
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(threshold),
	});
	const timingOut = timingOutCall(breaker);
	for (let failures = 1; failures < threshold; failures++) {
		await timingOut.run("ping").wait();
	}
	return breaker;
}

Deno.test("a breaker one failure from tripping opens on the next one", async () => {
	/** How many failures in a row trip the breaker. */
	const THRESHOLD = 3;

	// Given: a breaker one failure from tripping
	const { panics } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = await breakerOneFailureFromTripping({
		threshold: THRESHOLD,
		panics,
		clock,
	});

	// Given: a guarded call that times out
	const timingOut = timingOutCall(breaker);

	// When: the call fails once more
	await timingOut.run("ping").wait();

	// Then: the breaker is open
	assert(
		breaker.isOpen(),
		"the failure that meets the threshold should open it",
	);
});
```

Only the blank lines (3) are machine-checked: in `*.test.ts` files, the
`deno lint` rule `sekhmet/room-to-breathe` requires a blank line before each
Given/When/Then comment that doesn't open its block, and `deno lint --fix`
adds it. A marker is a line comment of its own starting with `Given`, `When`
or `Then` (or a combination such as `When/Then`), followed by a colon or
nothing, as the Given/When/Then readiness check reads it; a comment trailing
a line of code is not one. The rest is a review rule: helpers named for
intent, one concept per Given, why comments and the file-level doc comment
are for the reviewer to check.

#### Tests use the forms their package hands out

Examples and tests are one thing: both are executable examples of a package's
API, so a test uses the API in the form a user of that module would.

- **A mini test uses mini values and mini imports.** A test next to a
  `mini/` module imports from the mini entrypoint
  (`@sekhmet/enum/option/mini`) and builds and compares mini values.
- **A main test uses main values and main imports.** It imports the main
  entrypoint (`@sekhmet/enum/option`) and compares a handed-out value with
  the main constructors (`Some`, `Ok`, `Ready`), since `assertEquals` checks
  the class.
- **A package with no main/mini split is main throughout.** It hands out main
  values (see [A package hands out main values](#a-package-hands-out-main-values)),
  so its tests and examples import and compare main ones.
- **Integration tests in the root `tests/` are main tests.** They use each
  package the way its main users do.
- **Test tooling follows the same rule.** A mini test uses the mini forms of
  the packages it tests with: `@sekhmet/matrix/mini`, and the mini panic
  runtime (`definePanicRuntime` from `@sekhmet/panic/mini`), not those
  packages' roots.
- **No named imports of the other form.** `import { Ok as MiniOk }` beside
  the main `Ok`, or any named import of the other form, means the file
  mixes forms; write it in the one form its module hands out. This holds
  both ways.
- **The one exception: a namespace import of the other form.** A test that
  needs a value of the other form imports that entrypoint as a namespace,
  so every such name reads as what it is. A main test that needs a mini
  value, say to test `fromMini`, writes
  `import * as mini from "@sekhmet/enum/option/mini"` and builds
  `mini.Some(1)`; a mini test that needs a main value writes
  `import * as main from "@sekhmet/enum/option"` (the main entrypoint) and
  builds `main.Some(1)`.

`deno task ci` checks this with the readiness check `test-forms`. Like every
readiness check that landed after the code it covers, it holds new files to
the rule at once and lists the files that predate it in
`scripts/ci/src/readiness/allowlisted.ts`, one entry per file. After
migrating files, run `deno task readiness:ratchet` to drop their entries (a
stale entry fails the gate); an entry is never added to get a new file past
the check.

#### Name magic values

A literal the behavior depends on (a threshold, a timeout, a count), and any
literal used more than once in a test, becomes a named constant at the top of
that test:

```ts ignore
import { assertEquals } from "@std/assert";
import { Some } from "@sekhmet/enum/option";

Deno.test("filter keeps a value over the limit", () => {
	// Given: a limit, and a value over it
	/** The smallest value the filter keeps. */
	const LIMIT = 40;

	/** A value over {@linkcode LIMIT}. */
	const OVER = 42;

	const value = Some(OVER);

	// When: it is filtered against the limit
	const kept = value.filter((n) => n >= LIMIT);

	// Then: it is kept
	assertEquals(kept, Some(OVER), "a value over the limit should be kept");
});
```

- **One constant per value, with a doc comment** saying what the value means
  to the behavior, named in `SCREAMING_SNAKE_CASE`, with a blank line before
  and after it.
- **Scope is per test.** Declare the constants at the top of the test (or
  step) that uses them, not at the top of the file, even when another test
  uses the same value: each test reads as its own spec.
- **Trivial structural literals are exempt** (`0`, `1`, `true`, `false`,
  `""`, `undefined`), unless the behavior depends on them: a test of what a
  zero threshold does names its `0`.

No check reads the names; review does. The blank lines are checked: in
`*.test.ts` files, the `deno lint` rule `sekhmet/room-to-breathe` requires a
blank line between a doc-commented named constant and the statement before it,
and `deno lint --fix` adds it. A leading comment such as `// Given:` belongs
to the statement it sits on (and needs a blank line of its own, see
[Tests are exemplary](#tests-are-exemplary)), and a `// {}` closer directly
under a statement belongs to that statement. The rule lives in `scripts/ci/src/lint/` and is
registered in the root `deno.json`'s `lint.plugins`, so `deno task ci`'s
`deno lint` step runs it. Markdown code blocks are not linted, so there it
stays a review rule.

#### Every assertion says what should hold

Every assertion passes a should-string as its message argument, a sentence
saying what should be true, and assertions are separated by blank lines:

```ts
import { Panic } from "@sekhmet/panic";
import { invariant } from "@sekhmet/workflow/invariant";
import { assertEquals, assertThrows } from "@std/assert";

assertEquals(1 + 1, 2, "1 + 1 should equal 2");

assertThrows(
	() => invariant(1 > 2, { expectedBehavior: "one should exceed two" }),
	Panic,
	"an invariant was violated",
	"a false invariant should panic",
);
```

The message is the last argument, but its position depends on the
assertion. Most take it after the values they compare; `assertThrows`,
`assertRejects` and `assertIsError` take an error class and an error-text
matcher first, so the message is fourth, and the third argument is the text
the error's message must include, not yours. The common ones, as
`@std/assert` 1.0.16 (pinned in `deno.json`) declares them:

| Assertion                                                                         | Signature                              | Message |
| --------------------------------------------------------------------------------- | -------------------------------------- | ------- |
| `assert`, `assertFalse`, `assertExists`                                           | `(actual, msg)`                        | 2nd     |
| `assertEquals`, `assertNotEquals`, `assertStrictEquals`, `assertNotStrictEquals`  | `(actual, expected, msg)`              | 3rd     |
| `assertMatch`, `assertStringIncludes`, `assertArrayIncludes`, `assertObjectMatch` | `(actual, expected, msg)`              | 3rd     |
| `assertGreater`, `assertGreaterOrEqual`, `assertLess`, `assertLessOrEqual`        | `(actual, expected, msg)`              | 3rd     |
| `assertInstanceOf`, `assertNotInstanceOf`                                         | `(actual, Class, msg)`                 | 3rd     |
| `assertAlmostEquals`                                                              | `(actual, expected, tolerance, msg)`   | 4th     |
| `assertThrows`, `assertRejects` with an error class                               | `(fn, ErrorClass, msgIncludes, msg)`   | 4th     |
| `assertThrows`, `assertRejects` without one                                       | `(fn, msg)`                            | 2nd     |
| `assertIsError`                                                                   | `(error, ErrorClass, msgMatches, msg)` | 4th     |
| `fail`, `unreachable`                                                             | `(msg)`                                | 1st     |

To give a message without the optional argument before it, pass `undefined`
there (`assertAlmostEquals(a, b, undefined, "…")`). `assertType` from
`@std/testing/types` takes no message: its claim is its type argument.

`deno task ci` checks the messages with the readiness check
`assertion-messages`, with the same per-file ratchet in
`scripts/ci/src/readiness/allowlisted.ts` as `test-forms`. The blank lines
are checked by `deno lint`'s `sekhmet/room-to-breathe` rule in `*.test.ts`
files: an assertion statement needs a blank line before it, counting a
leading comment such as `// Then:` as part of the assertion, and
`deno lint --fix` adds it. The rule knows an assertion by its callee, a name
imported from `@std/assert`, so `assertType` from `@std/testing/types` is not
matched. In markdown code blocks, which are not linted, review checks them.

#### A leaking test fails

A test that ends with a timer pending or a file open fails with `Leaks
detected`. The root `deno.json` turns on Deno's `sanitizeOps` and
`sanitizeResources`, which are off by default, for every test: `deno task ci`,
`deno task gaps`, `deno test` with or without a path or from inside a
workspace, and the doc tests' code blocks. Nothing needs setting per test or
per package. The exception is a linked `playground/` whose own `deno.json` is
the config, which hides the root's
([Dogfooding a worktree](#dogfooding-a-worktree)).

- **Fix the cause.** Clear the timer, close the file or await the work, and
  don't wait longer instead. A leak in package source is a bug to file.
  `--trace-leaks` shows where the leaked work started. A second test may fail
  only because the timer fired in it.
- **Opt out only to leak on purpose,** on that one `Deno.test`, with a why
  comment. A leaked timer needs both `sanitizeOps: false` and
  `sanitizeResources: false`, since either one reports it; an open file needs
  only `sanitizeResources: false`.
- **What they miss:** a `FakeTime` timer, a promise that never settles, a
  suspended fiber and an unreleased `Lifetime`, since Deno tracks only its own
  ops and resources. They also miss an `AbortSignal.timeout`, which can fire
  during a later test. A timer that a step leaks is missed if it fires before
  the whole test ends. `deno task compat:test` ignores them.

#### Type tests: exact, rejection and variance

A public generic type (and every API whose safety rests on its types) gets
three kinds of type test, not just the first. `IsExact` checks a type in
isolation; soundness bugs live in the relationships between types, which only
the other two kinds see. _Why: two reviews of `@sekhmet/schema` (2026-11-16)
found a forgeable typed key and an order-dependent variance bug that 600+
passing tests, nearly all `IsExact`, had missed._

1. **Exact**: what a construct infers, with `assertType<IsExact<…>>(true)`.
2. **Rejection**: what must _not_ compile, with `// @ts-expect-error` on the
   exact line that should fail (and a word on why). Forge the type by hand,
   narrow it, read a member that an operation should have removed. Keep each
   expected error on one line: a `@ts-expect-error` above a multi-line
   expression may be satisfied by a different error.
3. **Variance**: assignment between instantiations in both directions. Widening
   is accepted and narrowing rejected, checked in more than one order, since
   TypeScript caches variance and an order-dependent bug can hide behind the
   first check.

```ts ignore
import { assertType, type IsExact } from "@std/testing/types";

Deno.test("Schema's output is covariant", () => {
	// Given: a schema of a narrow output, and one of a wide output
	const narrow = literal("a");
	const wide = string();

	// When / Then: inference is exact
	assertType<IsExact<Output<typeof narrow>, "a">>(true);

	// Then: widening is accepted
	const widened: Schema<unknown, string, SchemaIssue> = narrow;

	// Then: narrowing is rejected
	// @ts-expect-error a string schema is not an "a" schema
	const narrowed: Schema<unknown, "a", SchemaIssue> = wide;
});
```

### Integration tests

A unit test sits next to the module it covers and stays there. A test of how
several modules work together lives in a `tests/` directory instead:

- **Within a package:** each package's `tests/` directory holds the
  integration tests between its own modules (`packages/<name>/tests/*.test.ts`).
  They import the package the way its users do, through its public
  `@sekhmet/<name>/…` specifiers, never `@/`.
- **Across packages:** the root `tests/` directory holds the integration
  tests that exercise more than one package. It is an unnamed workspace
  member (`tests/deno.json` is unpublished, since a name would require
  exports), and its tests import only `@sekhmet/*` and `@std/*`. Its one
  import alias, `@sekhmet/primordials/panic?copy`, loads a second copy of that
  module on Deno (compat's bundle merges the two).
  Scenarios of two or three packages go in `tests/integration/`, shared
  helpers in `tests/support/` (see `tests/README.md`).
- **Both are tests, not package source.** The root `deno.json`'s
  `publish.exclude` (`["**/*.test.ts", "packages/*/tests/"]`) keeps them out
  of every package's publish, with no per-package setting, and the
  publish-readiness step enforces it.
- **They run everywhere the unit tests do.** `deno task ci` runs them and
  counts them in coverage, and `deno task compat:test <runtime>` runs them on
  each of the seven runtimes, reporting the root tests in a `tests` row. To
  run them alone: `deno test tests/` or `deno test packages/<name>/tests/`.
- **Keep a package's helpers inside test files for now.** The readiness
  checks for imports, `todo` and module state read a non-test file in
  `packages/*/tests/` as package source, so put a shared helper there in a
  `*.test.ts` file or inline it until that is fixed (#153). The root
  `tests/` is not package source, so its helpers live in `tests/support/`.
- **The same rules apply:** Given/When/Then comments, the forms the package
  hands out, named magic values, should-string messages, and
  [exemplary tests](#tests-are-exemplary): an integration test's file-level
  doc comment names the packages it exercises.

### Running Tests

```bash
# Run all tests
deno test --no-prompt --parallel --allow-env --allow-read --allow-write --allow-run

# Run tests with coverage
deno task gaps

# Run tests for specific package
deno test packages/enum/

# One of workflow's tests runs `deno check` on a temporary file
deno test --allow-write --allow-run packages/workflow/
```

### Coverage Requirements

- Aim for comprehensive test coverage
- Use `deno task gaps` to identify untested code
- Critical paths must be tested

## Commit Guidelines

We follow conventional commits for clear history:

```txt
type(scope): description

[optional body]
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `test`: Adding or updating tests
- `refactor`: Code restructuring without behavior change
- `docs`: Documentation changes
- `chore`: Maintenance tasks
- `perf`: Performance improvements

### Scopes

Use package names as scopes:

- `@sekhmet/atum`
- `@sekhmet/breaker`
- `@sekhmet/dispatch`
- `@sekhmet/effect`
- `@sekhmet/enum`
- `@sekhmet/issue`
- `@sekhmet/job`
- `@sekhmet/lifetime`
- `@sekhmet/machine`
- `@sekhmet/matrix`
- `@sekhmet/nun`
- `@sekhmet/panic`
- `@sekhmet/primordials`
- `@sekhmet/schema`
- `@sekhmet/seshat`
- `@sekhmet/thoth`
- `@sekhmet/vow`
- `@sekhmet/workflow`
- `@sekhmet/add`, `@sekhmet/ci`, `@sekhmet/playground` (scripts)
- Or specific areas within packages

### Examples

```txt
feat(@sekhmet/enum): add eliminate function

test(@sekhmet/enum): add exit tests

chore(@sekhmet/enum): add eliminate mini exports
```

### Commit gate

A git hook refuses a commit unless `deno task ci` passed on exactly the tree
being committed. Turn it on once per clone:

```bash
deno task hooks
```

- **How it is wired:** each branch carries its hooks in `.githooks/`.
  `deno task hooks` installs a small shim for `pre-commit` and
  `pre-merge-commit` into the clone's shared hooks directory
  (`$(git rev-parse --git-common-dir)/hooks`, i.e. `.git/hooks/`), which every
  worktree runs. The shim runs the committing worktree's own
  `.githooks/<hook>`, so each worktree is gated by its own branch's hooks; a
  branch without `.githooks/<hook>` is not gated. Rerunning it is harmless.
- **`core.hooksPath` must stay unset:** while it is set, git ignores
  `.git/hooks/`. `deno task hooks` unsets the old `.githooks` setting
  (relative or absolute) and refuses any other value, as it refuses to
  replace a hook in `.git/hooks/` that it did not install. The old setting
  was one value for every worktree, and Claude Code's worktree setup rewrites
  a relative one to the main checkout's absolute path, so every worktree ran
  whatever hooks the main checkout's branch had.
- `deno task ci` prints a one-line warning while a shim is missing or
  outdated, or `core.hooksPath` is set.

- **Recording:** when every step passes, `deno task ci` records the staged
  tree's id (`git write-tree`) in `$(git rev-parse --git-path ci-green)`, one
  marker per worktree. The gate checks the working tree, not the index, so it
  records only when the two hold the same files: no unstaged change to a
  tracked file and no untracked, unignored file, both before the first step
  and after the last. A failed, blocked or interrupted run records nothing.
- **Checking:** `.githooks/pre-commit` refuses a commit whose staged tree is
  not the recorded one.
- **Markdown exemption:** a commit that changes only `*.md` files (a rename
  counts both its paths) is exempt, unless its staged diff adds, removes or
  changes a line inside a code block that `deno test --doc` runs, in either
  `HEAD`'s or the staged version. The refusal then names those files. As in
  Deno, such a block is a backtick fence (three or more, `~~~` does not count)
  whose first info word is exactly `ts`, `tsx`, `typescript`, `mts`, `cts`,
  `js`, `jsx`, `javascript`, `mjs` or `cjs`, without an `ignore` word
  (`no-eval` is still type-checked). Its fence lines count, so dropping an
  `ignore` is a code change.
- **Format of exempt markdown:** no gate run checks an exempt commit, so the
  hook runs the pinned Biome (`biome ci`) over the `*.md` files it adds or
  changes, `.dv/records/` frontmatter included, and refuses the commit when
  they fail, with the `deno task fmt <files>` command that fixes them; stage the
  result and commit again. It checks the staged copies, in a temp checkout of
  the index, so the working tree is neither read nor changed, and neither an
  unstaged edit nor a `biome.json` in gitignored scratch affects it. It adds
  about 0.2 seconds. When Biome cannot run (a broken `biome.json`, no network
  to fetch it), the commit is refused with the cause, never let through
  unchecked.
- **The workflow:** stage everything (`git add`), run `deno task ci`, then
  commit. Any edit or `git add` after the run needs a new run.
- **Merges:** changes reach `main` only through a pull request merged on
  GitHub (see [Pull Request Process](#pull-request-process)), so the hook
  never sees that merge. Locally, `.githooks/pre-merge-commit` holds a merge
  commit (say, `main` merged into your branch) to the same rule. When `git merge --no-ff` is refused, the merge stays staged: run
  `deno task ci`, then `git commit`. Or start with `git merge --no-commit`.
  A fast-forward makes no commit, so nothing is checked.
- **Escape hatch:** `git commit --no-verify` skips the hook. It is for human
  emergencies only; agents must never use it.

### `todo` stays out of published packages

`@sekhmet/workflow`'s `todo` is a placeholder, so it must not ship. The
publish-readiness step of `deno task ci` fails when a package's non-test
source (its `src/` and its top-level modules alike) reaches `todo` through:

- a value import binding `todo`, under any alias or quoted name;
- a re-export of `todo`, or an `export *` of a module holding it;
- `ns.todo`, `ns?.todo` or `ns["todo"]` through a namespace import of a
  module holding it;
- a dynamic `import()` of a module holding `todo`, with a literal specifier.

A named import is flagged whatever is done with the binding afterwards
(`f = todo; f()`, `todo.call`). A namespace import is flagged only by those
three member forms, so destructuring it (`const { todo } = wf`), a computed
key (`wf[key]`) or passing the namespace to a function goes unflagged.

The package is recognized by every specifier form: bare, `jsr:` (with a
version), `@jsr/sekhmet__workflow` with or without `npm:`,
`https://jsr.io/@sekhmet/workflow/…` URLs, and relative or `@/` paths into
`packages/workflow`. Tests, the playground, `scripts/` and
`@sekhmet/workflow` itself may use `todo` freely. `unimplemented`,
`unreachable` and the invariant checks are meant to ship and are never
flagged. To fix a finding, finish the work, or replace the `todo` with
`unimplemented` if the path will stay unsupported.

## Pull Request Process

Sekhmet follows GitHub Flow. `main` is protected by a ruleset: it cannot be
deleted or force-pushed, and every change lands through a pull request, merged
by squash or rebase so history stays linear. Nobody pushes to `main` directly;
only the release bot does (see [What a release does](#what-a-release-does)).
A PR merges once its branch is up to date with `main`, its review threads are
resolved, and these checks pass:

- `ci` (`ci.yml`: `deno task ci`, then `deno task docs:build`)
- `validate` (`dv-validate.yml`: dv Records and the dv plugin)
- the seven `compat` suite jobs (`compat.yml`): `suite (node, Node 24)`,
  `suite (node, Node 26)`, `suite (bun)`, `suite (chromium)`,
  `suite (firefox)`, `suite (webkit)` and `suite (workerd)`

No approval is required. Repository admins can bypass the ruleset.

1. **Create a feature branch** off `main`:

   ```bash
   git switch -c feat/my-feature main
   ```

2. **Make your changes**:
   - Write code following the standards above
   - Add tests for new functionality
   - Update the docs of every public surface you change, in the same PR
     (see [Documenting your change](#documenting-your-change))

3. **Stage your changes, then run checks** on exactly what is staged:

   ```bash
   git add <paths>
   deno task ci
   ```

4. **Commit your changes** using conventional commits; the
   [commit gate](#commit-gate) refuses a commit without a green run

5. **Push your branch and open a PR** against `main`:
   - Provide a clear description of changes
   - Reference any related issues
   - Ensure the required checks pass

6. **Address review feedback**:
   - Make requested changes
   - Keep commits clean (squash if needed)

7. **Merge** with **Squash and merge** or **Rebase and merge**; merge commits
   are not allowed. Update the branch from `main` first if GitHub asks.

### Documenting your change

- **Docs evolve with the code.** A change to a public surface updates its
  README, guides, glossary and decision record in the same PR, not once the
  code is "ready": the docs describe the code as it is on every commit to
  `main`. CI can't tell whether prose still matches, so the
  [PR checklist](#pr-checklist) asks for it.
- **JSDoc** on every export, with an `@example` that runs. Every entrypoint
  module starts with a `@module` doc. JSR renders these as the API reference.
- **JSR score.** `deno task ci` enforces every part of the
  [JSR score](https://jsr.io/docs/scoring) the repo controls, so a package
  scores fully from its first release:

  | JSR criterion                        | Enforced by                                       |
  | ------------------------------------ | ------------------------------------------------- |
  | Has a README or module doc           | readiness `package-files` (README.md)             |
  | Has examples in README or module doc | readiness `readme-examples` (a fenced code block) |
  | All entrypoints have module docs     | readiness `module-doc` (a leading `@module` doc)  |
  | Has docs for most symbols            | one `deno doc --lint` over every export set       |
  | No slow types                        | the JSR publish dry run                           |

  The doc lint skips one diagnostic: a `private-type-ref` from a value's
  sealed slot, `readonly [sealed]: Sealed<Kernel>`, whose kernel is tier 3
  by design (`.claude/skills/patterns/reference.md`, "Access tiers"). It matches only that
  member's own line, declared with the `sealed` key and a `Sealed<…>` type;
  a private type named anywhere else is still flagged.

  The rest live outside the repo: provenance comes from publishing in the
  `release` workflow over GitHub OIDC, and the description and runtime
  compatibility are package settings on jsr.io (JSR does not read them from
  `deno.json`), so set them in each package's settings page.
- **Examples are tests.** `deno test --doc` (part of `deno task ci`)
  type-checks and runs every `ts` code block in JSDoc and in markdown files,
  so write examples with explicit imports from the public entrypoint (e.g.
  `@sekhmet/enum/option/mini`) and assert their claims with `@std/assert`.
  Fence a block as `ts ignore` only when it cannot run.
- **Tests are published as Examples pages.** The docs site renders each
  root `tests/e2e/*.test.ts` (Scenarios), `tests/integration/*.test.ts`
  (Compositions) and `packages/<name>/tests/*.test.ts` (in that package's
  section) as a literate page, generated at build time: the file's
  `/** … */` doc comment is the page's title (its first clause) and
  introduction, each `Deno.test` and `t.step` name a heading, and each
  `// Given:`, `// When:` or `// Then:` comment a line of prose over the code
  up to the next one. So that doc comment and those comments are published
  prose: write them as sentences a reader of the site follows. A marker's
  prose runs on over the `//` lines right after it that start lowercase;
  start a why-comment with a capital so it stays in the code. Top-level
  helpers go in a collapsed Setup block, and a test with `ignore: true` gets
  a "Known bug" callout linking the issues (`#189`) its name or the comment
  directly above it mentions. A package's
  sidebar links the examples whose imports name it. See
  `scripts/docs-site/README.md`.
- **Mini examples feed main.** `deno task gen:main` copies mini examples into
  the generated main modules, rewriting calls to method form and imports to
  the main entrypoint, so both forms are checked.
- **Examples and tests use the forms their package hands out.** A test is an
  executable example too, so the same rule covers both: a mini example or
  test uses mini values and imports, a main one uses main values and imports,
  and a package with no main/mini split is main throughout. See
  [Tests use the forms their package hands out](#tests-use-the-forms-their-package-hands-out).
- **Guides** live flat in each package's `docs/` folder, and each serves one
  [Diátaxis](https://diataxis.fr) need, declared in frontmatter at the top of
  the page (#54):

  ```md
  ---
  kind: tutorial
  ---

  # Getting started
  ```

  `kind` is one of `tutorial`, `how-to`, `explanation` or `reference`; the
  frontmatter is flat `key: value` lines, and an unknown kind fails
  `deno task docs:build`, naming the file. The site gives each package's
  sidebar the Overview (its README), then any untagged pages, then a group
  per kind that has pages: Tutorials, How-to guides, Explanation and
  Reference. Reference always links the package's API docs on JSR, which are
  generated from its JSDoc. Within a group, `getting-started` leads and the
  rest sort by their `#` title, which is also the sidebar label. Untagged
  pages stay listed until they are converted; `kind` is not yet required.
  Biome keeps the frontmatter intact only because `biome.json` sets
  `markdown.parser.frontmatter`; without it, `deno task fmt` rewrites the
  block into a rule and a `## kind: …` heading. GitHub shows the frontmatter
  as a table above the page.
  `deno task docs:dev` serves the site that assembles them with every README
  and the root glossary;
  `deno task docs:build` builds it. While `docs:dev` runs, it re-assembles
  whenever a source changes (a README, a `docs/*.md` page, an example test,
  a package's `deno.json`), once per burst such as a branch switch; it
  writes only the pages whose text changed and removes stale ones, so the
  server hot-updates those pages instead of restarting, and lists each page
  it changed with the URL to open it at. The built site, which
  `.github/workflows/docs.yml` deploys, leaves out unpublished packages
  (`"publish": false`): they have no JSR page, and links to them point at
  GitHub. `docs:dev` previews them locally: it passes
  `--include-unpublished` to `deno task docs:assemble`, so an unpublished
  package gets its pages and kind-grouped sidebar like any other, without
  the JSR API link, and each of its pages opens with a "Prototype" warning
  that it isn't on JSR. Relative links to source files, such as `../mod.ts`,
  point at the file on GitHub.
- **Links between packages' docs are absolute,** so they work on GitHub, on
  JSR (which ships each package's files alone) and on the site. From a
  package's README or guide, link another package's guide by its page on the
  site, `https://ben-laird.github.io/sekhmet/panic/concepts#anchor`, and the
  package itself by its JSR page, `https://jsr.io/@sekhmet/panic`. The site
  has no page for an unpublished package, so link its file on GitHub,
  `https://github.com/ben-laird/sekhmet/blob/main/packages/machine/docs/glossary.md`.
  Pages of the same package link each other by relative path (`./recipes.md`,
  `../README.md`). The root glossary is the one relative link out of a
  package, since the site rewrites it (see **Glossaries** below).
  `deno task ci` fails a link to a page the site doesn't have, in either form
  (the Docs Site step, `deno task docs:assemble --check`), but doesn't check
  its `#anchor`.
- **Glossaries** keep the ubiquitous language: each term is a named concept
  in the code, and the code and its glossary entry change together. Every
  package has a `docs/glossary.md` for its own terms, a guide like any
  other, with `kind: reference` frontmatter, so the site lists it under the
  package's Reference group:

  ```md
  ---
  kind: reference
  ---

  # Glossary
  ```

  Terms shared across packages (Panic, Outcome, main/mini, Vow, boundary)
  live once in the root glossary, `docs/glossary.md` at the repo root, and a
  package glossary links there instead of redefining them. The docs site
  publishes the root glossary as a top-level page, `/glossary`, with its own
  entry in the top nav; the rest of the root `docs/`, the decision records
  among it, stays off the site. Link it by its relative path, which works
  on GitHub too: `../../../docs/glossary.md` from a package guide (append
  `#term` for one entry), `../../docs/glossary.md` from a package README.
  The site rewrites those links to its glossary page.
  `deno task ci` checks that every package's `docs/glossary.md` exists with
  the readiness check `glossary`. Packages that predate it are listed in
  `scripts/ci/src/readiness/allowlisted.ts` until they gain one (then
  `deno task readiness:ratchet` drops the entry), so a new package needs one
  from its first PR.
- **Decision records** are project records, not guides, kept at the repo
  root outside `packages/`, so neither the docs site nor JSR presents them
  (#54, owner decision 2026-11-18). Each decision is one record in
  `docs/decisions/`, scoped to its package and managed with hu (`hu decide`,
  `hu check`; see hu's README). A package's design page,
  `docs/design/<package>.md` (e.g. `docs/design/schema.md`), holds its
  overview and lists its decisions. Before a decision lands there, lift any
  user-facing reference it alone holds into JSDoc or a guide. Link the design
  page from the package README's design-record line with an absolute GitHub
  URL, since JSR renders the README:
  `https://github.com/ben-laird/sekhmet/blob/main/docs/design/<package>.md`.

### PR Checklist

- [ ] Code follows project style and conventions
- [ ] Tests added/updated and passing
- [ ] Documentation updated (README, JSDoc comments)
- [ ] Every public surface this PR changes has its README, guides, glossary
      and decision record updated in this PR
- [ ] Commit messages follow conventional format
- [ ] `isolatedDeclarations` compatibility maintained
- [ ] No external dependencies added
- [ ] CI checks passing
- [ ] A dv Record for each user-visible package change (see [Releasing](#releasing))

## Releasing

Releases run once a day, and on demand. A PR merged to `main` releases nothing
by itself: its Records wait on `main`, and the next release ships everything
pending. There is no release branch or release PR: the Records decide what
ships.

### Adding a Record

When a PR changes what a package's users see, add a Record describing it:

```bash
deno task dv add --packages @sekhmet/enum --type feat --message "Add Option.zip"
```

This writes a file under `.dv/records/` and stages it; commit it with the
change. Types are `fix` (patch), `feat` (minor) and `feat!`/`fix!` (breaking).
While a package is `0.x`, breaking changes bump the minor version. Refactors,
tests and docs need no Record. `deno task dv status` previews the bumps, and the
`dv-validate` check rejects malformed Records or unknown packages.

`deno task dv` runs the dv version CI uses: `jsr:@dv-cli/dv` is pinned
exactly in `scripts/dv/deno.json`, its dependencies are locked in `deno.lock`,
and the task runs with `--frozen`. CI puts the same launcher on `PATH` as `dv`
(`.github/actions/setup-dv`). To bump dv, change the pin and run
`deno install` to update the lockfile.

### When a release runs

`.github/workflows/release.yml` runs daily at 12:07 UTC (06:07 US Central
standard time), though GitHub can start a scheduled run hours late. To release
sooner, run the `release` workflow on `main` from the Actions tab, or with
`gh workflow run release.yml`. `deno task dv status` shows what is pending.
GitHub disables the schedule after 60 days without repository activity;
`gh workflow enable release.yml` turns it back on.

The docs site deploys with each release run, not each merge, from the commit
that run released, so it never describes a pending Record. A change merged
without a Record (docs, refactors) reaches the site with the next run, which
deploys even with nothing to release; a failed run doesn't deploy. A version
that was tagged but failed to publish is the exception: the next unforced run
is a no-op that deploys `main`'s tip, so the site describes that version
until a forced run publishes it. To redeploy sooner, run the `Docs` workflow
by hand (`gh workflow run docs.yml`). With no `ref` it builds the newest
commit on `main` with no pending Record (no `*.md` file in its
`.dv/records/`); `gh workflow run docs.yml -f ref=<commit>` builds another
commit.
One deploy runs at a time and only one waits, so a manual run queued behind a
deploy can replace a release run's waiting one: that run ends canceled, and
the site shows the manual run's build until the next release run.

### What a release does

The workflow first asks dv what there is to release, and with nothing to do it
ends there. Otherwise it runs the full gate (`deno task ci`);
a red tree stops the job before anything is versioned or published. It then
runs `scripts/release/main.ts`, which only proceeds from the commit `main`
points at:

1. `dv version` consumes pending Records: it bumps each `deno.json`, writes
   each package's `CHANGELOG.md`, and commits `chore(release): …` to `main`.
2. `dv release` tags each untagged version as `<package>@<version>` and runs
   `deno publish` per package, dependencies first (primordials before enum,
   and so on). JSR authenticates the workflow over GitHub OIDC, so no token
   is stored. Then it pushes the tags.
3. Each package uploaded to JSR gets a GitHub Release with its changelog
   section.

The release bot is the one pusher to `main` outside a PR. It pushes the
`chore(release): …` commit and the tags with `DV_PAT`, the owner's
fine-grained token (this repository only, `contents: write` and
`workflows: write`), which has the ruleset's admin bypass. That push runs
`ci` and `compat` again on the bump commit, and never another release. Each
successful release run then deploys the docs site from the commit it released
(the bump commit, or `main`'s tip as the run found it when there was nothing
to version), and `compat-smoke` tests what is on JSR.

An untagged version is released even without a Record, which is how the
first run published every package at `0.1.0`. A run with no Records and nothing
untagged releases nothing.

Only packages under `packages/` are released. Members marked
`"publish": false` (everything in `scripts/`) never are.

### Hotfixes

`main` is the only long-lived branch, so a hotfix starts from what is already
pending there, which `deno task dv status` shows:

1. If nothing risky is pending, merge the fix through a pull request as usual,
   with its Record, and run the `release` workflow by hand on `main`.
2. If a breaking change is pending and ready, ship it with the fix the same way:
   a `0.x` package carries no compatibility promise.
3. If the pending change isn't ready, revert it on `main`, merge the fix, run
   the release by hand, then re-apply the change in a new pull request.
4. A temporary branch cut at the package's tag would spare `main` the revert,
   but the tooling refuses it today: a release takes every pending Record and
   runs only from `main`'s tip
   ([#290](https://github.com/ben-laird/sekhmet/issues/290)).

### When a release fails

If `main` moves while a run is in its gate, the run fails without releasing,
and a run that fails before its bump commit is pushed changes nothing. Either
way, the next run releases what is pending: the daily one, or a new one started
by hand. A run that fails between pushing the bump and pushing the tags leaves
untagged versions, which the next run tags and publishes (a package with a new
Record moves to its next version first). A package that had already reached JSR
gets no GitHub Release until a forced run.

If a publish fails (or takes longer than five minutes), the job fails after the
other packages publish. The failed version is tagged by then, so the daily run
doesn't retry it: start a new `release` run on `main` with **force** checked.
Only one run can wait behind a running one, and a newer one replaces it, so
check that the forced run ran: a scheduled run can replace it, unforced.
Like any run, a forced one also releases the Records pending by then, and a
package with one moves to its next version, so the failed version never reaches
JSR. Versions already on JSR are not uploaded again, and every package
that is on JSR at its current version and has no GitHub Release gets one, with
its changelog section. That includes a version whose upload reached JSR before
`deno publish` failed. Existing Releases are left alone.

A release run can be red after it published. Its last job, `docs`, builds and
deploys the docs site, so a failure there leaves the packages on JSR and the
site behind them. Open the run and choose **Re-run failed jobs**: `docs` runs
again with the `release` job's outputs, so it builds the same commit, and
nothing is released twice. `compat-smoke` still smokes after such a run: it
checks the `release` job, not the whole run.

A package's first release needs the package to exist on JSR already: JSR
never creates one on upload, and `deno publish` fails with "Following
packages don't exist". See "First release on JSR" under Adding New Packages.

## Adding New Packages

Use the scaffolding tool to create a new workspace:

```bash
deno task add
```

This will guide you through creating either a library or CLI package with the
correct structure.

### Package Naming

- Scoped: `@sekhmet/package-name`
- Lowercase with hyphens
- Descriptive and concise

### Package Requirements

New packages should:

- Include `main`/`mini` export paths for large features, or a flat structure for small features
- Have comprehensive README with usage examples
- Follow the same TypeScript strictness
- Include test coverage
- Export type utilities where appropriate
- Maintain composability with other Sekhmet packages

### First release on JSR

Before the PR that publishes a new package merges (the next release ships it),
a maintainer of the `@sekhmet` scope does two things on JSR:

1. Creates the package at
   `https://jsr.io/new?scope=sekhmet&package=<name>`.
2. In the package's **Settings**, links the GitHub repository
   `ben-laird/sekhmet`, so the release workflow can publish over GitHub
   OIDC.

If a release ran first, its job failed on that package after tagging it. Do
both steps, then start a new `release` run on `main` with **force** checked
(see [When a release fails](#when-a-release-fails)). `@sekhmet/schema` 0.1.0 was
published this way (2026-11-18).

## Questions?

If you have questions or need clarification:

1. Check existing issues and PRs
2. Review package READMEs and source code
3. Open a discussion or issue

Thank you for contributing to Sekhmet!
