/**
 * Main entrypoint for `@sekhmet/panic`'s core: the `Panic` type, the panic
 * metadata registry, and a panic runtime whose `catchUnwind` settles a main,
 * method-chaining `Vow` of a main `Outcome`.
 *
 * Hand-written, not generated: the runtime is a record of functions, not a
 * class, and its `catchUnwind` is a generic function type, which
 * `scripts/gen-main` can't convert (see `.claude/patterns.md`, "Main is
 * generated from mini"). Everything but the runtime is mini's, re-exported:
 * `Panic` has no methods to add.
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Ok } from "@sekhmet/panic/outcome";
 * import { assertEquals } from "@std/assert";
 *
 * const runtime = definePanicRuntime();
 * // Sync work settles the boundary's vow before catchUnwind returns
 * const result = runtime.catchUnwind(() => 21).poll().expectReady("sync work");
 *
 * assertEquals(result.map((n) => n * 2), Ok(42));
 * ```
 *
 * @module
 */

import { Vow } from "@sekhmet/vow";
import { Outcome } from "@/src/outcome/main/mod.ts";
import * as mini from "../mini/mod.ts";

export type {
	AsPanicOptions,
	PanicHook,
	PanicHookFailure,
	PanicHookInfo,
	PanicSource,
	PanicSourceBase,
} from "../mini/mod.ts";
export {
	asPanic,
	defaultPanicHook,
	describeThrown,
	isPanicHookFailure,
	Panic,
	PanicMetadataRegistry,
	panic,
	panicWithoutCause,
} from "../mini/mod.ts";

/**
 * A panic runtime whose {@linkcode PanicRuntime.catchUnwind} settles a main
 * `Vow` (from `@sekhmet/vow`) of a main `Outcome` (from
 * `@sekhmet/panic/outcome`), so its result chains:
 * `runtime.catchUnwind(fn).map((outcome) => outcome.unwrapOr(0))`.
 *
 * It is the mini runtime (`@sekhmet/panic/mini`) with that one member
 * retyped, and a subtype of it: main values subclass mini ones, so a main
 * runtime passes wherever a mini `PanicRuntime` or `PanicBoundary` is
 * expected. The hook, the report-once record and `resumeUnwind` are the same
 * as mini's; see the mini {@linkcode mini.PanicRuntime} for the full
 * contract.
 */
export interface PanicRuntime extends Omit<mini.PanicRuntime, "catchUnwind"> {
	/**
	 * Runs `fn` and catches every throw, like Rust's `catch_unwind`, exactly
	 * as the mini {@linkcode mini.PanicRuntime.catchUnwind} does, but settles
	 * main values: a main `Vow` of a main `Outcome`. Sync work settles the
	 * vow before `catchUnwind` returns, so read it at once with
	 * `.poll().expectReady(…)`; wait for async work with `.wait()`.
	 *
	 * The vow's dependents run inside this boundary, as mini's do: a single
	 * panic is reported once through the hook, with its identity kept, and
	 * several thrown together are reported as vow's one
	 * `Panic (vow/DependentsThrew)` holding them.
	 *
	 * @template T The value `fn` returns, or its thenable fulfils with
	 * @param fn The work to run, sync or async
	 * @returns A main vow of `Ok` of the value, or `Panicked` of a `Panic`
	 *   (a foreign throw's wrapper included); settled already when `fn` was
	 *   sync
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime, Panic } from "@sekhmet/panic";
	 * import { Ok } from "@sekhmet/panic/outcome";
	 * import { assert, assertEquals, assertInstanceOf } from "@std/assert";
	 *
	 * const runtime = definePanicRuntime();
	 * runtime.setHook(() => {}); // keep the example quiet
	 *
	 * // Sync work: settled before catchUnwind returns
	 * const parsed = runtime
	 *   .catchUnwind(() => JSON.parse("{ not json"))
	 *   .poll()
	 *   .expectReady("sync work settles at once");
	 * assert(parsed.isPanicked());
	 *
	 * // JSON.parse threw no Panic, so its error is the cause of one
	 * const payload = parsed.unwrapPanicked();
	 * assertInstanceOf(payload, Panic);
	 * assertInstanceOf(payload.cause, SyntaxError);
	 *
	 * // Async work: the returned promise is adopted
	 * assertEquals(await runtime.catchUnwind(async () => 42).wait(), Ok(42));
	 * ```
	 */
	readonly catchUnwind: <T>(
		fn: () => T | PromiseLike<T>,
	) => Vow<Outcome<T, never, unknown>>;
}

/**
 * The part of a main {@linkcode PanicRuntime} that code running user
 * callbacks needs: {@linkcode PanicRuntime.catchUnwind} and
 * {@linkcode PanicRuntime.resumeUnwind}. It is the runtime itself, narrowed:
 * pass the runtime as is (`{ panics: runtime }`). The panic protocol it
 * serves is documented on the mini {@linkcode mini.PanicBoundary}.
 *
 * **How main and mini boundaries relate.** A main boundary is a mini
 * boundary: its `catchUnwind` settles a main `Vow` of a main `Outcome`, which
 * subclass the mini ones, so it is assignable to `@sekhmet/panic/mini`'s
 * `PanicBoundary`. The reverse does not hold, since a mini runtime's vows have
 * no methods. So an API that takes a boundary types its parameter with the
 * mini `PanicBoundary`, the widest, and accepts a main runtime and a mini one
 * alike; this main type is for code that wants main values back.
 *
 * @example
 * ```ts
 * import { definePanicRuntime, type PanicBoundary } from "@sekhmet/panic";
 * import type { PanicBoundary as MiniPanicBoundary } from "@sekhmet/panic/mini";
 *
 * const runtime = definePanicRuntime();
 * const panics: PanicBoundary = runtime;
 * // A main boundary passes where a mini one is expected
 * const accepted: MiniPanicBoundary = panics;
 * ```
 */
export type PanicBoundary = Pick<PanicRuntime, "catchUnwind" | "resumeUnwind">;

/**
 * Creates an independent panic runtime whose `catchUnwind` settles main
 * values. Create one at your program's entry point and run the whole program
 * inside it; the package keeps no global or module-level state, so there is
 * no default runtime.
 *
 * It wraps a mini runtime (the mini {@linkcode mini.definePanicRuntime}):
 * the hook, the report-once record and `resumeUnwind` are that runtime's,
 * and `catchUnwind` maps its vow to main values. A dependent of the main vow
 * still runs inside the boundary, and a throw from one is reported once.
 *
 * @returns A runtime whose hook starts as {@linkcode defaultPanicHook}
 *
 * @example
 * ```ts
 * import { definePanicRuntime, Panic, panic } from "@sekhmet/panic";
 * import { Err as ResultErr } from "@sekhmet/enum/result/mini/core";
 * import { Err } from "@sekhmet/panic/outcome";
 * import { assertEquals } from "@std/assert";
 *
 * const runtime = definePanicRuntime();
 * let panics = 0;
 * runtime.setHook(() => panics++); // stands in for a real reporter
 *
 * const main = (): number => panic({ message: "no port", cause: null });
 * const result = runtime
 *   .catchUnwind(main)
 *   .poll()
 *   .expectReady("main is sync")
 *   .recover((payload) => {
 *     return ResultErr(payload instanceof Panic ? payload.message : "unknown");
 *   })
 *   // A boundary has no error of its own, so the Either holds only the app error
 *   .mapErr((either) => either.intoInner());
 *
 * assertEquals(result, Err("no port"));
 * assertEquals(panics, 1);
 * ```
 */
export function definePanicRuntime(): PanicRuntime {
	const runtime = mini.definePanicRuntime();

	return {
		...runtime,
		catchUnwind: <T>(
			fn: () => T | PromiseLike<T>,
		): Vow<Outcome<T, never, unknown>> => {
			return Vow.fromMini(runtime.catchUnwind(fn)).map((outcome) => {
				return Outcome.fromMini(outcome);
			});
		},
	};
}
