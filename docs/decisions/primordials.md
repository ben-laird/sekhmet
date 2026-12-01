# Primordials design

> The decision record for `@sekhmet/primordials`, kept as project history. The
> user docs are the package's [README](../../packages/primordials/README.md) and
> its [`docs/`](../../packages/primordials/docs/) pages, and the API reference is
> on [JSR](https://jsr.io/@sekhmet/primordials/doc).

This record starts with the shared struct key
([#164](https://github.com/ben-laird/sekhmet/issues/164)); the move of `Panic`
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
