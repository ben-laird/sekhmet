# Primordials design

> The decision record for `@sekhmet/primordials`, kept as project history. The
> user docs are the package's [README](../../packages/primordials/README.md) and
> its [`docs/`](../../packages/primordials/docs/) pages, and the API reference is
> on [JSR](https://jsr.io/@sekhmet/primordials/doc).

This record starts with the shared struct key
([#164](https://github.com/ben-laird/sekhmet/issues/164)), and records the
access tiers and sealers
([#357](https://github.com/ben-laird/sekhmet/issues/357)); the move of `Panic`
here is [panic's decision 3](./panic.md#3-the-panic-class-lives-in-primordials-164).
The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked _superseded_
with a link to its successor.

## 1. Copies of the package share `Struct`'s key (#164)

_Decided by the owner on 2026-11-30. Implemented the same day._

`Struct` stores its params under `Symbol.for("@sekhmet/struct@1")`. It was
`Symbol("@sekhmet/struct")`, a new key in each copy.

- **Why:** a lockfile can hold primordials 0.1.0 and load a newer one beside it
  (panic's decision 3), and structs from two copies crashed with `Cannot read
  properties of undefined`. Any two copies from 0.1.1 on read each other.
- **It can't help 0.1.0**, which is published. With enum and vow on 0.1.0 and
  panic on this version, the main `catchUnwind` still fails, so the patch
  releases that decision lists are still needed.
- **The number is the layout's version,** not the package's: what `Struct`
  itself stores, which is the params as given, in one own property that can be
  reassigned (the generated mains' `fromMini` reassigns it). Bump it when a copy
  reading that property the old way would get the wrong thing: params wrapped,
  copied, frozen, moved or split. Different numbers don't read each other, so a
  bump is breaking, and released with every dependent.
- **The layout stops at the params.** A variant tuple, a slot's state or a
  fiber's state belongs to the package that defines the struct. The number
  couldn't guard it: two versions of enum can run on one primordials (they ask
  for overlapping ranges), where they share the key whatever its number. They
  always did; the shared key adds the case of two primordials. So a package that
  changes its params' shape makes a breaking change of its own, whether or not a
  type changes.
- **The key is discoverable, and that's accepted.** It was already exported, with
  `getStructParams`, and listed by `Object.getOwnPropertySymbols`. Now any code
  can also name it without importing the package, and realms of one agent share
  it. A search of every package found nothing that relies on it being secret or
  unique per copy: what must be unforgeable uses `#private` fields, `WeakMap`s or
  a symbol of its own (dispatch's `BUILT_HERE`).
- **What stays per copy:** classes (`instanceof`, and `Panic`'s private field, so
  one copy wraps the other's panics; _superseded for `Panic` by
  [panic's decision 4](./panic.md#4-a-panic-is-recognized-across-copies-270)_), types (a `unique symbol` is one
  declaration's, so a mix TypeScript can see is an error) and `Subtle`'s key,
  which no other package uses.

Measured on 2026-11-30 (Node, two bundles of every package in one process, one
reading values the other built):

| Read by the other copy                                    | Key per copy | Shared key | 0.1.0's key and the shared one, either way |
| --------------------------------------------------------- | ------------ | ---------- | ------------------------------------------ |
| `getStructParams` of a struct                             | `undefined`  | its params | `undefined`                                |
| Mini `Option`, `Result` and core functions on either form | `TypeError`  | work       | `TypeError`                                |
| A main method given the other copy's main or mini value   | `TypeError`  | works      | `TypeError`                                |
| `fromMini` of the other copy's value                      | `TypeError`  | works      | `TypeError`                                |
| A write to a slot, seen by the copy that built it         | `TypeError`  | works      | `TypeError`                                |
| A vow mapped by the other copy, then resolved             | `TypeError`  | works      | `TypeError`                                |
| An effect forked on the other copy's runtime              | `Panicked`   | works      | `Panicked`                                 |
| `instanceof` of `Struct`, `Option` or `Panic`             | `false`      | `false`    | `false`                                    |
| A `Panic` caught by the other copy's boundary             | wrapped      | wrapped    | wrapped                                    |

## 2. `getStructParams` doesn't check its key (#164)

_The owner's rule (2026-11-30): fail with a clear panic across incompatible
copies, but only if measurements show no meaningful cost. They showed one, so
the check was left out._

A struct with a different key, such as 0.1.0's, still reads as `undefined`, and
fails where the reader uses it (`Cannot read properties of undefined (reading
'variant')`). The check tried was a branch to a function of its own when the
params are `undefined`, then `Object.hasOwn` and a panic. It turned every read
by the newer copy into that panic; 0.1.0's own reads can't be helped.

Change in median time against the key per copy, alternating processes, with
effect from main (2026-11-30, Apple silicon; Deno 2.9 with 7 rounds, Node with
11). A second run of the unchanged code moved by 0.4% or less on Deno, and by up
to 2.7% on Node.

| Workload                        | Shared key: Deno, Node | Shared key and check: Deno, Node |
| ------------------------------- | ---------------------- | -------------------------------- |
| A short effect, 100,000 times   | -0.2%, -1.5%           | +1.0%, -1.8%                     |
| A chain of 10,000, 10 times     | -0.1%, -1.7%           | +0.2%, -2.2%                     |
| Recursion 10,000 deep, 10 times | +0.3%, +1.2%           | +1.0%, +1.0%                     |
| Mini `Option` chain, 1,000,000  | 0.0%, +0.1%            | +3.5%, +4.4%                     |
| Main `Option` chain, 1,000,000  | +0.3%, -0.5%           | +0.7%, +1.6%                     |
| Mini `Result` chain, 1,000,000  | -0.3%, -0.1%           | +0.2%, +0.8%                     |
| Mini vow chain, 200,000         | +0.2%, +0.9%           | +4.9%, +1.8%                     |
| Main vow chain, 200,000         | -0.1%, +1.5%           | +5.7%, +4.6%                     |
| `getStructParams`, 20,000,000   | +0.1%, +3.3%           | +0.5%, +10.3%                    |

The shared key costs nothing measurable: its `getStructParams` on Node is within
the spread of the rounds (its fastest was the fastest of all). The check slows
the mini `Option` and both vow chains by 3 to 6% on Deno and 2 to 5% on Node, and
a second Node comparison of 9 rounds found the same (+5.1%, +4.1%, +3.0%). `??`
to the cold function cost as much (+3.7%, +3.5%, +3.2%). The effect workloads
stayed within the noise. Importing `Panic` would also grow a minified bundle of
`Struct` alone from 141 to 854 bytes. Bun's runs were too noisy to tell.

## 3. Three access tiers, and sealers (#357)

_Decided by the owner on 2026-12-13, except where marked "for the owner to
confirm". Phase 0 implemented the same day: `@sekhmet/primordials/seal`, the
reach walk in `tests/support/reach.ts`, and these docs. The packages move
over in later phases._

Every value a Sekhmet package hands out sits in one of three tiers:

1. **Ordinary API (tier 1):** every export path except a `…/subtle` one, and
   every value those paths hand out. Holding a value never grants more than
   you were handed. **Representations** (graph handles, snapshots, trace
   events and records, `meta`) are tier 1 with two rules: nothing reachable
   from one is a capability, and nothing in one can be changed.
2. **Subtle API (tier 2):** a documented way into low-level structure that
   users reach on purpose: struct params through `getStructParams`, and a
   package's optional `@sekhmet/<pkg>/subtle` export. It is public API like
   any other, under the same compatibility rules (semver, Records,
   decision records); it is only lower-level. Each package says which of its
   guarantees survive a tier-2 write, and usually they don't: "immutable"
   means immutable through tier 1. It is the only tier shared across copies
   of a package and across packages.
3. **Intrinsics (tier 3):** where a package's guarantees live, behind
   `#private` fields, closures or a sealed box. They are sealed per package
   and per copy: only that package's own code, in that copy, reaches them.

**The promise.** Nothing a sekhmet package hands you, nor anything reachable
from it by any route (properties, symbol keys, prototypes, `getStructParams`,
Proxies, the functions you pass in), reaches that package's intrinsics, and
nothing exported from a published path does. Importing a file a package
doesn't export, by URL or file path, or patching JavaScript's built-ins before
`@sekhmet/primordials/seal` evaluates, is outside every guarantee.

- **Patches made after the seal module evaluates (confirmed by the owner,
  2026-12-13).**
  The owner's wording put patching built-ins "before sekhmet loads" outside the
  guarantee; a review found that a patch made later, after primordials loads
  but before a package makes its sealer or seals a value, could watch
  `Object.freeze` hand it the sealer and its class, or leave a box unfrozen.
  `seal.ts` now reads `Object.freeze` and `Object.defineProperty` once, as it
  evaluates, so the carve-out is sharpened to patches made before
  `@sekhmet/primordials/seal` evaluates. That holds for the seal itself; a
  package that calls a built-in with an intrinsic in hand captures that
  built-in the same way (the patterns skill, "Access tiers", rule 7), and makes its
  sealers at module load.
  A `Struct`'s params are tier 2, so a prototype setter planted after load
  may see them as a constructor assigns them. Defining them instead was tried
  and reverted (2026-12-13): it made every struct construction about 32×
  slower. A package whose params carry something sensitive installs it after
  `super` returns, as nun's receivers do (#357).
- **Hardened JS (SES) is the only full enforcement.** Without a module loader
  that confines each package, no mechanism tells another sekhmet package apart
  from a user, so "no one but sekhmet" becomes "no one but the package that
  owns it". Anything one package exports for another, a user imports too, so
  there are no intrinsics shared across packages: a shared "intrinsics"
  package would be tier 2 in disguise.
- **What JavaScript enforces.** `#private` fields, closures and a module value
  never exported are sealed against reflection and Proxies, but cross neither
  copies nor packages. A symbol used as a property key, registered or not,
  hides and doesn't seal: `Reflect.ownKeys` and spread reach it. `Object.freeze`
  gives integrity, not secrecy. Export maps keep users on the supported
  surface but seal nothing (the spike below).

**The rules that follow** (the full list, with the rules the review added, is
in `.claude/skills/patterns/reference.md`, "Access tiers"):

1. Anything read across copies isn't tier 3: sharing needs a key both copies
   can name, and then a user can name it too.
2. A symbol used as a property key is no secret.
3. Never pass a secret to a function read off a value the caller handed you.
   Verify the value first, then call only functions your package created.
4. A kernel object never passes itself, or anything with write methods, to a
   callback it can't verify. Pass a view made of closures.
5. No sekhmet-only intrinsics across packages without a loader.
6. Exporting a mechanism isn't exporting an instance: `sealer()` is public,
   because each package keeps its own unsealer private.

**Tier 3's mechanism: `sealer()`.** `@sekhmet/primordials/seal` exports
`sealer<F>()`, `Sealer<F>`, `Sealed<out T>`, `sealed` and `sealInto`. Each call makes a new class
with `#private` fields, so each sealer has a brand of its own and holds no
collection of its boxes; a module-level `const kernel = sealer()` holds no
mutable state. `seal(value)` returns a frozen box with no own keys;
`unseal(box)` returns the value for a box that sealer made, and `undefined`
for anything else: a forged object, a Proxy of a real box (a Proxy has no
private fields), another sealer's box, another copy's (whose sealers are other
sealers), or one built through `box.constructor`. A box's prototype names
`Sealed` as its constructor, so no box leads back to its sealer's class, and
that class's constructor also wants a token only `seal` holds. `unseal`
returns `undefined` rather than panicking, so primordials stays free of
issues and each package raises its own.

- **Why not a cast.** The sketch narrowed with `box as Box`; the class has a
  static `open` that checks `#minted in box`, so there is no cast.
- **A copied real box grants only what holding its value already granted.**
- **The box says what it holds (decided by the owner, 2026-12-13).** The
  first cut typed every box as an empty `Sealed` and every sealer as
  `Sealer<T>` with `unseal(box: unknown): T | undefined`, so a covariant
  value (nun's `Receiver<out T>`) could only name a box of its widest kernel
  and had to `as`-cast what it unsealed. Now:

  ```ts ignore
  class Sealed<out T> {
  	readonly #held: T;
  	protected constructor(value: T);
  }
  interface Sealer<F> {
  	readonly seal: <U extends F>(value: U) => Sealed<U>;
  	readonly unseal: <U extends F>(box: Sealed<U>) => U | undefined;
  }
  ```

  A `Sealed<Cat>` is a `Sealed<Animal>`, not the other way around, and
  unsealing a `Sealed<Kernel<number>>` gives a `Kernel<number>`, so a
  `View<out T>` whose slot is a `Sealed<Kernel<T>>` opens with no cast.
  `unseal` still takes anything at run time, as untyped code may pass, and
  returns `undefined` for anything its sealer didn't make.
  - **No member exists only for the compiler** (enum decision 7, legacy.md).
    `T` is used by a real field: `Sealed`'s `#held` holds the value on every
    box, set by its constructor. The reviewer's sketch used a
    `protected abstract brand: (t: never) => T`, which would either be an own
    property on every box (boxes have none) or a prototype method that hands
    out the value (a leak), so it was not taken. Only `Sealed`'s body can read
    `#held`; a static block hands `seal.ts` a module-private reader, `held`,
    once, as the class evaluates. The sealer's own class keeps only the
    per-sealer `#minted` proof, checked before `held` reads, so a `Sealed`
    built through `box.constructor` holds a value but never opens.
  - **The type is nominal.** The `#private` field means an object literal is
    no `Sealed`, which supersedes the earlier "`Sealed` is a type with no
    members" (confirmed by the owner on 2026-12-13, now replaced): it costs no
    extra field, since the value moved from the sealer's class to `Sealed`.
    Each copy of primordials has its own `Sealed` type, so a box from another
    copy doesn't type-check where this copy's is wanted, matching what
    `unseal` does at run time.
  - **`#minted in box` stays the proof.** `instanceof` alone can be forged
    through the prototype; the private-field check can't. The check returns a
    boolean rather than narrowing, so `box` keeps its `Sealed<U>` type and
    `held` returns a `U`.
- **A box built without the token opens to `undefined`,** rather than its
  constructor throwing, so primordials raises nothing of its own. Confirmed by
  the owner on 2026-12-13.
- **compat-smoke gets a `seal` exercise once a release ships the path.** Its
  exercises import the published packages, so one for
  `@sekhmet/primordials/seal` would fail until then. Confirmed by the owner on
  2026-12-13.
- **The slot can't be written (`sealInto`).** A review found that the pattern
  first taught, `readonly [sealed]: Sealed` assigned in the constructor, left
  a writable, configurable property: `readonly` is TypeScript's alone, so
  anyone holding a shared value could `Reflect.set` its box to one of their
  own and rebind it for every other holder. `sealInto({ target, box })`
  defines the slot non-writable and non-configurable (enumerable, like the
  class field it replaces), throws the engine's `TypeError` on a second fill,
  and returns nothing, since narrowing `target`'s type would need a cast; a
  class declares the slot with `declare readonly [sealed]: Sealed<Kernel>`,
  naming what its box holds.

**Tier 2 in primordials.** `Subtle`/`useSubtle` will be retired (nothing uses
them, and their docs claimed only `useSubtle` reaches the creator while the
key is exported), and `getStructParams` and the struct key will move to
`@sekhmet/primordials/subtle`, so every tier-2 use is greppable. Both are
breaking, so they wait for phase 5 and a codemod; phase 0 only documents
`Subtle` as slated for retirement and struct params as subtle API.

**Built as recommended, for the owner to confirm:** _Q6, Q7 and Q8 confirmed
by the owner (2026-12-14, #373), Q8 reworded to match R32 and R33._

- **The key a box lives under (Q6):** the public registered `sealed` symbol,
  `Symbol.for("@sekhmet/sealed@1")`, so public types name only `Sealed` and
  `sealed`. A value holds one box, and all hidden symbol keys go.
- **An unseal failure (Q7):** each package raises `<pkg>/Foreign<Thing>`
  (`nun/ForeignView`, `atum/ForeignRealm`), and never calls a function read off
  the unverified value.
- **How far freezing goes (Q8):** representations (inspection outputs,
  frozen all the way down) and views (a package's handles on its own
  intrinsics: nun's receivers, senders and subscriptions, nun R32 and R33);
  not enums or plain values. Freezing every enum would cost the hot paths 3
  to 6% (decision 2's measurements). _Reworded by the owner (2026-12-14,
  #373): it read "inspection outputs only", but views were already frozen._
  A view that can't be frozen (a Proxy, such as atum's store view, which
  must report keys that change) refuses writes and freezing instead (atum
  S13; owner, 2026-12-14, #373).
- **Where the reach walk lives (Q11):** `tests/support/reach.ts`, the root
  suite's helpers. How a package's own tests import it (the `@~/` root
  alias, or a move) is settled in phase 1, the first to need it. _Settled
  in phase 1 (nun, #357): the `@~/` alias, as nun's
  `src/kernel/seal.test.ts` imports it, and as the patterns skill says._
- **Identity side channels (Q13):** out of scope. Handle identity may reveal
  which views share a node; that is information, not a capability.

**How it is proven.** The reach walk starts from public values and walks
every own key (symbols and non-enumerable ones included), prototypes below the
built-in ones, struct params and enum payloads; it calls each function with
no arguments and with probes (a recording function, and a recording Proxy
whose every property is another probe), walks what each returns or throws,
and reports every value reached and every argument handed to a probe. A
package's access test asserts none is one of its intrinsics. Its own test
finds a capability planted behind a hidden symbol key, in struct params and
an enum payload, returned by a getter, thrown, and handed to a probe callback,
and doesn't open a sealed box. Forgery, integrity and cross-copy tests, and
the readiness rules (`hidden-keys`, `tier-one-docs`, `intrinsic-exports`),
come with the phases that need them; readiness can't prove a tier holds,
since reachability is a run-time property.

- **A sibling's `../` import is deferred.** Inside the repo, readiness allows
  relative imports, so one package could reach another's internal module by
  `../`. The planned `intrinsic-exports` readiness rule closes that gap; until
  it lands, review catches it.
- **What the review changed in the walk** (2026-12-13): its roots are
  factories, and each call runs on a fresh instance rebuilt along its route,
  so a `close` called first hides nothing; every promise it reaches gets a
  handler, so no rejection it provokes goes unhandled, and `reachSettled`
  follows promises to what they settle with; it takes the items of Maps, Sets
  and other iterables; it constructs every function it reaches, so a way to
  mint a value shows; and its doc lists its blind spots (particular
  arguments, call depth, async iterables, weak collections). A sealer test
  walks from a box and checks that nothing reached or built opens.

**The export-map spike** (2026-12-13, Deno 2.9.9 and Node 26.15, against
`@sekhmet/enum@0.15.0` from JSR, whose `src/poll/mini/impl.ts` is the one
published file no export lists):

| Claim                                                                                   | Found                                                                                                                   |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A `jsr:` specifier refuses a subpath the package doesn't export                         | Confirmed: `Unknown export './src/poll/mini/impl.ts' for '@sekhmet/enum@0.15.0'`                                        |
| A direct `https://jsr.io/…` URL imports any published file, as the same module instance | Confirmed: its `map` is the very function `jsr:@sekhmet/enum@0.15.0/poll/mini` hands out, and so is `core.ts`'s `Ready` |
| npm in Node refuses a deep bare import not in `exports`                                 | Confirmed: `ERR_PACKAGE_PATH_NOT_EXPORTED` (installed from `npm.jsr.io`)                                                |
| A file path into `node_modules` bypasses it                                             | Confirmed: it loads, and its `map` is the exported one                                                                  |

So a sealer kept in an unexported module is reachable as the real one by a
URL or file-path import. Export maps can't close that, which is why the
promise puts such imports outside every guarantee.

**The cost of a seal** (2026-12-13, Apple M3 Max, nothing else running; Deno
2.9.9's `deno bench`, and Node 26.15 as the median of 5 rounds of
20,000,000; the benchmark isn't committed, since the repo has no bench
convention):

| Operation                        | Deno    | Node    |
| -------------------------------- | ------- | ------- |
| A plain object literal           | 6.1 ns  | 4.5 ns  |
| A frozen object literal          | 23.8 ns | 25.3 ns |
| `seal`                           | 24.1 ns | 25.9 ns |
| Read a hidden symbol key         | 4.0 ns  | 4.0 ns  |
| `unseal` of its own box          | 4.0 ns  | 4.3 ns  |
| `unseal` of another sealer's box | 16.1 ns | 17.7 ns |
| `unseal` of a Proxy of a box     | 17.6 ns | 19.0 ns |
| `unseal` of a primitive          | 3.9 ns  | n/a     |
| `sealer()`                       | 1.2 µs  | n/a     |

A box costs what any frozen object costs, so a value pays it once when built.
Opening one's own box costs what reading a hidden symbol key does. Refusing
another sealer's box or a Proxy takes 16 to 19 ns, paid only on a forgery or
a value from another copy. Making a sealer takes about
1.2 µs, once per kind of value per package.
