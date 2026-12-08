/**
 * Exercises `@sekhmet/primordials`: a `Struct` subclass, a `Subtle` creator,
 * the scoping helpers, and a panic with its id.
 *
 * @module
 */

import { Panic, panic } from "@sekhmet/primordials/panic";
import { block, define } from "@sekhmet/primordials/scoping";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { Subtle, useSubtle } from "@sekhmet/primordials/subtle";
import { expectEqual } from "../check.ts";

class Counter extends Struct<{ count: number }> {
	increment(): number {
		return ++getStructParams(this).count;
	}
}

/** Runs the exercise. */
export function exercise(): void {
	const counter = new Counter({ count: 0 });
	counter.increment();
	counter.increment();
	expectEqual({
		label: "struct params",
		actual: getStructParams(counter).count,
		expected: 2,
	});

	const connect = new Subtle({
		create: (url: string) => ({ url, open: true }),
	});
	expectEqual({
		label: "subtle creator",
		actual: useSubtle(connect, "wss://example.test"),
		expected: { url: "wss://example.test", open: true },
	});

	const label = block(() => {
		const hour = counter.increment() + 12;
		return hour < 12 ? "morning" : "afternoon";
	});
	const config = define<{ port: number }>({ port: 8080 });
	expectEqual({
		label: "scoping",
		actual: [label, config.port],
		expected: ["afternoon", 8080],
	});

	const thrown = block((): unknown => {
		try {
			return panic({ name: "Smoke", message: "it broke", cause: 1 });
		} catch (caught: unknown) {
			return caught;
		}
	});
	const isPanic = thrown instanceof Panic;
	expectEqual({
		label: "panic throws a Panic with its name, message, cause and UUID",
		actual: isPanic
			? [thrown.name, thrown.message, thrown.cause, thrown.id.length]
			: [],
		expected: ["Panic (Smoke)", "it broke", 1, 36],
	});
}
