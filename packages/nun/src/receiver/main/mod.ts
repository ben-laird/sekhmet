/**
 * Main entrypoint for `@sekhmet/nun/receiver`: the method-chaining
 * `Receiver`, and main's own `operator`, `stamp` and `Values`.
 *
 * The `Receiver` class is generated from mini (`./receiver.ts`, by
 * `deno task gen:main`); it borrows `subscribe`, `values`, `failFast` and
 * `firstWhere` from the hand-written `./core.ts`, `./fail-fast.ts` and
 * `./first-where.ts`, which hand out main values, and its `meta` field is built by `./meta.ts` (gen-main's
 * `fields`). `operator` and `stamp` are
 * hand-written too, so the main layout matches mini's
 * `@sekhmet/nun/receiver/mini`.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { type Envelope, stamp } from "@sekhmet/nun/receiver";
 * import { VirtualScheduler } from "@sekhmet/nun/scheduler";
 * import { assertEquals } from "@std/assert";
 *
 * const scheduler = new VirtualScheduler();
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: Envelope<number>[] = [];
 * receiver
 * 	.map((n) => n * 10)
 * 	.through(stamp({ scheduler }))
 * 	.subscribe((signal) => signal.inspect((value) => void heard.push(value)));
 *
 * sender.send(1);
 * assertEquals(heard, [{ seq: 0, time: 0, payload: 10 }]);
 * ```
 *
 * @module
 */

export type { Values } from "./core.ts";
export { stamp } from "./envelope.ts";
export {
	type NewEndOperator,
	type OperatorHandlers,
	type OperatorSink,
	type OperatorStart,
	operator,
	type SameEndOperator,
} from "./operator.ts";
export * from "./receiver.ts";
