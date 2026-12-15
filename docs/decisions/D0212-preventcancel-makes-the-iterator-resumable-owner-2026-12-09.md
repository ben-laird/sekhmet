---
id: D212
title: '`preventCancel` makes the iterator resumable (owner, 2026-12-09, #320; amends D5)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D192]
amended_by: []
tags: []
aliases: ["nun R15"]
---

# D212: `preventCancel` makes the iterator resumable (owner, 2026-12-09, #320; amends D5)

Dogfooding a deploy follower found that `preventCancel` kept the end, not
the values: after a `break`, `ended` settled, but the iterator was
finished, so a second loop over it read nothing, and whatever was buffered
or arrived later was dropped. In `ReadableStream`, `preventCancel` exists
so another reader can carry on where the loop stopped. The same dogfood
found the README's "`ended` then stays pending forever" true only for an
end that comes after the break.

- **A break pauses; the next loop resumes.** With `preventCancel`, the
  iterator's `return()` leaves it as it was: the subscription stays, values
  keep buffering, and the next `for await` over the same iterator object
  resumes where the last one stopped, with nothing dropped. `ended`
  settles as before. Renaming the option (`keepEnded`) or documenting the
  gap were ruled out: the name promises a resumable reader.
- **Without `preventCancel`, nothing changes:** a break unsubscribes,
  drops the buffer and finishes the iterator. `ended` stays pending only
  if the stream's end hadn't already arrived; an end that came first has
  settled it.
- **Giving a paused iterator up is closing the receiver it reads.** A
  paused iterator nobody resumes buffers until the stream ends. Closing
  the receiver ends its subscription (`ended` holds
  `Closed({ by: "receiver" })`), so it stops buffering and stops counting
  as an observer; a reader that shares the receiver reads through a view
  of its own (any operator's output, `map` say) and closes that, which
  leaves the source open. No new method: `Values` exposes no subscription.
- **The end while paused** settles `ended` at once. The next loop reads
  the buffered values, then finishes, or rejects with a `Panicked` end's
  payload (or an `Err` with `rejectErr`). It rejects once, in the loop
  that reaches the end; every later `next()` is done. A paused iterator
  nobody resumes never rejects: its panic is in `ended`, and the runtime's
  hook has reported it where it was caught.
- **Two loops at once over one iterator** share it as the async-iterator
  protocol does: each `next()` takes one value, the first waiter first.
  With `preventCancel`, one loop's break leaves the other reading; without
  it, the break finishes the iterator, so the other loop finishes too.
- **Counting (R13):** a paused iterator is still one observer; the count
  drops when its subscription ends, by the stream's end or a close.

