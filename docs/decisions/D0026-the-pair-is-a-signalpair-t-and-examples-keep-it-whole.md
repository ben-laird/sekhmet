---
id: D26
title: 'The pair is a `SignalPair<T>`, and examples keep it whole'
status: accepted
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum P16"]
---

# D26: The pair is a `SignalPair<T>`, and examples keep it whole

Owner-confirmed (2026-12-12). What `signal` returns is named `SignalPair<T>`, not `Signal<T>` (nun's is
`Channel<T>`, after its function): reusing `Signal` for the pair would read
like the combined type O10 removed. Examples and tests with one signal may
destructure `{ reader, writer }`; with several, they keep each pair whole
and write `celsius.reader.get()` and `celsius.writer.set(25)`, as nun's
docs write `metrics.sender.send(…)`.

