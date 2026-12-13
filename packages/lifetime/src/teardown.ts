/**
 * The machinery of teardown, private to the package: running one cleanup
 * inside the panic boundary, and turning a failed report into a throw at
 * the `using` boundary.
 *
 * @module
 */

import {
	Err,
	isErr,
	Ok,
	type Result,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { asPanic, type Panic, type PanicBoundary } from "@sekhmet/panic/mini";
import { isPanicked, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
import { map, type Vow } from "@sekhmet/vow/mini";
import { invariant } from "@sekhmet/workflow/invariant";
import type { EndReport } from "./end-report.ts";

/**
 * `work`, throwing a `Panic` of `name` in place of a value that is no
 * `Panic`. Run inside the boundary, that panic is what gets reported, once,
 * and what travels in `Panicked`: an outer boundary it is unwrapped into
 * doesn't report it again.
 *
 * @internal
 */
export function namingThrows<T>({
	work,
	name,
}: {
	readonly work: () => T;
	readonly name: string;
}): () => T {
	return () => {
		try {
			return work();
		} catch (thrown: unknown) {
			throw asPanic({ thrown, name });
		}
	};
}

/** A thenable's `then`, as the boundary calls it. */
type Then = (
	onFulfilled: (value: unknown) => unknown,
	onRejected: (reason: unknown) => unknown,
) => unknown;
// {}

/**
 * `value` as it is, unless it is a thenable: then one that fails with a
 * `Panic` of `name`, at any depth of thenables it fulfills with. Its `then` is
 * read once, and called by the boundary that adopts it.
 */
function namingRejections({
	value,
	name,
}: {
	readonly value: unknown;
	readonly name: string;
}): unknown {
	const mayHaveThen =
		(typeof value === "object" && value !== null) ||
		typeof value === "function";
	if (!mayHaveThen) return value;
	const then: unknown = Reflect.get(value, "then");
	if (typeof then !== "function") return value;

	const named: Then = (onFulfilled, onRejected) => {
		const reject = (thrown: unknown): unknown => {
			return onRejected(asPanic({ thrown, name }));
		};
		const fulfill = (fulfilled: unknown): unknown => {
			let next: unknown;
			try {
				next = namingRejections({ value: fulfilled, name });
			} catch (thrown: unknown) {
				return reject(thrown);
			}
			return onFulfilled(next);
		};
		return namingThrows({
			work: () => Reflect.apply(then, value, [fulfill, reject]),
			name,
		})();
	};

	// biome-ignore lint/suspicious/noThenProperty: the boundary adopts it
	return { then: named };
}

/**
 * Runs one cleanup inside the panic boundary: a throw or a rejection
 * becomes a `Panic (CleanupFailed)` (a payload that is already a `Panic`
 * stays as it is), which is also what the hook is given. It settles
 * synchronously when the cleanup is sync.
 *
 * It throws only on a synchronous double fault: when the hook throws while
 * reporting a sync cleanup's throw, `catchUnwind` throws a
 * `Panic (panic/HookFailure)`, and this lets it through for the caller to place. On
 * an asynchronous double fault the cleanup still fails with its own panic,
 * and the `Panic (panic/HookFailure)` escapes as an unhandled rejection, as
 * `catchUnwind`'s contract says.
 *
 * @internal
 */
export function runCleanup({
	cleanup,
	panics,
}: {
	readonly cleanup: () => unknown;
	readonly panics: PanicBoundary;
}): Vow<Result<void, Panic<unknown>>> {
	const name = "CleanupFailed";
	const work = namingThrows({
		work: () => namingRejections({ value: cleanup(), name }),
		name,
	});

	return map(panics.catchUnwind(work), (outcome) => {
		if (isPanicked(outcome)) return cleanupFailed(unwrapPanicked(outcome));
		return Ok<void, Panic<unknown>>(undefined);
	});
}

function cleanupFailed(payload: unknown): Result<void, Panic<unknown>> {
	return Err(asPanic({ thrown: payload, name: "CleanupFailed" }));
}

/**
 * The value of the issue a `Panic (lifetime/CleanupsFailed)` carries: every
 * cleanup's panic, in the order the cleanups ran (release order, the
 * reverse of acquisition), so the first to fail comes first.
 *
 * @example
 * ```ts
 * import { readIssue } from "@sekhmet/issue/issue";
 * import { definePanicRuntime, Panic } from "@sekhmet/panic";
 * import { Lifetime } from "@sekhmet/lifetime";
 * import { assert, assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * panics.setHook(() => {}); // keep the example quiet
 * const lifetime = new Lifetime<undefined, string>({
 * 	value: undefined,
 * 	panics,
 * 	disposeCause: "scope exited",
 * });
 * lifetime.defer(() => {
 * 	throw new Error("acquired first, released last");
 * });
 * lifetime.defer(() => {
 * 	throw new Error("acquired last, released first");
 * });
 *
 * let thrown: unknown;
 * try {
 * 	lifetime[Symbol.dispose]();
 * } catch (caught: unknown) {
 * 	thrown = caught;
 * }
 * assert(thrown instanceof Panic);
 * // Read the cause by its shape: it may come from another copy, or be no issue
 * const failure = readIssue(thrown.cause);
 * assert(failure !== undefined);
 * assertEquals(failure.code(), "lifetime/CleanupsFailed");
 * ```
 */
export interface CleanupsFailedInfo {
	/** Every cleanup's panic, in the order the cleanups ran */
	readonly panics: readonly Panic<unknown>[];
}

/**
 * At the `using` boundary only: a failed report becomes a throw. One panic
 * is thrown as it is; several become one `Panic (lifetime/CleanupsFailed)`,
 * whose cause is an issue of that code holding them all in the order the
 * cleanups ran, a {@linkcode CleanupsFailedInfo}.
 *
 * @internal
 */
export function throwIfFailed<C>(report: EndReport<C>): void {
	if (!isErr(report)) {
		return;
	}
	const { panics } = unwrapErr(report);
	const [first, ...rest] = panics;
	invariant(first !== undefined, {
		expectedBehavior: "a failed end report should hold at least one panic",
	});
	if (rest.length === 0) {
		throw first;
	}
	const facts: CleanupsFailedInfo = { panics };
	raiseToPanic(
		issue({
			code: "lifetime/CleanupsFailed",
			message: "Several cleanups failed while the lifetime ended.",
			value: facts,
		}),
		{ message: `${panics.length} cleanups failed while the lifetime ended.` },
	);
}

/**
 * The well-known symbols `using` and `await using` call, as a runtime may
 * or may not define them: pass the global `Symbol`.
 *
 * @internal
 */
export interface DisposalSymbols {
	readonly dispose?: unknown;
	readonly asyncDispose?: unknown;
}

/**
 * Installs `dispose` and `asyncDispose` on `target` under the runtime's
 * `Symbol.dispose` and `Symbol.asyncDispose`, each only where the runtime
 * defines that symbol. It never installs a symbol of its own.
 *
 * @internal
 */
export function installDisposers({
	target,
	symbols,
	dispose,
	asyncDispose,
}: {
	readonly target: object;
	readonly symbols: DisposalSymbols;
	readonly dispose: unknown;
	readonly asyncDispose: unknown;
}): void {
	const install = ({ key, value }: { key: unknown; value: unknown }): void => {
		if (typeof key === "symbol") {
			Object.defineProperty(target, key, {
				value,
				writable: true,
				configurable: true,
			});
		}
	};
	install({ key: symbols.dispose, value: dispose });
	install({ key: symbols.asyncDispose, value: asyncDispose });
}
