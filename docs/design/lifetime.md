# Lifetime design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `lifetime`, listed by its
new id and, in parentheses, the id it had here. This page keeps the rest of
the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/lifetime`, kept as project history. The
> user docs are the package's [README](../../packages/lifetime/README.md).

This file starts with the package's enums
([#110](https://github.com/ben-laird/sekhmet/issues/110)); earlier choices
live in the package's docs and its changelog. The decisions are numbered in
the order they were made. Later ones refine or replace earlier ones; where
they do, the earlier text stays, marked _superseded_ with a link to its
successor.

- [D162](../decisions/D0162-the-enums-are-structured-like-option-2026-11-30.md) (1): The enums are structured like `Option` (2026-11-30)
- [D163](../decisions/D0163-accessors-are-named-after-their-variant-owner-decided-2026.md) (2): Accessors are named after their variant (owner decided, 2026-11-30)
- [D164](../decisions/D0164-a-foreign-throw-keeps-lifetime-s-name-2026-11-30.md) (3): A foreign throw keeps lifetime's name (2026-11-30)
- [D165](../decisions/D0165-lifetime-s-panics-carry-issues-owner-2026-12-03-164.md) (4): Lifetime's panics carry issues (owner, 2026-12-03, #164)
- [D166](../decisions/D0166-lifetime-t-void-c-void-owner-2026-12-09-327.md) (5): `Lifetime<T = void, C = void>` (owner, 2026-12-09, #327)
- [D167](../decisions/D0167-setupteardownfailedinfo-replaces-the-guard-owner-2026-12-13.md) (6): `setupTeardownFailedInfo` replaces the guard (owner, 2026-12-13, #346)
