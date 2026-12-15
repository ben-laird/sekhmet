# Common Patterns

Recurring implementation patterns found throughout Sekhmet.

## Enum Narrowing Patterns

### Type guard pattern (isolate)

```ts ignore
import { isolate, union } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result/mini";

function processResult(result: Result<number, string>): void {
	// Type guard narrows the enum type
	if (isolate(result, "Ok")) {
		// result is now Enum<Isolate<ResultVariants<number, string>, "Ok">>
		const value = union(result); // type: number
		console.log(`Success: ${value}`);
	} else if (isolate(result, "Err")) {
		// Result is one class, not a union, so a bare else doesn't narrow;
		// here result is Enum<Isolate<ResultVariants<number, string>, "Err">>
		const error = union(result); // type: string
		console.log(`Error: ${error}`);
	}
}
```

### Assertion pattern (assertIsolated)

```ts ignore
import { assertIsolated, union } from "@sekhmet/enum/core/mini";

function mustBeSuccess(result: Result<number, string>): number {
	// Throws if not "Ok", otherwise narrows type
	assertIsolated(result, "Ok", "Expected successful result");

	// result is asserted to be Enum<Isolate<ResultVariants<number, string>, "Ok">>
	return union(result); // type: number
}
```

### Elimination pattern (eliminate)

```ts ignore
import { eliminate, union } from "@sekhmet/enum/core/mini";

function isSettled(status: Status): boolean {
	// Returns true if NOT "Loading"
	if (eliminate(status, "Loading")) {
		// status is Enum<Eliminate<StatusVariants, "Loading">>
		// Could be "Success" or "Failed" but definitely not "Loading"
		return true;
	}
	return false;
}
```

### Inspection pattern (inspectIsolated)

```ts ignore
import { inspectIsolated } from "@sekhmet/enum/core/mini";

function logIfError(result: Result<number, string>): void {
	// Only runs callback if the variant matches
	inspectIsolated(result, "Err", (error) => {
		// error has type: string
		console.error(`Error occurred: ${error}`);
	});
}
```

### Iteration pattern (iterIsolated)

```ts ignore
import { iterIsolated } from "@sekhmet/enum/core/mini";

function processSuccesses(results: Result<number, string>[]): number[] {
	const values: number[] = [];

	for (const result of results) {
		// Generator yields only if variant matches
		for (const value of iterIsolated(result, "Ok")) {
			values.push(value); // value has type: number
		}
	}

	return values;
}
```

## Pattern Matching

### Exhaustive matching with match()

```ts ignore
import { match } from "@sekhmet/enum/core/mini";
// Status: an enum with Loading, Success(data) and Failed(error) variants,
// structured as in "Every enum is structured like Option and Result"
import type { Status } from "./status/mini/core.ts";

function renderStatus(status: Status): string {
	// All arms must be present - TypeScript enforces exhaustiveness
	return match(status)({
		Loading: () => "Loading...",
		Success: (data) => `Success: ${data}`,
		Failed: (error) => `Failed: ${error.message}`,
	});
}
```

### Manual pattern matching

```ts ignore
import { assertIsolated, union, unionKinds } from "@sekhmet/enum/core/mini";
import { unreachable } from "@sekhmet/workflow/unreachable";

function manualMatch(status: Status): string {
	const kind = unionKinds(status);

	switch (kind) {
		case "Loading":
			return "Loading...";
		case "Success": {
			// The switch narrows kind, not status; assertIsolated narrows status
			assertIsolated(status, kind);
			const data = union(status);
			return `Success: ${data}`;
		}
		case "Failed": {
			assertIsolated(status, kind);
			const error = union(status);
			return `Failed: ${error.message}`;
		}
		default:
			// A new variant makes this a compile error; at runtime it panics
			// as `Panic (workflow/Unreachable)`
			return unreachable({ value: kind });
	}
}
```

## Access tiers: ordinary, subtle, intrinsic

Every value a package hands out sits in one of three tiers (#357; primordials
decision 3, D266 in `docs/decisions/`, records why, and which parts
are still for the owner to confirm):

| Tier            | What it is                                                                                                    | Reached by                                  | Shared across copies and packages? |
| --------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------- |
| 1, ordinary API | every export path but `…/subtle`, and the values they hand out                                                | anyone                                      | as the values are                  |
| 2, subtle API   | struct params (`getStructParams`), a package's optional `@sekhmet/<pkg>/subtle`; public API, only lower-level | anyone, on purpose                          | yes: it's the only tier that is    |
| 3, intrinsics   | a package's kernel state, behind `#private` fields, closures or a sealed box                                  | that package's own code, in that copy, only | never                              |

The promise each package makes: nothing it hands you, nor anything reachable
from it by any route (properties, symbol keys, prototypes, `getStructParams`,
Proxies, the functions you pass in), reaches its intrinsics, and nothing
exported from a published path does. Importing a file a package doesn't
export, by URL or file path, or patching JavaScript's built-ins before
`@sekhmet/primordials/seal` evaluates, is outside every guarantee. Hardened
JS (SES) is the only full enforcement.

**Representations** (graph handles, snapshots, trace events and records,
`meta`) are tier 1, with two rules: nothing reachable from one is a
capability, and nothing in one can be changed (frozen all the way down).

### The rules

1. **Anything read across copies isn't tier 3.** Sharing needs a key both
   copies can name, and then a user can name it too.
2. **A symbol used as a property key is no secret.** `Reflect.ownKeys` and
   spread reach it, registered or not: it hides, it doesn't seal.
3. **Never pass a secret to a function read off a value the caller handed
   you.** Verify the value first (unseal it), then call only functions your
   package created.
4. **A kernel object never passes itself, or anything with write methods, to
   a callback it can't verify.** Pass a view made of closures.
5. **No sekhmet-only intrinsics across packages without a loader.** A shared
   "intrinsics" package is importable, so it's tier 2 in disguise.
6. **Exporting a mechanism isn't exporting an instance.** `sealer()` is
   public, because each package keeps its own sealer private.
7. **Read a built-in once, at module load, before calling it with an
   intrinsic in hand.** `const { freeze, defineProperty } = Object;` at the
   top of the module, as `seal.ts` does: a patch made later can't then watch
   the call or skip it. Make a package's sealers at module load too.
8. **A slot that holds a box can't be written, redefined or deleted.**
   `readonly` is TypeScript's alone: with a plain `this[sealed] = box`, anyone
   holding a shared value can swap its box for one of their own and rebind it
   for every other holder. Fill the slot with `sealInto({ target, box })`,
   once, and declare it with `declare readonly [sealed]: Sealed<Kernel>`, naming
   what the box holds: `Sealed<out T>` is covariant, and `unseal` gives back
   the type the box names, so a `View<out T>` whose slot is a
   `Sealed<Kernel<T>>` opens to a `Kernel<T>` with no cast.

   The kernel a slot's type names stays unexported: readiness's doc lint
   skips a `private-type-ref` from a sealed slot's own line (a member keyed
   `[sealed]` whose type is a `Sealed<…>`), since that kernel is tier 3 by
   design, and flags a private type named anywhere else.

### Sealing a package's intrinsics

```ts ignore
// src/internal/kernel.ts: not in the export map
import { sealed, sealer, sealInto } from "@sekhmet/primordials/seal";
import { raiseToPanic } from "@sekhmet/issue/issue";

interface ViewKernel {
	readonly observe: (sink: Sink) => Unsubscribe;
}

// At module load, so it exists before any caller's code runs
const views = sealer<ViewKernel>();

/** Puts a view's kernel in its slot, for good; call it in the view's constructor. */
export function sealView({
	view,
	kernel,
}: {
	view: object;
	kernel: ViewKernel;
}): void {
	sealInto({ target: view, box: views.seal(kernel) });
}

/** Opens a caller's view, or panics with this package's foreign issue. */
export function openView(view: unknown): ViewKernel {
	const kernel = block(() => {
		if (typeof view !== "object" || view === null) {
			return undefined;
		}
		return views.unseal(Reflect.get(view, sealed));
	});
	if (kernel === undefined) {
		// Also for null and primitives: a foreign value, never a TypeError
		return raiseToPanic(foreignView(view));
	}
	return kernel;
}
```

1. One sealer per kind of value, in an internal module the export map
   doesn't list.
2. Each value holds **one** box in its slot, the registered `sealed` key,
   put there by `sealInto` (rule 8); no hidden symbol keys.
3. Every entry point that takes a caller's value unseals it first. On
   failure it raises `<pkg>/Foreign<Thing>` (`nun/ForeignView`,
   `atum/ForeignRealm`) and never calls a function read off the unverified
   value.
4. Kernel objects hand out views made of closures, never `this`.
5. Representations are built frozen.
6. `Struct` stays tier 2's storage: don't put state no other copy reads in
   struct params; seal it.

### Testing a tier

- **Reach:** `reach({ roots: { sender: () => channel().sender } })` from
  `tests/support/reach.ts` walks every own key (symbols, non-enumerable),
  prototypes, struct params and enum payloads, calls each function with no
  arguments and with recording probes, each call on a fresh instance from its
  root's factory, and reports what it reached and what was handed to a
  probe. Assert
  `walk.exhausted` is false and that no intrinsic is in `walk.reached` or
  `walk.handed`. It also takes the items of Maps, Sets and other iterables,
  and `reachSettled` follows promises to what they settle with. Its blind
  spots: a function that leaks only for particular arguments
  (`get("kernel")`), anything more than `calls` deep, async iterables, and
  weak collections; cover those with a forgery test. A package's own test
  imports it as `@~/tests/support/reach.ts`, not through `mod.ts`.
- **Forgery:** hand every public function a forged value (a reflected key
  with a probe, spread params, a Proxy). It panics with the package's foreign
  issue, and no probe is called.
- **Integrity:** a representation is frozen all the way down, so a second
  consumer sees the original.
- **Cross-copy:** values meant to cross copies (enum, issue, panic) keep
  crossing; values backed by tier 3 fail closed. Simulate a second copy with
  a query-string import (`./mod.ts?copy=2`).

## Struct Pattern (tier-2 storage)

A struct's params are subtle API (tier 2): any code reads and writes them
through `getStructParams` or the registered struct key. Use a struct for data
meant to be shared across copies and main/mini views; keep intrinsics in
`#private` fields, closures or a sealed box (see "Access tiers" above).

### Params with methods over them

```ts ignore
import { Struct, getStructParams } from "@sekhmet/primordials/struct";

interface CounterData {
	value: number;
}

class Counter extends Struct<CounterData> {
	constructor(initial = 0) {
		super({ value: initial });
	}

	// A method over the struct's params
	increment(): number {
		const data = getStructParams(this);
		data.value += 1;
		return data.value;
	}

	// A method over the struct's params
	getValue(): number {
		return getStructParams(this).value;
	}
}

// Usage
const counter = new Counter(10);
counter.increment(); // 11
counter.getValue(); // 11

// Subtle API (tier 2): any code can read the params
const data = getStructParams(counter);
console.log(data.value); // 11
```

### Immutable wrapper pattern

```ts ignore
import { Struct, getStructParams } from "@sekhmet/primordials/struct";

interface Point {
	x: number;
	y: number;
}

class ImmutablePoint extends Struct<Point> {
	constructor(x: number, y: number) {
		super({ x, y });
	}

	// Return new instance instead of mutating
	move(dx: number, dy: number): ImmutablePoint {
		const { x, y } = getStructParams(this);
		return new ImmutablePoint(x + dx, y + dy);
	}

	distanceTo(other: ImmutablePoint): number {
		const { x: x1, y: y1 } = getStructParams(this);
		const { x: x2, y: y2 } = getStructParams(other);
		return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
	}
}
```

## Export Organization Pattern

### When to use main/mini split vs. flat structure

The standard package structure uses a `main/`/`mini/` split to support both kitchen-sink
and tree-shakable imports. However, **small features with only one or two files don't
benefit from this split** — the overhead of the extra barrel files adds complexity with no
value.

**Use main/mini split when:**

- The feature has multiple independently tree-shakable exports (e.g. `isolate`, `eliminate`, `exit` in `@sekhmet/enum/core`)
- The feature has a meaningful difference between "kitchen sink" and "individual function" bundles

**Use flat structure (no main/mini) when:**

- The feature has only one implementation file (e.g. `runtime`)
- The feature has a small, cohesive set of exports that don't need individual splitting (e.g. `scheduler`)

An enum is never flat: it always gets a mini core, and a generated main when
it is exported, even in a flat feature or package (see "Every enum is structured like `Option` and
`Result`" below).

**Flat feature structure:**

```txt
feature/
├── mod.ts          # Single barrel re-exporting from implementation files
├── feature.ts      # Implementation (instead of mini/feature.ts)
└── feature.test.ts # Tests (instead of mini/feature.test.ts)
```

**Corresponding deno.json exports for flat features:**

```json
{
	"./feature": "./src/feature/mod.ts",
	"./feature/feature": "./src/feature/feature.ts"
}
```

**Real examples in `@sekhmet/effect`:**

- `runtime/` — flat (single file, no tree-shaking benefit)
- `scheduler/` — flat (cohesive scheduler + schedules, no benefit to splitting further); its `SchedulerState` enum is its own `scheduler-state/` feature (#110)
- `concurrency/`, `execution/` — flat: the entrypoint (`mod.ts`) hands out main values, over a mini implementation file that the mini barrels import; `execution` has no path to that file, since `./fiber/mini` exports its `fork` (#277)
- `continuation/`, `effect-error/`, `fiber-error/`, `fiber-state/`, `scheduler-state/` — one main/mini feature per enum, each with a generated main (#110)
- `effect/` — main/mini split: `./effect` → generated method-chaining `Effect` class; `./effect/mini` → functional API
- `fiber/` — main/mini split: `./fiber` → generated method-chaining `Fiber` class; `./fiber/mini` → functional API

### What a package hands out: main values (#109)

**A package with no main/mini split hands out main values,** and so does a
split package's main: its API returns the method-chaining `Option`, `Result`,
`Poll`, `Vow` and `Outcome` (from `@sekhmet/enum/option`, `@sekhmet/vow`,
`@sekhmet/panic/outcome` and so on), never the mini ones, so a main user never
reaches for mini. A package with no split chooses for its callers, who aren't
tree-shaking it. _Decided by the owner, 2026-11-24._

- **Parameters stay mini.** A main value is a subclass of the mini one, so a
  parameter typed with the mini type accepts both. Never narrow one to main.
- **Only what is handed out changes.** Internals may build and read mini
  values; convert once at the public boundary with the class's `fromMini`
  (lifetime's `Resource.start` returns
  `Vow.fromMini(started).map(Outcome.fromMini)`). A generated main gets this
  from gen-main's `wraps`.
- **Main and mini behave the same, except for the values they hand out.** That
  is the documented difference, and the only one, because of Hyrum's law: any
  observable behavior will be depended on by someone. It covers timing (what
  settles when), order, steps, how often a callback is called, laziness, what
  throws and where, what is reported, and the types a call infers (a main
  method that shares a type with its argument takes mini's signature, "Joint
  type parameters"). The documented difference is the class
  of what is handed out, and so a new object where a value is converted, and an
  adapter that holds a callback whose arguments are. Converting takes time, which
  is allowed. Where gen-main's conversion would add behavior (an operator's
  steps), write the main function by hand and borrow it, as effect's
  `joinEffect` is, and compare the two forms in tests. A conversion that predates
  the rule still breaks it: a `Promise` converts through `.then`, so it settles a
  microtask later than mini's (enum's `promiseResult` and `fallibleAsync`). Only
  effect's mains have been compared with mini so far; #281 tracks the rest. _Decided by the owner,
  2026-12-01: the rule and its reason (#281), that the adapter and the time
  converting takes are allowed (#277), and that it covers types (#237)._

- **An enum's own definition is built only from mini enums** (#110): its
  variants, and anything it holds inside it, so a variant holding an `Option`
  holds the mini `Option`. The mini core then never depends on a main module;
  main converts across types through gen-main's `wraps`.
- **Compare with main constructors.** `assertEquals` checks the class, so a
  test or example compares a handed-out value with the main `Some`, `Ready`
  or `Ok`, not the mini one.
- **Tests and examples use the forms their module hands out.** A mini test
  uses mini values and imports, a main test main ones, and a package with no
  split is main throughout, as are the root `tests/`; a mini test uses the
  mini forms of its test tooling too (`@sekhmet/matrix/mini`,
  `@sekhmet/panic/mini`'s runtime). Never import a name of the other form
  (`Ok as MiniOk`), either way; the one exception is a namespace import of
  it (`import * as mini from "…/mini"` in a main test, `import * as main`
  from the main entrypoint in a mini test) (CONTRIBUTING.md, "Tests use the
  forms their package hands out"; checked by readiness `test-forms`).

### A view's `meta`: what you read, not what you do

A value's methods act on it; what you only read about it (who's listening,
a debug label, stats) goes on a readonly `meta` property, set once as the
value is built, so reading it allocates nothing. Example: nun's main
`Sender`, `Receiver` and operator sink each have `meta.audience()`, while
`send`, `subscribe`, `close`, `values` and `lifetime()` stay on the view
(nun R18, D215 in `docs/decisions/`). Mini has no `meta`: it is free functions,
so the same read is a flat function (nun's `audience(view)`). A generated
main class gets its `meta` through gen-main's `fields` option.

### Every enum is structured like `Option` and `Result`

**Every enum has the shape of `Option` and `Result` in `@sekhmet/enum`, whether
or not its package has a main/mini split, and whether or not it is exported.**
A private enum follows the rule too: it gets the full mini core below. Its
variants are values as well as types, and every enum gets the same
predicates and unwraps. _Decided by the owner, 2026-11-24 (#110)._ An exported
enum also gets a generated main; an unexported one needs none, since nothing
outside its package can reach it. _Decided by the owner, 2026-11-29 (#110)._

**Mini** (`option/mini/core.ts` holds the first three; the functions live in
sibling files such as `predicates.ts` and `unwrap.ts`):

- a `Variants` type built with `Split`, exported under the enum's name
  (`export type { Variants as OptionVariants }`);
- a class extending `Enum<Variants>`
  (`export class Option<out T> extends Enum<Variants<T>> {}`);
- a constructor function per variant, named after it and returning the class
  (`Some(value)`, `None()`; `Ok(value)`, `Err(err)`);
- predicates (`isSome`, `isSomeAnd`, `isNone`), accessors and unwraps as free
  functions taking `self` first.

**A variant has one name.** Its kind and its constructor share one
PascalCase name, and its accessor is the camelCase form of that same name,
returning an `Option` of what the variant holds: kind `"Registered"`,
constructor `Registered(…)`, accessor `registered(self)`. `Result`'s
`Ok`/`ok` and `Err`/`err` are the model. A variant that holds nothing has
no accessor. Predicates and unwraps carry the variant's name too: `isX`,
`isXAnd`, `expectX`, `unwrapX`, `unwrapXOr`, `unwrapXOrElse`, and the
`xOr`, `xOrElse`, `mapX` and `inspectX` families where an enum has them
(`FailureMode`'s `expectFailedOpen`, `failedOpenOr`, `mapFailedOpen`;
`Outcome`'s `isPanickedAnd`, `mapPanicked`). The bare `expect`, `unwrap`,
`map` and `inspect` of an enum with a primary variant (`Option`'s `Some`,
`Result`'s `Ok`) stay bare. An accessor, predicate or unwrap for a single
variant is never named for the payload (`value`, `error`, `residue`,
`cause`): the variant's name says which variant it reads. _Decided by the
owner, 2026-11-30 (#110)._

**A helper may span variants.** A predicate, accessor, fold or converter
that reads more than one variant is named for what the group means:
machine `Rejection`'s `rejectedState` and `rejectedEvent`, `JobEnd`'s
`isHealthy`, `isFailing`, `isPassing`, `isUnhealthy` and `unmet`, and
`Outcome`'s `panicResult`. An accessor for a single variant takes that variant's name,
even when a group helper reads the same payload. _Decided by the owner,
2026-11-30 (#110)._

**Two kinds of enum are exempt from the variant names:**

- **Enums that mirror Rust keep Rust's names.** `ControlFlow`'s accessors
  are `breakValue` and `continueValue`, as Rust's
  `ControlFlow::break_value` and `continue_value` (and `break` and
  `continue` are reserved words), and `Ordering`'s predicates are `isLt`,
  `isLe`, `isEq`, `isNe`, `isGe` and `isGt`, as Rust's `Ordering::is_lt`
  and its siblings. A new exception of this kind names the Rust API it
  mirrors in its package's decision record.
- **Exotic enums keep the names their shape needs.** An enum is exotic
  when its constructors don't take one payload per variant: a variant built
  by something other than a function of what it holds, or a variant with no
  constructor at all. `Vow` is the example: `Pending` has no constructor of
  its own, since a pending vow is made with the resolver that settles it
  (`vowWithResolver()`), and `resolved(value)` and `value(vow)` read as the
  operations they are. An exotic enum's decision record says why it is
  exotic and which names it keeps.

_Decided by the owner, 2026-11-30 (#110)._

**When two enums in a package share a variant name,** their constructors
collide in the package's root barrel (job's `JobEnd` and `JobEvent` both
have `Skipped`, `Blocked` and `Canceled`; effect's `FiberError` and
`EffectError` both have `Failed`). The root leaves the colliding names out
and exports each enum's class; import the constructors from the enum's own
subpath (`@sekhmet/job/event`, `@sekhmet/effect/fiber-error`), and say so in
a comment beside the root's export:

```ts ignore
// packages/job/mod.ts
// The event constructors live at `@sekhmet/job/event`: `Skipped`, `Blocked`
// and `Canceled` would collide with JobEnd's.
export { JobEvent, type JobEventVariants } from "./src/event/main/mod.ts";
```

**Almost every enum gets the `expect…`/`unwrap…` set**, like `Option` and
`Result`: `expect` and `unwrap` (`expectErr` and `unwrapErr` for a second
payload), with `unwrapOr` and `unwrapOrElse` where they apply. An exception
needs a reason in the package's decision record: `Vow` has no `unwrap`,
because a pending vow has no value, and `vow.poll().expectReady(…)` covers it.
_Decided by the owner, 2026-11-28 (#110)._

```ts ignore
// status/mini/core.ts
import { Enum, type Split } from "@sekhmet/enum/core/mini";

/** Constructs a Status that is still loading. */
export function Loading(): Status {
	return new Status("Loading");
}

/** Constructs a Status holding its data. */
export function Success(data: string): Status {
	return new Status("Success", data);
}

/** Constructs a Status holding the error that ended the load. */
export function Failed(error: Error): Status {
	return new Status("Failed", error);
}

type Variants = Split<{
	Loading: [];
	Success: [data: string];
	Failed: [error: Error];
}>;

export type { Variants as StatusVariants };

/** A load that is still running, succeeded with its data, or failed. */
export class Status extends Enum<Variants> {}

// status/mini/predicates.ts
import { type Enum, type Isolate, isolate } from "@sekhmet/enum/core/mini";
import type { Status, StatusVariants } from "./core.ts";

/** Whether the Status is Success, narrowing it to that variant. */
export function isSuccess(
	self: Status,
): self is Enum<Isolate<StatusVariants, "Success">> & Status {
	return isolate(self, "Success");
}
```

**Main**, for an exported enum, is a class extending the mini one, with a
method per `self`-first function, a static `fromMini`, and the variant
constructors re-declared to return it. It is generated, never hand-written:
give the enum a `FEATURES` entry with `construct: "variant"` and run
`deno task gen:main` (see "Main is generated from mini" below). An unexported
enum stops at the mini core.

A flat enum (a bare `class X extends Enum<…> {}` with no constructors,
predicates or unwraps, or an exported one with no generated main) is the
retired pattern, tracked in [legacy.md](rules/legacy.md).

### Enums are immutable; slots change

**An enum value never changes.** Every function on one returns a new value, so
an enum can be covariant, and a narrowing of one stays true. Something that
changes is a separate type that holds an enum and replaces it: a **slot**.
_Decided by the owner, 2026-11-30 (#98)._

_Why:_ an in-place writer on a covariant enum type-checks and is wrong twice.
A widened view (`Latch<number, unknown>`) writes the wrong type, and a
narrowing (`if (isSome(option))`) goes stale once a helper empties the option.

**One slot class per enum that benefits** (`OptionSlot`, `LatchSlot`; no
generic `Slot`), a feature of its own beside the enum's
(`@sekhmet/enum/option-slot`), main/mini like any other.

- **It holds the enum as `state`, and replaces it.** It never writes to the
  enum it holds, so what went in and what comes out share nothing with it.
- **`state(self)` is an immutable snapshot**, whose guards narrow. Main may wrap
  it anew on each read, so compare snapshots by content.
- **Its own predicates return `boolean`**, never `self is …`.
- **It is invariant, `in out`, with a required params field that takes each
  type parameter as an input.** TypeScript doesn't check `in out` between a
  subclass and its base, so without the field a main `OptionSlot<string>`
  fits a mini `OptionSlot<unknown>`; were it optional, a `Struct` view that
  drops it would. Every slot shares one function, so slots compare as equal.
- **Its writers live in `mini/mutation.ts`**, which gen-main keeps out of
  `joint`. One that can leave the slot unchanged and has nothing else to hand
  back returns the slot (`deactivate`), and one that replaces returns the enum
  the slot held (`take`, `activateReplace`).
- **Main hands out main enums**, through gen-main's `wraps`
  (`construct: "params"`).
- **Type-test it**: widening main to main, mini to mini and main to mini is
  refused (`@ts-expect-error`), and a narrowed snapshot survives a write.

```ts ignore
// option-slot/mini/core.ts
export interface OptionSlotParams<T> {
	/** The option held now. A write replaces it and never changes it. */
	state: Option<T>;
	/** Never called. It takes `T` as an input, so a slot stays invariant. */
	readonly accepts: (value: T) => void;
}

export class OptionSlot<in out T> extends Struct<OptionSlotParams<T>> {}
```

**The method view is accepted.** A main slot's methods are checked bivariantly,
so a structural type written by hand with a wider parameter
(`{ insert(value: unknown): unknown }`, or a `Struct` whose params declare
`accepts` as a method) accepts an `OptionSlot<string>`.
TypeScript makes that trade everywhere (`Map.set`, arrays). Document it in the
slot's TSDoc; don't engineer around it. _Owner, 2026-11-21 (#98)._

**Exceptions:**

- **`Vow`** changes in place, once, from pending to resolved. Only its resolver
  writes to it, so widening is safe. `isResolved` narrows to a state that
  never changes, and `isPending` returns `boolean`, so no narrowing goes stale
  (#244).
- **Effect's `FiberState` and `SchedulerState`** change in place today. Making
  them snapshots is #209; they are debt, not precedent.

### Granular exports in deno.json

```json
{
	"name": "@sekhmet/package",
	"version": "0.1.0",

	"exports": {
		// Kitchen sink - everything
		".": "./mod.ts",

		// Feature-level exports
		"./core": "./src/core/main/mod.ts",
		"./utils": "./src/utils/main/mod.ts",

		// Mini (tree-shakable) feature exports
		"./core/mini": "./src/core/mini/mod.ts",
		"./utils/mini": "./src/utils/mini/mod.ts",

		// Individual function exports
		"./core/mini/isolate": "./src/core/mini/isolate.ts",
		"./core/mini/eliminate": "./src/core/mini/eliminate.ts",
		"./utils/mini/transform": "./src/utils/mini/transform.ts"
	},

	"imports": {
		"@/": "./"
	}
}
```

### Re-export pattern

```ts ignore
// packages/package/src/core/mini/mod.ts
// Collect all mini exports in one barrel file
export * from "./isolate.ts";
export * from "./eliminate.ts";
export * from "./exit.ts";
export * from "./core.ts";

// packages/package/src/core/main/mod.ts
// Generated from the mini barrel by `deno task gen:main` (see below).

// packages/package/mod.ts
// Top-level re-exports all main features
export * from "./src/core/main/mod.ts";
export * from "./src/utils/main/mod.ts";
```

### Main is generated from mini

Mini is the hand-written source of truth: free functions, tree-shakable one by
one. Main is the method-chaining API (`Some(1).map(f).unwrapOr(0)`), in the
style of Zod v4's main/mini split, and it is **generated** from mini by
`scripts/gen-main`. Never edit a `main/mod.ts` listed in
`scripts/gen-main/src/config.ts`; it starts with
`// GENERATED by scripts/gen-main — do not edit`.

The workflow:

1. Write or change the mini function (with JSDoc and an `@example`).
2. Run `deno task gen:main` to regenerate every main module.
3. Commit the mini change and the regenerated main modules together.

`deno task gen:main --check` regenerates in memory and exits non-zero, listing
each stale file, when a checked-in main module differs from what mini
produces.

To give a new feature a generated main, add an entry to `FEATURES` in
`scripts/gen-main/src/config.ts`:

```ts ignore
{
	entrypoint: "@sekhmet/enum/option", // the public main entrypoint
	mini: "packages/enum/src/option/mini/mod.ts", // the mini barrel
	output: "packages/enum/src/option/main/mod.ts", // the generated file
	primary: "Option", // the mini class main extends
	construct: "variant", // "variant" for Enum subclasses, "params" for plain Structs, "executor" for Vow
	mappers: ["map"], // optional: the main method mapping each type argument
	wraps: [{ type: "Result", from: "../../result/main/mod.ts", mappers: ["map", "mapErr"] }], // optional
	uncurry: [], // optional: curried functions whose method takes the inner parameters
	constrained: [], // optional: self-first functions forced into the `this`-parameter form
	joint: [], // optional: methods that take mini's signature, with self as this
	omit: [], // optional: mini exports to leave out of main
}
```

### What the generator produces

For `class Option<T> extends Enum<…>` in mini, main gets one plain class,
`class Option<T> extends mini.Option<T>`, holding only that type's own
functions as methods. Mini `Option` still extends mini `Enum`, so a main
`Option` is `instanceof` both mini classes and every mini function accepts it.

- **Methods.** Every exported mini function whose first parameter is
  `self: <Primary>` becomes a method. `self` becomes `this`, `self is X`
  becomes `this is X`, `asserts self is X` becomes `asserts this is X`, and
  overloads are kept. When only some overloads take a receiver a method can
  (enum's `match`, whose union overload takes `self: OneFamily<S>`), the
  method is built from those alone and the mini function keeps them all
  (#316). Type parameters that `self`'s type fixes become the
  class's; the rest stay on the method (`filter<T, U extends T>` becomes
  `filter<U extends T>`). JSDoc is copied without `@param self`, and
  `@see {@link mini.fn}` is added.
- **Receiver-constrained methods.** When `self`'s type arguments are not
  distinct type parameters of the function (`self: Option<Option<T>>`,
  `self: Poll<Result<T, E>>`, `self: Pair<A, A>`), the function is Rust's
  method on a constrained impl block (`impl<T> Option<Option<T>>`). Its
  method declares that shape as a `this` parameter and keeps every type
  parameter as its own: `flatten<T>(this: Option<mini.Option<T>>): Option<T>`.
  The outer class is spelled main, the arguments mini (like any parameter).
  A call on a receiver of another shape fails to type-check, though
  autocomplete still lists the method on every receiver. The method's type
  parameters may share the class's names, since it uses none of the
  class's. A namespace method can't constrain its receiver; generation
  rejects one.
- **Forcing the constrained form.** A plain receiver whose type argument the
  class would fix, but which should be inferred from the receiver and the
  arguments together, is listed in the feature's `constrained`. Its method
  then keeps every type parameter and takes the receiver as `this`:
  `or<A>(this: Box<A>, other: mini.Box<A>): Box<A>`, so a receiver typed
  `Box<never>` widens to the argument's `A`. A listed name that isn't a
  `self`-first function of the feature, or whose receiver isn't
  `self: Primary<…>`, fails generation. Every type parameter comes before the
  method's own and has no default, so for a new method use `joint` (below).
- **Joint type parameters.** Where a method's receiver and argument both supply
  a type parameter (`E` in `andThen`, `T` in `or`), main infers it as mini
  does: the method is mini's own signature with `self` moved to a typed `this`,
  one signature, so a call infers exactly what the mini call does and joins
  what it joins (#237, enum decision 6). `None().or(Some(1))` is an
  `Option<number>`, two string-literal errors become a union, a `null` fallback
  makes a `number | null`, and of two classes where one structurally fits the
  other the wider wins. Unrelated types are an error at the call. A method
  works this way when the feature's `joint` lists it:
  `joint: [{ name: "andThen", parameters: ["E"] }]`.

  ```ts ignore
  // Option
  or<SelfT = T>(this: mini.Option<SelfT>, optionB: mini.Option<SelfT>): Option<SelfT> {

  // Result, whose `and` erases `T`
  and<U, SelfE = E, SelfT = unknown>(
  	this: mini.Result<Erased<SelfT>, SelfE>,
  	res: mini.Result<U, SelfE>,
  ): Result<U, SelfE> {

  // Effect
  andThen<U, SelfI = I, SelfE = E, SelfT = T>(
  	this: mini.Effect<SelfI, SelfT, SelfE>,
  	nextStep: (value: SelfT) => mini.Effect<SelfI, U, SelfE>,
  ): Effect<SelfI, U, SelfE> {
  ```

  - **Why mini's signature:** main and mini behave the same except for the
    values they hand out, types included (#281, "What a package hands out"),
    because of Hyrum's law. The forms before (#238's erased receiver with
    `readers`, then #250's "the receiver decides" with `Decided`) each inferred
    differently from mini somewhere, and #250's accepted #285's wrong steps.
  - **Order:** the method's own parameters come first, so explicit type
    arguments still fit, then the listed joint ones, then the rest the receiver
    passes, each named `Self` and the class's name for it and defaulting to the
    class's, or to `unknown` where mini erases it (`Erased<A>`), since nothing
    infers it.
  - **Receiver:** `this` is mini's `self` type as mini spells it, erasures
    included (`Erased<A>`), so a narrowed receiver and a union of receivers
    infer as they do in mini (see "Writing mini so main generates cleanly").
    A union whose callback would be handed different types
    (`(Result<string, E> | Result<number, E>).andThen(…)`) is rejected, as in
    mini: a covariant annotation fixes it (`const r: Result<string | number, E> = u`).
  - **Terminals aren't covered.** `joint` generates one, but `unwrapOr` and
    `unwrapOrElse` on main keep the class's type until #237 settles their form,
    so don't list one.
  - **Schema's exact receivers** (`this & Schema<…>`) don't fit: `joint` takes
    plain receivers, so they would need a form of their own.
  - **Pin each joint method** with an `infers-as-mini.test.ts` that writes its
    calls through both forms and compiles only where they infer alike (pairs of
    types, arms, narrowed receivers, unions of receivers, a step by name,
    generic code, and a control), as `Option`'s, `Result`'s and `Effect`'s do.
  - **A subclass that overrides the method** repeats its signature, and a
    joint method pulled off its receiver (`const { or } = option`) can't be
    called.
  - **TypeScript's bug** (microsoft/TypeScript#65752, #285): in generic code, a
    wrong fallback off a nullable receiver (`Result<T | null, E>`,
    `Effect<I, T | null, E>`) compiles after a right one, in one chain or in two
    calls, in main and mini alike, and annotating the steps or the function's
    result doesn't catch it. The opposite order (`r.or(other); r.or(next)`)
    crashes TypeScript 5.8 to 6.0 ("Debug Failure. No error for last overload
    signature"); 7.0 reports the error.
  - **A narrowed receiver is read from its variant,** in both forms (enum
    decision 7, accepted and pinned). After `isOk` or `isOkAnd`, the `Ok`
    value's type is taken for the error too, so a next step that names any
    error, even the receiver's own, is rejected; after `isErr` or `isErrAnd`,
    the error's type is taken for the value, so even `r.or(Ok(0))` on a
    `Result<number, E>` is; and generic `isOk(first) ? and(first, next) : …`
    never compiles, even when `next` shares `E`. Name the types, in each
    form's order: `r.and<never, E>(Err(e))`, `r.or<never, number>(Ok(0))` and
    `first.and<U, E>(next)` in main; `and<number, E, never>(r, Err(e))`,
    `or<number, E, never>(r, Ok(0))` and `and<T, E, U>(first, next)` in mini.
    Or annotate the receiver back to the whole `Result`.
  - **Narrowed mini receivers.** Mini's `isOkAnd` and `isErrAnd` on a main
    receiver leak the variant's kind into the other type (a
    `Result<1, 1 | "Ok">` where a mini receiver gives `Result<1, 1>`), so the
    same call infers differently on the two receivers (enum decision 6, known
    gap; pinned in `Result`'s `infers-as-mini.test.ts`).

  Generation fails for a name that isn't a `self`-first function with a plain
  receiver, an overloaded or repeated one, or one in a `mutation.ts` module
  (it writes through its receiver, so a wider parameter is unsound); for a
  parameter the receiver doesn't pass or no argument supplies; and for a name
  already taken, here or by a nested function.
- **Narrowed receivers.** `self: N & Primary<A, B>`, in either order (an
  already-narrowed variant, such as `Enum<Isolate<…>> & BreakerState`),
  becomes a method with the class's type parameters and the whole
  intersection as its `this` parameter. With it, an overload can apply to
  a narrowed receiver only: a guard can return `boolean` there, so its
  false branch doesn't collapse a narrowed receiver to `never`, and narrow
  `this` everywhere else. Overloaded type predicates are kept; overloaded
  assertions are rejected. A namespace method can't take a narrowed
  receiver; generation rejects one.
- **Examples.** Every example copied into main (methods, constructors, the
  class) is rewritten for main: calls of any function that became a method
  move to method form, and imports from `<entrypoint>/mini` (or a mini
  subpath) move to `<entrypoint>`, dropping the names that are now methods.
  So write mini examples against the mini entrypoint with explicit imports;
  `deno test --doc` then checks both forms.
- **Chaining.** A method whose mini return type is the primary type (at the
  top level) returns the main class. The result goes through the class's
  static `fromMini`, which returns the value unchanged when it already is a
  main instance (so methods that return `self` keep its identity) and
  otherwise returns a main view built from the mini instance's struct params
  (Struct-based classes pass the params to the constructor; Enum-based ones
  are built from the variant, and `Vow`, whose constructor takes an
  executor, with an executor that does nothing; both are then rebound to the
  same params through the `struct` symbol). Most views share the params object, so a change through
  either is visible through both. A class whose constructor builds its own
  params object, such as schema's `Schema` (whose constructor takes a
  `SchemaInit` and fills in its defaults), copies them instead: the view holds
  the same `parse`, `node` and `annotations`, and since these are immutable
  the copy can't be observed.
- **Fields.** A Struct-based primary (`construct: "params"`) can declare
  readonly fields under `fields` in the config: each renders
  `readonly <name>: <type> = <init>(this);`, so it is built once per
  instance (a `fromMini` view included) and reading it allocates nothing.
  The type and its builder come from a hand-written module next to the
  generated one (nun's `meta`, from `receiver/main/meta.ts`).
- **A converting `fromMini`.** Where a view should convert what it hands
  out, not only share the params, `fromMini` in the config names a
  hand-written converter (`{ function, module }`): the static declares one
  overload per overload of it, each with its docs, keeps a main
  instance, and hands any other to it. nun's `Receiver.fromMini` makes a
  mini receiver's ends main this way (`withMainEnds`,
  `receiver/main/main-ends.ts`). Not with `payloads`.
- **Rule: conversions to another feature's type return that feature's main
  class.** In main, chaining never drops back to mini, even across types:
  `Some(1).okOr("e")` is a main `Result`, `Ok(1).ok()` a main `Option`,
  `fiber.joinEffect()` a main `Effect` (from a hand-written main function it
  borrows, since mapping an `Effect` would add fiber steps). A feature lists the other features'
  types it returns under `wraps` in `scripts/gen-main/src/config.ts`; they
  convert through that class's `fromMini` exactly like the primary.
- **Where conversion applies.** Every position of a return type that a caller
  receives a value from:
  - the return type itself (`Option<T>`);
  - the one member of a returned union of a converted type and the
    `undefined` and/or `null` keywords (issue's `readIssue` returns
    `Issue<unknown> | undefined`): a nullish value is returned as is, in
    braced statements, and the rest converts. Only at the top level of a
    return type;
  - a wrap target nested in a wrap target's type arguments
    (`transpose` returns `Result<Option<T>, E>`), converted through the outer
    class's mapper for that argument, declared as `mappers` in the config
    (`["map", "mapErr"]` for `Result`). The outer value is then a new instance
    produced by that mapper rather than a view of the mini one;
  - the plain elements of a returned tuple (`unzip` returns
    `[first: Option<T>, second: Option<U>]`);
  - the required fields of a returned interface of the barrel
    (`vowWithResolver` returns `VowWithResolver<T>`, whose `vow` is a
    `Vow<T>`). Main re-declares the interface with those fields spelled as
    main classes, and converts a returned value by spreading it and
    replacing each one. Only an interface of plain properties (no `extends`,
    methods, call or index signatures) that a function of the barrel returns
    and none takes as a parameter is re-declared; an optional field that
    would convert fails generation;
  - an Enum primary's variant payloads, when its feature declares
    `payloads` (lifetime's `Phase` holds its `EndReport` in `Ended`, and
    `Registration` a `Vow` of a `Result` in `AfterEnd`). A listed variant's
    payload is a barrel interface (`record`) or bare: a wrap target itself,
    read from the variants alias
    (`Split<{ … }>`) and spelled out there, since wrap targets match by name
    (`Result<C, EndFailure<C>>`, not an alias of it); only the listed
    variants of that alias need to decode. Main re-declares each
    payload interface, and the variants alias as the listed variants over
    their main payloads plus mini's others (`Eliminate`), types the main
    class's struct params with those variants (through a merged interface,
    as `Struct` does), and converts each listed payload in `fromMini`,
    passing the others through and rebinding the source's params so both
    still share one state. `match` arms, accessors and unwraps then see
    main values. A payload interface is spelled as main in return types and
    in a callback's arguments (below); other parameters keep the mini one,
    so they accept mini values;
  - the arguments a method's callback receives (mini `join`'s
    `finalizer: (result: Result<T, FiberError<E>>) => void`, spelled out as a
    wrap target must be, not as its alias `Finalizer<T, E>`: main's hands it
    a main `Result` of a main `FiberError`). The main method types each argument
    that has a main form (a wrap target, a re-declared interface or
    payload) as main, and passes the mini
    function an adapter, `($arg0) => { return onEnded(convert($arg0)); }`,
    that converts it with the same `fromMini` view or field replacement a
    return type gets, so it shares state. An optional callback is adapted
    only when given (`onEnded && (…)`). A callback's return flows back
    into mini unconverted, since a main value is a mini one; a generic
    callback, one with a rest or destructured argument, or one whose
    argument converts as a tuple, an iterable or an optional union is passed
    through as it is.
    Overloads that adapt a callback share one implementation that adapts
    it, so they must declare the same parameters, names included, or
    generation fails. An overloaded callback that only takes the
    feature's variant payloads (`payloads`) is forwarded as it is: the
    values in its variants are main already;
  - the yielded values of a returned `Generator`/`IterableIterator` whose
    return type is `void`; the method becomes a generator that re-yields each
    value, so it stays lazy (`Enum.iterAnyIsolated`);
  - the fulfilled value of a `Promise` in any of these positions
    (`promiseResult` returns `Promise<Result<T, E>>`), converted through
    `.then`, which settles one microtask later than the mini promise;
  - the return value of a non-generic function type in any of these positions
    (`fallible` returns `(...args: A) => Result<U, E>`, and `fallibleAsync`
    `(...args: A) => Promise<Result<U, E>>`). The wrapper binds the mini
    function to a name, so the mini call still runs once, and returns a
    function whose every call converts; a curried function is bound the same
    way at every level. It forwards arguments but not `this`.

  Parameters keep their mini types (they accept main and mini values alike),
  except a method callback's arguments (above), as do positions the generator can't convert without changing behavior:
  other unions, tuples with optional elements, generators with a non-`void` return
  value, async iterators (converting each step would settle it a microtask
  later than mini's; nun's `values` is a hand-written main instead), generic function types (their wrapper couldn't stay generic),
  `PromiseLike`s other than `Promise`, and other generic containers.
- **Import cycles.** Because of that rule, main modules that convert to each
  other import each other (`option/main` ↔ `result/main`; `latch/main` imports
  both). The cycle is safe because a generated module uses another feature's
  class only inside function and method bodies, never while the module
  evaluates; `scripts/gen-main/src/cycle.ts` checks every generated module for
  module-scope uses and fails generation if it finds one. The cost is bundle
  size: importing any of these main entrypoints pulls in the main classes it
  converts to (and theirs), so `@sekhmet/enum/option` also loads
  `@sekhmet/enum/result`'s main module. Use the mini entrypoints when bundle
  size matters.
- **Views (`views` in the config).** A Struct-based primary can carry
  _views_: own properties holding the children a value was built from
  (schema's `object(…).shape`; see the schema design's "Typed sub-schemas
  (#37)"). Its config entry sets
  `views: { any: "AnySchema", subclassCode: "schema/SubclassView" }`,
  naming the mini alias every value is assignable to and the code of the
  issue `fromMiniView` panics with, and each wrap target of it sets
  `views: true`. Then:
  - main gets a static `fromMiniView`, which builds a main instance over the
    same params and copies the value's own properties (the view) onto it.
    It always copies (a main receiver's view comes along too) and, on any
    other prototype than mini's or main's class, panics as
    `Panic (schema/SubclassView)`, caused by an issue of that code whose
    value holds the instance (`{ schema: self }`, a module-private
    `SubclassViewInfo`), since a subclass would lose its behavior in the
    copy;
  - a returned intersection naming exactly one wrap target
    (`Schema<I, O, E> & ObjectView<S>`) spells the target as main and
    converts through `fromMiniView`; a second wrap target, or one whose type
    arguments convert, fails generation;
  - two more receiver forms keep the receiver's exact type, rendered
    `this`: `self: S & Schema<A, B, C>` with `S extends Schema<A, B, C>`,
    and `self: S` with `S extends AnySchema` (`annotate` returns `this`);
    an options type parameter constrained to `Schema<A, B, C>` that a field
    method's receiver fills (`array`'s `item`) is `this` too;
  - a namespace class (`SchemaWith`) gets a `Self` type parameter bounded by
    the _mini_ primary, which its getter fills with `this`; its methods
    render the exact receiver as `Self`. The bound must stay mini: holding
    the main class makes TypeScript's variance measurement circular (#31).
- **Enum narrowings.** A returned intersection of one wrap target that has
  no views with enum's own `Enum`s only (imported from `@sekhmet/enum/core`
  or one of its subpaths), such as
  `Enum<Eliminate<JobEndVariants<T>, "Failed">> & JobEnd<T>`, is a
  narrowing of the target's variants. Main spells the target as its main
  class with its type arguments as they are (the narrowing names them in
  mini, so they are not converted), and converts through
  `Object.assign(Target.fromMini(value), value)`, which keeps the
  narrowing's type with no cast. No generated main uses this path today:
  job's `catchFailure`, the one narrowing, converts its `Result` through a
  return mapper (below). Any other member beside a target without views
  still fails generation.
- **Return mappers.** When the function built the wrap target in a
  narrowing's type argument itself (`catchFailure`'s `Succeeded(Ok(value))`),
  its feature lists it under `returnMappers`
  (`{ name: "catchFailure", map: "map", target: "Result" }`). Main then
  spells that argument as main in both members, converts with
  `Target.fromMini(value).map(($value0) => { return Result.fromMini($value0); })`
  (the primary's mapper for that argument, which leaves the user's value
  inside alone), and re-applies the narrowing the mapping widened with
  `assertEliminated`, which panics with an `enum/ForbiddenVariant` issue
  otherwise, as mini does. Only a
  narrowing of one string-literal kind (`Enum<Eliminate<V, "K">> & P<…>`)
  whose variants take the same argument can be mapped.
- **Error conversions.** A type parameter no wrap target can name, whose
  values still hold enums deeply (schema's `E`: a `SchemaIssue`, or
  `Issues` of them), converts through a hand-written function: the
  feature's `errors` option names the parameter, the functions that convert
  it, the type spelling it and the converter
  (`{ parameter: "E", functions: ["parse", "parseSync"], type: "MainError", convert: "toMainError", from: "../../issue/main/error.ts" }`).
  Where the parameter appears in those functions' return types, reached
  through wrap targets' mappers, main spells it `MainError<E>` and converts
  its value with `toMainError`.
- **Functions that return their receiver.** A mini function that returns
  its first argument itself, retyped (`brand`), is declared in the config:
  `identities: ["brand"]` on its feature, `identity: true` on a borrowed
  method. Main then returns a value that is already the main class (a
  subclass included) as is and converts only a mini one, since
  `fromMiniView` panics on a subclass and the receiver's identity is the
  point. Generation fails if such a function returns no converted value.
- **Constructors and other free functions.** A function without `self` whose
  return needs converting (`Some`, `None`, `maybe`,
  `compareNumbers`, `fork`, `fallible`, `fallibleAsync`, `promiseResult`) is
  re-declared in main as a wrapper that returns main classes, so
  `Some(1).map(…)` chains. Everything else mini exports is re-exported
  unchanged.

```ts ignore
// mini/transform.ts
export function map<T, U>(self: Option<T>, mapping: (value: T) => U): Option<U> { … }

// main/mod.ts (generated)
export class Option<out T> extends mini.Option<T> {
	static fromMini<T>(self: mini.Option<T>): Option<T> {
		if (self instanceof Option) return self;

		const params = getStructParams(self);
		const view = new Option<T>(...params.variant);
		view[struct] = params;

		return view;
	}

	map<U>(mapping: (value: T) => U): Option<U> {
		return Option.fromMini(mini.map(this, mapping));
	}
}

export function Some<T>(value: T): Option<T> {
	return Option.fromMini(mini.Some(value));
}
```

Functions whose first parameter is not `self` of the primary type (e.g.
`fork(self: Runtime, …)` in fiber, whose primary is `Fiber`) never become
methods.

**A hand-written main: panic's core** (`packages/panic/src/main/mod.ts`).
Its runtime doesn't fit the generator, for two reasons:

- `definePanicRuntime` returns a record of functions, not a class, and the
  member to convert, `catchUnwind`, is a _generic_ function type
  (`<T>(fn) => Vow<Outcome<T>>`). A converting wrapper
  couldn't stay generic, so the generator leaves such positions mini (see
  "Where conversion applies"), and main would re-export the mini runtime.
- The barrel's `defaultPanicHook` takes a destructured parameter, which the
  generator rejects.

So main is written by hand and is not listed in `config.ts`. It re-exports
mini's `Panic`, registry and hook types unchanged, and re-declares only
`PanicRuntime`, `PanicBoundary` and `definePanicRuntime`. Its
`definePanicRuntime` wraps a mini runtime (one hook, one report-once record)
and converts `catchUnwind`'s vow the way the generator converts a `Vow` wrap
target (schema's `parse`): `Vow.fromMini(vow).map(Outcome.fromMini)`. A main vow's dependents still run
inside the boundary, since they run inside the mini vow's. Change it by hand
when the mini runtime's surface changes, and keep its tests
(`src/main/mod.test.ts`) in step.

### Writing mini so main generates cleanly

- Name the receiver `self` and type it as the primary class with each of the
  class's type parameters passed as a distinct function type parameter
  (`self: Latch<A, I>`). Don't name another type parameter after one of the
  class's, nor `Self` on a namespace method. For a method that exists only
  for one shape of receiver, type `self` as that shape
  (`self: Option<Option<T>>`); it becomes a `this` parameter.
- **A type parameter the function doesn't use** is `Erased<T>` (from enum
  core), so a union of receivers may disagree on it:
  `and<T, E, U>(self: Result<Erased<T>, E>, res: Result<U, E>)`. gen-main
  reads it as the plain receiver. Done for `Option`'s `and` and `Result`'s
  `and` and `or` (#237).
- **Where a predicate narrows the primary to one variant**, a receiver typed
  `self: Result<T, E>` infers its types position by position from the narrowed
  variant: after `isOk`, `and(r, Err(x))` takes the `Ok` value's type for the
  error, and rejects another. That is accepted (enum decision 7): don't add a
  type-only member for the compiler to read instead, since a type describes
  what values hold at runtime. Pin the rejection with a `@ts-expect-error`.

- To return a view of the receiver, capture it exactly:
  `self: S & Schema<I, O, E>` with `S extends Schema<I, O, E>` (TypeScript
  infers both), never a generic `S extends AnySchema` with `Input<S>` in the
  return (the conditional defers when `S` is `this`), and never a view type
  parameter over an intersection (`self: Schema<I, O, E> & V` infers `V` as
  the whole argument); only `fromMiniView` uses that form.
- Annotate every return type (`isolatedDeclarations` already requires it).
- Use plain or rest parameters; destructured or defaulted parameters are
  rejected.
- Don't start a parameter name with `$`: generated code reserves that prefix
  for its own locals (`$converted`, `$item`, `$element0`, `$value0`,
  `$args0`), so they never collide with a parameter, and generation rejects a
  parameter that uses it.
- If generation fails, `deno task gen:main` names the feature, the symbol and
  the reason.

### Parameters: one object, except the receiver

Functions with more than one parameter take a single object parameter
(`prefix({ issues, path })`, `object({ shape, unknownKeys })`), so call sites
name every argument. The one exception is a self-first mini function the
generator turns into a main method: `map(self, mapping)` keeps its positional
`self`, because its main form is the one-argument method `value.map(mapping)`
and every package shares that convention. _Confirmed by the owner,
2026-11-16._

## Type Utility Patterns

- **No member exists only for the compiler.** A type describes the values a
  program holds at runtime: infer from real members or the class's own type
  parameters, never from a phantom like `declare readonly "~types"?: …`
  (enum decision 7, D111 in `docs/decisions/`, 2026-12-02).

### The one sanctioned `as`

Package source has no `as` cast (`as const` is no cast): narrow, parse or
fix the type instead. One kind is sanctioned (owner, 2026-12-13): the
static type of a value TypeScript can't relate to what it stands for at
runtime, such as a Proxy over an empty shell standing for a `T`. Even
then:

- **One function holds it,** with a why comment, and every caller goes
  through it: atum's store has `described<T>(value: object): T` in
  `src/store/kernel.ts`, `return value as T`.
- **Never an overload or a lying type guard** to hide the assertion: they
  assert the same thing where a reader can't grep for it.
- **The readiness check `as-casts` counts it,** from the allowances in
  `scripts/ci/src/readiness/as-casts.ts`: each file keeps exactly the
  casts it is allowed. A new cast fails the gate; a new sanctioned one
  needs an entry in `SANCTIONED_CASTS` with its reason, which review
  checks against this rule. The older casts are `LEGACY_CASTS`, debt that
  only goes down (`.claude/rules/legacy.md`).

### Extracting variant information

```ts ignore
import type {
	Kinds,
	Values,
	Isolate,
	Eliminate,
} from "@sekhmet/enum/core/mini";

type MyVariants =
	| [kind: "A", value: string]
	| [kind: "B", value: number]
	| [kind: "C"];

// Get all possible kind strings
type AllKinds = Kinds<MyVariants>; // "A" | "B" | "C"

// Get all possible values
type AllValues = Values<MyVariants>; // string | number | undefined

// Isolate a specific variant
type OnlyA = Isolate<MyVariants, "A">; // [kind: "A", value: string]

// Eliminate a specific variant
type NotA = Eliminate<MyVariants, "A">; // [kind: "B", value: number] | [kind: "C"]

// Get value type of a specific variant
type ValueOfA = Values<Isolate<MyVariants, "A">>; // string
```

### Inferring enum type from instance

```ts ignore
import type { InferEnum } from "@sekhmet/enum/core/mini";
import type { Option } from "@sekhmet/enum/option/mini";

// Extract the variant type from an Enum class
type ExtractedVariants = InferEnum<Option<number>>; // OptionVariants<number>
```

### Split helper for ergonomic variants

```ts ignore
import type { Split } from "@sekhmet/enum/core/mini";

// Instead of writing tuples manually:
type ManualVariants =
	| [kind: "Success", value: string]
	| [kind: "Error", error: Error]
	| [kind: "Pending"];

// Use Split for better ergonomics:
type ErgonomicVariants = Split<{
	Success: [value: string];
	Error: [error: Error];
	Pending: [];
}>;

// Both produce the same type
```

## Testing Patterns

Every test names its magic values and gives each assertion a should-string
(CONTRIBUTING.md, "Name magic values" and "Every assertion says what should
hold"). `assertType` takes no message.

Tests are exemplary (CONTRIBUTING.md, "Tests are exemplary"): a reader learns
the API from them. Each test file opens with a `/** … */` doc comment before
its imports saying what it shows (and, for an integration test, which
packages it exercises). Incidental setup moves into a helper named for its
intent, with TSDoc and object parameters, while the call under test stays in
the test body. Each Given names one concept in a short line, a why comment
(at most two lines) explains a line whose reason isn't visible, and each
Given/When/Then comment has a blank line before it unless it opens its block
(`sekhmet/room-to-breathe` checks that one; review checks the rest).

### Setup helper pattern

```ts ignore
/** How `Latch` releases its waiters, once and in order. */

import { assertEquals } from "@std/assert";
import { Latch } from "./latch.ts";

/** A latch with `count` waiters queued on it, recording the order they wake. */
function latchWithWaiters(count: number): {
	readonly latch: Latch;
	readonly woken: readonly number[];
} {
	const latch = new Latch();
	const woken: number[] = [];
	for (let waiter = 0; waiter < count; waiter++) {
		latch.wait(() => woken.push(waiter));
	}
	return { latch, woken };
}

Deno.test("release wakes every waiter in the order they queued", () => {
	/** How many waiters queue on the latch. */
	const WAITERS = 3;

	// Given: a latch with waiters queued on it
	const { latch, woken } = latchWithWaiters(WAITERS);

	// When: it is released
	latch.release();

	// Then: each waiter woke, first queued first
	assertEquals(woken, [0, 1, 2], "waiters should wake in queue order");
});
```

### Type assertion pattern

```ts ignore
import { assertType, type IsExact } from "@std/testing/types";

Deno.test("validates type inference", () => {
	// Given: a success status
	const input: Status = Success("data");

	// When: it is narrowed and unwrapped
	if (isolate(input, "Success")) {
		const value = union(input);

		// Then: the value has the exact type
		assertType<IsExact<typeof value, string>>(true);
	}
});
```

### Exact, rejection and variance type tests

`IsExact` alone is not enough for a public generic type. Write all three kinds
(see CONTRIBUTING.md, "Type tests: exact, rejection and variance"):

1. **Exact:** `assertType<IsExact<…>>(true)` for what it infers.
2. **Rejection:** `// @ts-expect-error` on the one line that must not compile:
   forging the type by hand, narrowing it, reading a member an operation
   removed.
3. **Variance:** assignment between instantiations, widening accepted and
   narrowing rejected, in more than one order.

Implementer briefs and reviews check all three. _Why: two reviews (2026-11-16)
found a forgeable typed key and an order-dependent variance bug past 600+
passing tests, nearly all `IsExact`._

### Nested step pattern for complex tests

```ts ignore
Deno.test("complex feature behavior", async (t) => {
	// Given: a test setup
	const setup = createTestSetup();

	await t.step("handles success case", () => {
		// When: it processes a success
		const result = setup.process("success");

		// Then: the result is Ok
		assertEquals(unionKinds(result), "Ok", "a success should be Ok");
	});

	await t.step("handles error case", () => {
		// When: it processes an error
		const result = setup.process("error");

		// Then: the result is Err
		assertEquals(unionKinds(result), "Err", "an error should be Err");
	});

	await t.step("validates type narrowing", () => {
		// When: it processes a success
		const result = setup.process("success");

		// Then: narrowing to Ok gives the Ok variant's type
		if (isolate(result, "Ok")) {
			assertType<IsExact<typeof result, Enum<Isolate<Result, "Ok">>>>(true);
		}
	});
});
```

## Panics

A panic propagates, unless your code runs on a stack nobody's waiting on.
Then the API takes a `PanicBoundary`, which catches the panic, reports it
once and hands back a `Vow<Outcome>`. From there it is a `Panicked` value
that combinators pass through untouched.

1. **Propagate by default.** Code that runs your callback synchronously,
   inside its caller's own call, lets a panic propagate and takes no
   runtime. Examples: `Option.map`, or `vow.map` on a resolved vow.
2. **Catch only where no caller is waiting.** An API that runs user code on
   a stack the caller doesn't own takes `panics: PanicBoundary`: later, from
   a timer or scheduler, from another party's `send`, or inside a promise
   callback. In practice that is the "app" builders (machine, channels,
   lifetimes, the breaker) and anything that settles asynchronously.
3. **Never catch without reporting.** Code without a runtime never catches a
   panic into an `Outcome`: a `Panicked` that nobody reported vanishes
   silently if dropped. The only two legal moves are to propagate the panic,
   or to catch it at a boundary that reports it.
4. **The boundary that catches a panic reports it once, by identity,** and
   hands back a `Vow<Outcome<T>>`. Once is per runtime:
   another runtime the same payload passes through reports it again, once.
   **A foreign throw** (of anything but a `Panic`) is wrapped at the first
   boundary in a `Panic (Foreign)` whose `cause` is the thrown value; the
   wrapper is what is reported and what travels, so a primitive is reported
   once too. A runtime remembers a thrown object's wrapper, so one failure
   several boundaries catch raw is reported once; a primitive thrown again is
   a new panic (panic decisions 1 and 2, D255 and D256 in `docs/decisions/`). **A vow's dependents:** a single
   throw in a `resolve` comes out unchanged, through any chain of derived
   vows, so `panics.catchUnwind(() => resolve(x))` reports a single throwing
   waiter once, even one that unwraps an already-reported `Panicked`. A panic
   that is one of several thrown in the same `resolve` may be reported
   again, inside vow's `Panic (vow/DependentsThrew)`, whose issue holds them
   all: report-once goes by identity and never looks inside an issue's
   value, so that panic is one payload. _Report-once was given up there on
   purpose (owner, 2026-11-28 and 2026-12-03; vow decisions 5
   and 9, D294 and D298 in `docs/decisions/`)._
5. **After that, a panic is a value.** In a result it is `Outcome`'s
   `Panicked(payload)`, always a `Panic`, typed `unknown`. An enum with its own terminal for it uses a variant
   named `Panicked` with an `unknown` payload and the same meaning.
6. **Combinators pass `Panicked` through untouched.** They never convert it
   to `Err`/`Failed`, swallow it, or report it again. An expected failure
   lives inside: fallible work under a boundary is `Outcome<Result<T, E>>`
   (panic decision 8, D262 in `docs/decisions/`).
7. **Unwrapping a `Panicked` rethrows the same payload** (`resumeUnwind`),
   so it isn't reported twice.
8. **No ambient or global runtime.**

### Raising a panic: an issue as the cause

Sekhmet's own code throws only `Panic`s, and each is caused by an issue
(`@sekhmet/issue`, #164). New code follows these conventions:

- **Raise through issue's helpers.** Build the issue and throw it with
  `raiseToPanic(issue, { message? })`; where the panic is handed on rather
  than thrown (rejected, settled as a payload, collected), make it with
  `toPanic(issue, { message? })`, which returns exactly the panic
  `raiseToPanic` throws. The panic is named after the code
  (`Panic (lifetime/CleanupsFailed)`). Never `panic({ message, cause })` with
  a bare record or the value itself as the cause.
- **Codes are `<package>/<PascalCase>`**, permanent once released
  (`schema/InvalidDivisor`, `job/StepAfterFinish`). Every code is listed in
  the root glossary's Issue entry.
- **The issue's message is stable wording** with no runtime values: one
  sentence saying what went wrong. Variant kinds from an enum's type count as
  stable (`Expected Some, found None.`). Runtime values go only in the
  panic's own message, the `message` option, each described with
  `@sekhmet/panic`'s `describeThrown`, which never throws, whatever a caller
  passed (a Symbol, a Proxy, a throwing getter). Workflow's richer describer
  is the recorded exception (panic decision 6, D260 in `docs/decisions/`).
- **The facts are the issue's value,** a record named `<Code>Info`
  (`HookFailureInfo` for `panic/HookFailure`, `UnexpectedVariantInfo`),
  exported only when callers read it: an info accessor hands it out, or
  the docs show reading it. A payload the failure found goes under `cause`, so
  `render` follows it.
- **Unwraps go through enum's assert guards.** A package's own enum unwrap
  calls `assertIsolated` (or `assertEliminated`) with its message, so every
  failed unwrap raises `enum/UnexpectedVariant` (or `enum/ForbiddenVariant`)
  with the same facts; there are no per-package unwrap codes.
- **An info accessor reads a panic by its issue,** never a guard and never
  a private brand (#346): `<code>Info(thrown: unknown): Option<<Code>Info>`,
  named after the issue's code (`hookFailureInfo`, `todoInfo`,
  `setupTeardownFailedInfo`). It checks `instanceof Panic` (which crosses
  copies), then, inside a `try`/`catch` (a `cause` getter or Proxy trap can
  throw), reads the cause once with `readIssue`, compares its code, and
  checks the value with a type predicate on the `<Code>Info` record. It
  returns `Some` of the issue's value, or `None` (not a `Panic`, another
  code, a value of another shape, a cause that can't be read), and never
  throws. It hands out the `Option` its package hands out: in a split
  package it is a mini function returning the mini `Option`, and main
  returns the main one; with no split, main (panic decision 9,
  D263 in `docs/decisions/`).
- **Several throws become one panic** whose issue holds them in order, coded
  `<Things><Verb>ed` (`vow/DependentsThrew`, `effect/TasksThrew`,
  `lifetime/CleanupsFailed`), never a plain `AggregateError` or
  `SuppressedError`. The engine's own `SuppressedError`, when a `using` body
  and its disposal both throw, is the language's and stays.
- **The default hook prints the issue** under the `panicked:` header, before
  the stack frames, rendered with `render` (less its heading when the
  panic's message already starts with the issue's message), so a report
  reads what went wrong before where.

```ts ignore
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { describeThrown } from "@sekhmet/panic/mini/describe";

/** The facts of a `ledger/NegativeAmount` issue: the amount given. */
interface NegativeAmountInfo {
	readonly amount: unknown;
}

function deposit(amount: number): void {
	if (!(amount >= 0)) {
		raiseToPanic(
			issue<NegativeAmountInfo>({
				value: { amount },
				code: "ledger/NegativeAmount",
				message: "A deposit's amount must not be negative.",
			}),
			{ message: `deposit got ${describeThrown(amount)}` },
		);
	}
}
```

### Taking and using a boundary

```ts
import { expectReady } from "@sekhmet/enum/poll/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Err, Ok, unwrapErr } from "@sekhmet/enum/result/mini";
import { unwrap } from "@sekhmet/panic/outcome/mini";
import { poll, wait } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";

// An API that runs user code later takes the runtime, narrowed to the mini
// boundary, which a main runtime and a mini one both satisfy
function later({ panics }: { readonly panics: PanicBoundary }) {
	// Sync work settles at once; read it with poll and expectReady
	const now = expectReady(poll(panics.catchUnwind(() => 1)), "sync");
	// Async work is adopted; an expected failure is a Result inside Ok
	const fetched = panics.catchUnwind(() => {
		return Promise.reject("offline").then(
			Ok<number, string>,
			Err<number, string>,
		);
	});
	return { now, fetched };
}

const { now, fetched } = later({ panics: definePanicRuntime() });

assertEquals(unwrap(now), 1, "sync work should settle with its value");

assertEquals(
	unwrapErr(unwrap(await wait(fetched))),
	"offline",
	"an expected async failure should settle Ok with an Err",
);
```

- **Type the parameter with the mini `PanicBoundary`** (`@sekhmet/panic/mini`),
  the widest. The root's runtime is the main one: its `catchUnwind` settles a
  main `Vow` of a main `Outcome`, which subclass the mini ones, so a main
  boundary is a mini boundary and passes as is. The main `PanicBoundary`
  (`@sekhmet/panic`) accepts only a main runtime; take it only where the API
  needs main values back. Inside, read the vow with mini functions, which
  accept both, or convert with `Vow.fromMini`.

- **`catchUnwind` always returns a `Vow`.** A returned thenable is adopted,
  as `await` does, so a thenable returned as _data_ is flattened: box it
  (`() => ({ thenable })`) to keep it.
- **A hook that throws on async work** can't reject a `Vow`: the vow settles
  as `Panicked`, and the `Panic (panic/HookFailure)` escapes as an unhandled
  rejection, like Rust aborting on a panic while panicking.

## Error Handling Pattern

### Using enums for result types

Use `Result` from `@sekhmet/enum/result` rather than hand-rolling one; a new
enum of your own follows "Every enum is structured like `Option` and
`Result`".

```ts ignore
import { match } from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";

function divide({ a, b }: { a: number; b: number }): Result<number, string> {
	if (b === 0) {
		return Err("Division by zero");
	}
	return Ok(a / b);
}

// Pattern match on result
const result = divide({ a: 10, b: 2 });
const message = match(result)({
	Ok: (value) => `Result: ${value}`,
	Err: (error) => `Error: ${error}`,
});
```

## Composition Patterns

### Enum covariance

```ts ignore
// Enum<A> | Enum<B> is equivalent to Enum<A | B>
type VariantA = [kind: "A", value: string];
type VariantB = [kind: "B", value: number];

const a: Enum<VariantA> = new Enum("A", "hello");
const b: Enum<VariantB> = new Enum("B", 42);

// Union of enums
const either: Enum<VariantA> | Enum<VariantB> = Math.random() > 0.5 ? a : b;

// Is the same as
const combined: Enum<VariantA | VariantB> = either;
```

### Chaining operations

```ts ignore
import { isolate, union, eliminate } from "@sekhmet/enum/core/mini";

function processChain(input: Status): string | null {
	// Chain guards and extractions
	if (eliminate(input, "Loading")) {
		if (isolate(input, "Success")) {
			return union(input);
		}
	}
	return null;
}
```

## Import Patterns

### Using path aliases

```ts ignore
// Within a package - use @/ for package-local imports
import { myUtil } from "@/src/utils/mini/myUtil.ts";

// Cross-package - use full package names
import { Struct } from "@sekhmet/primordials/struct";
import { Enum } from "@sekhmet/enum/core/mini";

// From workspace root - use @~/
import type { Config } from "@~/config.ts";
```

### Importing for tree-shaking

```ts ignore
// ✅ Best - import individual functions
import { isolate } from "@sekhmet/enum/core/mini/isolate";
import { eliminate } from "@sekhmet/enum/core/mini/eliminate";

// ✅ Good - import from mini barrel
import { isolate, eliminate } from "@sekhmet/enum/core/mini";

// ⚠️ Acceptable - import from main (larger bundle; methods on the Enum class)
import { Enum } from "@sekhmet/enum/core";

// ❌ Not available - @sekhmet/enum has no root export; import a feature subpath
```
