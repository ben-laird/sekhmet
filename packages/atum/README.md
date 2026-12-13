# @sekhmet/atum

> **Prototype.** Unpublished (`"publish": false`) while it is built, in
> phases, in [#342](https://github.com/ben-laird/sekhmet/issues/342).

Fine-grained reactivity, in the style of SolidJS, built from a graph of
[`@sekhmet/nun`](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/README.md) nodes: nun carries "something changed"
marks along its edges, and atum keeps the values, decides what to
recompute, and runs exactly the side effects a change needs.

## Example

So far the package holds `EffectEnd`, how an effect ends:

```ts
import { Disposed, Panicked } from "@sekhmet/atum/effect-end";
import { assertEquals } from "@std/assert";

assertEquals(Disposed().isDisposed(), true);
assertEquals(Panicked("boom").panicked().unwrap(), "boom");
```

## Ubiquitous language

The package's terms are defined in its [glossary](./docs/glossary.md).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/atum/LICENSE.md).
