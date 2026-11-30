/**
 * The machinery of teardown, private to the package: running one cleanup
 * inside the panic boundary, and turning a failed report into a
 * `SuppressedError` chain at the `using` boundary.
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
import { Panic, type PanicBoundary } from "@sekhmet/panic/mini";
import { isPanicked, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
import { map, type Vow } from "@sekhmet/vow/mini";
import { invariant } from "@sekhmet/workflow/invariant";
import type { EndReport } from "./end-report.ts";

/**
 * Wraps a thrown payload as a named `Panic`, keeping one that already is. The
 * wrapper keeps an `Error`'s message and stack, so a report of it shows where
 * the throw was.
 *
 * @internal
 */
export function asPanic({
	payload,
	name,
}: {
	readonly payload: unknown;
	readonly name: string;
}): Panic<unknown> {
	try {
		if (payload instanceof Panic) return payload;

		const isError = payload instanceof Error;
		const wrapper = new Panic<unknown>({
			name,
			message: isError ? payload.message : String(payload),
			cause: payload,
		});
		if (isError && payload.stack !== undefined) wrapper.stack = payload.stack;

		return wrapper;
	} catch {
		// A getter or a Proxy trap threw: the payload can't be described
		return new Panic({
			name,
			message: "an unreadable value was thrown",
			cause: payload,
		});
	}
}

/**
 * `work`, throwing or rejecting with a `Panic` of `name` in place of a
 * payload that is no `Panic`. Run inside the boundary, that panic is what
 * gets reported, once, and what travels in `Panicked`: an outer boundary it
 * is unwrapped into doesn't report it again. A returned thenable's `then` is
 * read once, and called once, by the boundary that adopts it.
 *
 * @internal
 */
export function throwingAs<T>({
	work,
	name,
}: {
	readonly work: () => T | PromiseLike<T>;
	readonly name: string;
}): () => T | PromiseLike<T> {
	return () => {
		try {
			const returned = work();
			const mayHaveThen =
				(typeof returned === "object" && returned !== null) ||
				typeof returned === "function";
			const then: unknown = mayHaveThen
				? Reflect.get(returned, "then")
				: undefined;
			if (typeof then !== "function") return returned;

			return rejectingAs<T>({
				subscribe: (onFulfilled, onRejected) => {
					return Reflect.apply(then, returned, [onFulfilled, onRejected]);
				},
				name,
			});
		} catch (payload: unknown) {
			throw asPanic({ payload, name });
		}
	};
}

/** A thenable that rejects with a `Panic` of `name`, around one's `then`. */
function rejectingAs<T>({
	subscribe,
	name,
}: {
	readonly subscribe: PromiseLike<T>["then"];
	readonly name: string;
}): PromiseLike<T> {
	return {
		// biome-ignore lint/suspicious/noThenProperty: the boundary adopts it
		then: (onFulfilled, onRejected) => {
			const rejectAs = (payload: unknown) => {
				const panic = asPanic({ payload, name });
				if (!onRejected) throw panic;

				return onRejected(panic);
			};
			try {
				return subscribe(onFulfilled, rejectAs);
			} catch (payload: unknown) {
				throw asPanic({ payload, name });
			}
		},
	};
}

/**
 * Runs one cleanup inside the panic boundary: a throw or a rejection
 * becomes a `Panic (CleanupFailed)` (a payload that is already a `Panic`
 * stays as it is), which is also what the hook is given. It settles
 * synchronously when the cleanup is sync.
 *
 * It throws only on a synchronous double fault: when the hook throws while
 * reporting a sync cleanup's throw, `catchUnwind` throws a
 * `Panic (PanicHook)`, and this lets it through for the caller to place. On
 * an asynchronous double fault the cleanup still fails with its own panic,
 * and the `Panic (PanicHook)` escapes as an unhandled rejection, as
 * `catchUnwind`'s contract says.
 *
 * @internal
 */
export function runCleanup({
	cleanup,
	panics,
}: {
	readonly cleanup: () => void | PromiseLike<void>;
	readonly panics: PanicBoundary;
}): Vow<Result<void, Panic<unknown>>> {
	const work = throwingAs({ work: cleanup, name: "CleanupFailed" });

	return map(panics.catchUnwind(work), (outcome) => {
		if (isPanicked(outcome)) return cleanupFailed(unwrapPanicked(outcome));
		return Ok<void, Panic<unknown>>(undefined);
	});
}

function cleanupFailed(payload: unknown): Result<void, Panic<unknown>> {
	return Err(asPanic({ payload, name: "CleanupFailed" }));
}

/**
 * At the `using` boundary only: a failed report becomes a throw. One panic
 * is thrown as it is; several are chained as `SuppressedError`s, the latest
 * outermost, as the spec chains disposal errors.
 *
 * @internal
 */
export function throwIfFailed<C>(report: EndReport<C>): void {
	if (!isErr(report)) {
		return;
	}
	const [first, ...rest] = unwrapErr(report).panics;
	invariant(first !== undefined, {
		expectedBehavior: "a failed end report should hold at least one panic",
	});
	throw rest.reduce<unknown>((suppressed, error) => {
		return suppressedError({ error, suppressed });
	}, first);
}

/**
 * A `SuppressedError`: the platform's where it has one, and an `Error` of
 * the same shape where it doesn't (Safari before 27.3). It never installs a
 * global.
 *
 * @internal
 */
export function suppressedError({
	error,
	suppressed,
}: {
	readonly error: unknown;
	readonly suppressed: unknown;
}): Error {
	const message = "a cleanup failed after an earlier one had";
	const Native: unknown = Reflect.get(globalThis, "SuppressedError");
	if (typeof Native === "function") {
		return new globalThis.SuppressedError(error, suppressed, message);
	}
	return new SuppressedErrorPonyfill({ error, suppressed, message });
}

/** `SuppressedError`'s shape, for runtimes that lack it. */
class SuppressedErrorPonyfill extends Error {
	readonly error: unknown;
	readonly suppressed: unknown;

	constructor({
		error,
		suppressed,
		message,
	}: {
		readonly error: unknown;
		readonly suppressed: unknown;
		readonly message: string;
	}) {
		super(message);
		this.name = "SuppressedError";
		this.error = error;
		this.suppressed = suppressed;
	}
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
