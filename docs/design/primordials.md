# Primordials design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `primordials`, listed by
its new id and, in parentheses, the id it had here. This page keeps the rest
of the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/primordials`, kept as project history. The
> user docs are the package's [README](../../packages/primordials/README.md) and
> its [`docs/`](../../packages/primordials/docs/) pages, and the API reference is
> on [JSR](https://jsr.io/@sekhmet/primordials/doc).

This record starts with the shared struct key
([#164](https://github.com/ben-laird/sekhmet/issues/164)), and records the
access tiers and sealers
([#357](https://github.com/ben-laird/sekhmet/issues/357)); the move of `Panic`
here is [panic's decision 3](../decisions/D0257-the-panic-class-lives-in-primordials-164.md).
The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked _superseded_
with a link to its successor.

- [D264](../decisions/D0264-copies-of-the-package-share-struct-s-key-164.md) (1): Copies of the package share `Struct`'s key (#164)
- [D265](../decisions/D0265-getstructparams-doesn-t-check-its-key-164.md) (2): `getStructParams` doesn't check its key (#164)
- [D266](../decisions/D0266-three-access-tiers-and-sealers-357.md) (3): Three access tiers, and sealers (#357)
