# @sekhmet/collections

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#117](https://github.com/ben-laird/sekhmet/issues/117). The design record is
> [`docs/decisions/collections.md`](../../docs/decisions/collections.md).

Mutable collections whose reads say "maybe" with an `Option` instead of
`undefined`. With `noUncheckedIndexedAccess`, every `array[i]` and
`map.get(k)` costs a check against `undefined`, and still can't tell a
missing element from one that _is_ `undefined`. These collections answer
with `Some(value)` or `None()`.

- **`List<T>`** wraps a native array. `get`, `first`, `last`, `pop`,
  `shift` and `find` return an `Option`, and `position` an
  `Option<number>`. A write that can fail returns a `Result` whose
  `ListError` hands the value back: `set` at an index the list doesn't
  have is `OutOfBounds`, and `push` onto a list at the maximum array length
  is `Full`. `binarySearch({ target, compare })` returns `Ok(index)` or
  `Err(insertAt)`, compared with an `Ordering`.
- **`Dict<K, V>`** wraps a native `Map`. `get` and `remove` return an
  `Option`, and `insert` returns the value it replaced. Keys compare as
  `Map` compares them, or by a projection: `keyedBy({ key })` gives value
  equality for object keys while still storing in a native `Map`.
- **`Entry`** is one key's place in a dict, `Occupied` or `Vacant`, as in
  Rust: insert-or-update is one `match` or a helper (`orInsert`,
  `orInsertWith`, `orInsertWithKey`, `andModify`), not `has`, `get` and
  `insert`.

Every feature has a method-chaining entrypoint (`@sekhmet/collections/list`,
`…/dict`, `…/entry`, `…/list-error`, all four from the root) and a
tree-shakable one of free functions (`…/list/mini` and so on).

## Example

```ts
import { assertEquals } from "@std/assert";
import { compareNumbers } from "@sekhmet/enum/ordering/mini";
import { dict, fromArray, keyedBy } from "@sekhmet/collections";

// A list's reads are Options, and a failed write hands the value back
const scores = fromArray([3, 7, 9]);
assertEquals(scores.get(1).unwrapOr(0), 7);
assertEquals(scores.get(5).isNone(), true);
assertEquals(scores.set({ index: 5, value: 1 }).unwrapErr().rejectedValue(), 1);

// A binary search says where a missing value would go
const at = scores.binarySearch({ target: 8, compare: compareNumbers });
assertEquals(at.unwrapErr(), 2);

// An entry makes insert-or-update one expression
const counts = dict<string, number>();
for (const word of ["to", "be", "or", "not", "to", "be"]) {
	counts
		.entry(word)
		.andModify((n) => n + 1)
		.orInsert(1);
	// {}
}
assertEquals(counts.get("to").unwrapOr(0), 2);

// A key projection gives value equality on a native Map
interface Point {
	readonly x: number;
	readonly y: number;
}
const names = keyedBy<Point, string>({ key: ({ x, y }) => `${x},${y}` });
names.insert({ key: { x: 0, y: 0 }, value: "origin" });
assertEquals(names.get({ x: 0, y: 0 }).unwrapOr("?"), "origin");
```

## Guides

- [Getting started](docs/getting-started.md): build a word counter and a
  sorted leaderboard, one step at a time.
