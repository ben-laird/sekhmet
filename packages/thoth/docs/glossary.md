---
kind: reference
---

# Glossary

The terms of `@sekhmet/thoth`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Option`](../../../docs/glossary.md#option) and
[`Panic`](../../../docs/glossary.md#panic), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## Tracing

- **Trace**: the record of what a graph did, in program order, as plain,
  serializable events. Its read side is handed out apart from its write
  side, as a channel's receiver is from its sender.
- **Tracer**: the write side of a trace, handed to the code being watched.
  It records events; it can't read them.
