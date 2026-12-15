---
id: D265
title: '`getStructParams` doesn''t check its key (#164)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: primordials
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["primordials#2"]
---

# D265: `getStructParams` doesn't check its key (#164)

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

