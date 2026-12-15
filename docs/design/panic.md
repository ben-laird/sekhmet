# Panic design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `panic`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/panic`, kept as project history. The user
> docs are the package's [README](../../packages/panic/README.md) and its
> [`docs/`](../../packages/panic/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/panic/doc).

This record starts with the wrapping of foreign throws
([#164](https://github.com/ben-laird/sekhmet/issues/164)); earlier choices
live in the package's docs and its changelog. The decisions are numbered in
the order they were made. Later ones refine or replace earlier ones; where
they do, the earlier text stays, marked _superseded_ with a link to its
successor.

- [D255](../decisions/D0255-foreign-throws-are-wrapped-at-the-boundary-164.md) (1): Foreign throws are wrapped at the boundary (#164)
- [D256](../decisions/D0256-a-runtime-remembers-each-thrown-object-s-wrapper-164.md) (2): A runtime remembers each thrown object's wrapper (#164)
- [D257](../decisions/D0257-the-panic-class-lives-in-primordials-164.md) (3): The `Panic` class lives in primordials (#164)
- [D258](../decisions/D0258-a-panic-is-recognized-across-copies-270.md) (4): A `Panic` is recognized across copies (#270)
- [D259](../decisions/D0259-panic-s-own-panics-carry-issues-and-the-default-hook-renders.md) (5): Panic's own panics carry issues, and the default hook renders them (#164, #276)
- [D260](../decisions/D0260-describethrown-is-public-164.md) (6): `describeThrown` is public (#164)
- [D261](../decisions/D0261-a-fact-record-is-named-code-info-164.md) (7): A fact record is named `<Code>Info` (#164)
- [D262](../decisions/D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md) (8): `Outcome` has two variants, `Ok(T)` and `Panicked(P)` (#311)
- [D263](../decisions/D0263-a-panic-is-read-through-an-info-accessor-that-hands-out-a.md) (9): A panic is read through an info accessor that hands out a main `Option` (#346)
