---
kind: explanation
---

# Concepts

The ideas behind `@sekhmet/issue`, and why issues behave the way they do. The
[recipes](./recipes.md) show how to put them to work, and the
[API reference on JSR](https://jsr.io/@sekhmet/issue/doc) documents each
export. The
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/issue.md)
keeps the history behind each choice.

## An issue is one occurrence

An `Issue<T>` describes one thing that went wrong, once. Its words are for
people: a `code` that never changes (`config/NotFound`), a `message`, and an
optional `hint` and `docs` link. Its **value**, of type `T`, is for code: the
typed facts about the problem, such as the path that was missing.

The issue doesn't say how bad it is. Whether to panic, log, retry or fail is
a property of the place that treats the issue, not of the issue itself: the
same missing file is fatal to one program and routine to another.

## An issue is a description, not a state

An issue never changes. It doesn't know whether anyone has dealt with the
problem, and it holds nothing about how they did. Getting past a problem
yields a result, and that result belongs to the code that got it: an `Ok` in
a `Result`, an `Outcome` from a repair, or a value passed on.

An earlier `Issue` switched in place, once, from unhandled to handled, so
everyone holding it saw the repair. Nothing needed that sharing, it made the
issue invariant, and it couldn't tell a losing repair that it lost. A repair
shared by several callers is a signal's job (`@sekhmet/dispatch`'s
`DispatchController`: the first to finish wins, and the others are told).

## Why an issue is covariant

An issue that never changes can be viewed through a wider type safely: an
`Issue<{ readonly path: string }>` is an `Issue<unknown>`, as a `Result` or an
`Option` widens. Nothing can write through the wider view, so nothing reads
the wrong type back. So `Issue` is covariant in `T` (written `out`), and a
narrowing doesn't type-check.

## A cause lives in the value

An issue has no `cause` field. An issue caused by another holds it in its
value, as in `Issue<{ readonly cause: Issue<Path> }>`. The cause is then typed
like any other fact, and an issue with no cause pays nothing for the
possibility. `wrap` builds that shape, and `render` follows a `cause` that is
an issue down the chain, printing each issue once.

`render` knows a cause is an issue by its shape, as `isIssue` does, not by
`instanceof`. An app can load two copies of this package, and an issue built
by one is then a cause in the other's chain. Every copy of primordials with
the same struct layout stores a struct's params under one shared key, but
enums, vows and effects use that key too, so the params decide: a string code
and message, a value, and a hint and docs that are strings when present. That
is the layout of issue 0.6.0 and later; an issue from 0.5.0 or earlier held a
state and no value, and isn't recognized.

A value from elsewhere can also answer differently each time it's read, if
its fields are getters or it is a Proxy. So each reader reads once: `render`
and `raiseToPanic` read the issue, and each cause, field by field into a
snapshot and work from that, and never throw. `isIssue` reads once too, but
a later read of the same value may differ; `readIssue` hands back the
snapshot itself, a new issue of this copy, for code that needs more than a
yes or no.

## Issues inside panics and errors

An issue is the preferred cause of a `Panic` and the preferred error of an
`Err`: it carries a stable code for code to match, words for a person, and
typed facts for both. Neither `Panic` nor `Result` knows about `Issue`; it is
only a value they hold; `raiseToPanic` builds the panic from the issue, naming
it after the code, since a panic's name is what a report leads with and the
code is the issue's permanent name. Sekhmet's own panics don't pass issues yet; moving
them to issue causes is the rest of
[#164](https://github.com/ben-laird/sekhmet/issues/164).
