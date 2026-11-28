/**
 * Exercises `@sekhmet/vow`: main vows chained with methods through the root,
 * and read now with `poll` and awaited with `wait` through mini.
 *
 * @module
 */

import { Ready } from "@sekhmet/enum/poll/mini";
import { Vow, vowWithResolver } from "@sekhmet/vow";
import { all, wait as miniWait, poll, resolved } from "@sekhmet/vow/mini";
import { Vow as MiniVow } from "@sekhmet/vow/mini/core";
import { map as miniMap } from "@sekhmet/vow/mini/impl";
import { expectEqual } from "../check.ts";

/** Runs the exercise. */
export async function exercise(): Promise<void> {
	const { vow: price, resolve: setPrice } = vowWithResolver<number>();
	const { vow: quantity, resolve: setQuantity } = vowWithResolver<number>();

	const seen: number[] = [];
	const total = price.zipWith(quantity, (p, q) => p * q);
	total.map((value) => seen.push(value));

	setPrice(5);
	expectEqual({ label: "waits for both", actual: seen, expected: [] });
	setQuantity(3);
	expectEqual({
		label: "resolves synchronously",
		actual: seen,
		expected: [15],
	});
	expectEqual({ label: "wait", actual: await total.wait(), expected: 15 });
	expectEqual({
		label: "main vow",
		actual: [total instanceof Vow, total instanceof MiniVow],
		expected: [true, true],
	});

	expectEqual({
		label: "poll",
		actual: poll(resolved("ready")),
		expected: Ready("ready"),
	});

	const doubled = miniMap(resolved(21), (n) => n * 2);
	expectEqual({
		label: "mini map",
		actual: [doubled instanceof MiniVow, await miniWait(doubled)],
		expected: [true, 42],
	});

	expectEqual({
		label: "all",
		actual: await miniWait(all([resolved(1), resolved(2)])),
		expected: [1, 2],
	});
}
