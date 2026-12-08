/**
 * Exercises `@sekhmet/panic`: a panic runtime's hook and its `catchUnwind`
 * boundary, which settles a `Vow` of an `Outcome` at once for sync work and
 * later for async work, with panics thrown from the prelude, through its
 * main and mini entrypoints; and that every entrypoint's `Panic` recognizes
 * `@sekhmet/primordials/panic`'s panics and the reverse, though npm and Bun
 * install two copies of the class.
 *
 * @module
 */

import { intoInner } from "@sekhmet/enum/either/mini/transform";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Err as ResultErr } from "@sekhmet/enum/result/mini/core";
import { definePanicRuntime, Panic as RootPanic } from "@sekhmet/panic";
import { Panic as MiniPanic } from "@sekhmet/panic/mini";
import { Panic as CorePanic } from "@sekhmet/panic/mini/core";
import { PanicMetadataRegistry } from "@sekhmet/panic/mini/registry";
import { definePanicRuntime as miniDefinePanicRuntime } from "@sekhmet/panic/mini/runtime";
import { type Outcome, Panicked } from "@sekhmet/panic/outcome";
import { Ok } from "@sekhmet/panic/outcome/mini/core";
import { recover, unwrapPanicked } from "@sekhmet/panic/outcome/mini/panic";
import { isOk } from "@sekhmet/panic/outcome/mini/predicates";
import { unwrap, unwrapErr } from "@sekhmet/panic/outcome/mini/unwrap";
import { Panic, panic } from "@sekhmet/panic/prelude";
import { Panic as PrimordialsPanic } from "@sekhmet/primordials/panic";
import { poll, wait } from "@sekhmet/vow/mini";
import { expectEqual } from "../check.ts";

/** Runs the exercise. */
export async function exercise(): Promise<void> {
	const runtime = definePanicRuntime();
	const reported: unknown[] = [];
	runtime.setHook(({ payload }) => reported.push(payload));

	const caught = expectReady(
		poll(
			runtime.catchUnwind((): number => {
				return panic({ message: "config is missing a port", cause: null });
			}),
		),
		"sync work settles at once",
	);
	const payload = unwrapPanicked(caught);
	expectEqual({
		label: "catchUnwind catches a prelude panic",
		actual: [
			payload instanceof Panic,
			payload instanceof RootPanic,
			payload instanceof Panic ? payload.message : undefined,
			reported.length,
		],
		expected: [true, true, "config is missing a port", 1],
	});

	const entrypoints = [RootPanic, MiniPanic, CorePanic, Panic];
	expectEqual({
		label: "every entrypoint of the package has one Panic class",
		actual: entrypoints.map((entrypoint) => entrypoint === RootPanic),
		expected: [true, true, true, true],
	});
	const ofPrimordials = new PrimordialsPanic({ message: "app", cause: null });
	expectEqual({
		label: "every entrypoint's Panic and primordials' recognize each other's",
		actual: entrypoints.map((Entrypoint) => [
			ofPrimordials instanceof Entrypoint,
			new Entrypoint({ message: "m", cause: 1 }) instanceof PrimordialsPanic,
		]),
		expected: entrypoints.map(() => [true, true]),
	});

	const kept = expectReady(
		poll(
			runtime.catchUnwind(() => {
				throw ofPrimordials;
			}),
		),
		"sync work settles at once",
	);
	expectEqual({
		label: "a boundary keeps primordials' Panic as is and reports it once",
		actual: [
			unwrapPanicked(kept) === ofPrimordials,
			reported.filter((report) => report === ofPrimordials).length,
			reported.length,
		],
		expected: [true, 1, 2],
	});

	expectEqual({
		label: "catchUnwind passes a value through",
		actual: unwrap(expectReady(poll(runtime.catchUnwind(() => 42)), "sync")),
		expected: 42,
	});

	const miniRuntime = miniDefinePanicRuntime();
	miniRuntime.setHook(() => {});
	const failure = new Panic({ message: "async failure", cause: null });
	const rejected = await wait(
		miniRuntime.catchUnwind(() => Promise.reject(failure)),
	);
	expectEqual({
		label: "catchUnwind adopts a promise and catches its rejection",
		actual: [isOk(rejected), unwrapPanicked(rejected) === failure],
		expected: [false, true],
	});

	expectEqual({
		label: "recover turns a caught panic into an app error",
		actual: intoInner(unwrapErr(recover(caught, () => ResultErr("no port")))),
		expected: "no port",
	});

	const bug: Outcome<number, string> = Panicked("boom");
	expectEqual({
		label: "main Outcome passes a panic through mapErr",
		actual: [bug.mapErr((e) => e.length).unwrapPanicked(), unwrap(Ok(20)) + 1],
		expected: ["boom", 21],
	});

	const registry = new PanicMetadataRegistry((p: Panic<unknown>) => ({
		message: p.message,
	}));
	if (payload instanceof Panic) registry.getOrInsert(payload);
	expectEqual({
		label: "metadata registry",
		actual: registry.size,
		expected: 1,
	});
}
