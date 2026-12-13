# @sekhmet/thoth

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#356](https://github.com/ben-laird/sekhmet/issues/356). Nothing is built
> yet: this is the package's scaffold.

A debug layer for [`@sekhmet/nun`](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/README.md)
and, later, `@sekhmet/atum`. Named for Thoth, the Egyptian god of writing
and record-keeping, Seshat's counterpart: it keeps the record of what a
graph did.

A **trace** answers four questions about a graph: what happened, in what
order; why something ran; what the graph looks like now; and what went
wrong. You pass a **tracer** to the code you want to watch, and read the
trace from the other half:

```ts ignore
const { tracer, trace } = tracing({ panics });
const { sender, receiver } = channel<number>({ panics, tracer });
const act = trace.mark("act");

sender.send(1);

trace.since(act); // the send, and its delivery, as plain events
```

## Phases

The package is built in phases, each shown by a test (#356):

0. The scaffold and its decision record.
1. nun's trace protocol and the recorder.
2. Delivery to consumers when the graph is quiet.
3. The topology: which nodes exist and what reads what.

## Design record

The decisions behind this package are in
[`docs/decisions/thoth.md`](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/thoth.md).
