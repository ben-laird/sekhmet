---
kind: reference
---

# Glossary

The terms of `@sekhmet/issue`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share live in the
[root glossary](../../../docs/glossary.md); this page links there instead of
redefining them. The [concepts](./concepts.md) explain why each term behaves
as it does.

## Issues

- **Issue** (`Issue<T>`): one occurrence of something going wrong, described.
  It has a permanent code, a message, an optional hint and docs link, and a
  value. It never changes, so it is covariant in `T`.
- **Code** (`code`): the permanent, machine-readable name of the kind of
  problem, such as `config/NotFound`. It never changes, so code and people
  can rely on it.
- **Message** (`message`): the sentence that tells a person what went wrong.
- **Hint** (`hint`): optional advice on what to do about the issue.
- **Docs** (`docs`): an optional link to more about the issue.
- **Wording** (`IssueWording`): an issue's code, message, hint and docs
  together, the parts meant for people; `wrap` takes new wording for the
  issue it builds.
- **Value** (`T`, read with `value`): the typed facts about the problem, for
  code, such as the path that was missing.
- **Cause**: the issue that led to another. It is part of the value (a
  `cause` field of `T`), not a field of `Issue`; `wrap` builds a new issue
  whose value holds it (`Wrapped<T>`), and `render` follows it.
- **Render** (`render`): an issue as text for a person: its code and
  message, then its hint and docs, then each cause in its chain, once.
- **Raise to panic** (`raiseToPanic`): make an issue a panic: throw a `Panic`
  whose name is the issue's code (`Panic (config/NotFound)`; just `Panic` for an empty code), whose message
  is the issue's unless the caller gives one, and whose cause is the issue.
- **To panic** (`toPanic`): that same `Panic`, returned instead of thrown,
  for a panic that is handed on (rejected, settled or collected);
  `raiseToPanic` throws what `toPanic` returns. It never throws.
- **Issue shape** (`isIssue`): how an issue is recognized, from this copy of
  the package or another: a struct (its params under primordials' shared
  struct key) whose params hold a string code and message, a value, and a
  hint and docs that are strings when present. `render` follows a cause with
  that shape, and `isIssue` checks for it; `instanceof` would only know this
  copy's issues. It is the layout of issue 0.6.0 and later.
- **Snapshot** (`readIssue`): a value read once as an issue: a new issue of
  this copy holding what each field held at that one read, or `undefined`
  when the value has no issue's shape. Code that holds a value it didn't
  build reads it this way, since a getter or Proxy could answer differently
  on a second read. `render`, `toPanic` and `raiseToPanic` read their issue the same
  way.

## Shared terms

These live in the [root glossary](../../../docs/glossary.md):

- [Panic](../../../docs/glossary.md#panic), whose preferred cause is an issue
- [main/mini](../../../docs/glossary.md#main-and-mini), the two forms of each
  feature
