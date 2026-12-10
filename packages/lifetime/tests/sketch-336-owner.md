The owner's first sketch of #336's one-cleanup `Lifetime` (2026-12-09),
kept as written: it doesn't type-check yet, so its block is ignored.

```ts ignore
import { match } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini/core";
import { Alive, Ended, type Phase } from "@sekhmet/lifetime/phase";
import { Vow } from "@sekhmet/vow";

interface StackEntry {
	readonly cleanup: () => Vow<void>;
}

type Cleanup = () => void | PromiseLike<void>;

interface LifetimeParams<T> {
	value: T;
	cleanup: Cleanup;
}

interface AliveState<T> {
	value: T;
	stack: StackEntry[];
}

function isPromiseLike<T>(value: T | PromiseLike<T>): value is PromiseLike<T> {
	return (
		(typeof value === "object" || typeof value === "function") &&
		value !== null &&
		"then" in value &&
		typeof value.then === "function"
	);
}

class Lifetime<T> {
	constructor({ value, cleanup }: LifetimeParams<T>) {
		this.#state = Alive({
			value,
			stack: [
				{
					cleanup: () => {
						return new Vow((resolve) => {
							const result = cleanup();

							if (!isPromiseLike(result)) {
								resolve();
							} else {
								result.then(resolve);
							}
						});
					},
				},
			],
		});
	}

	#state: Phase<AliveState<T>, void>; // Phase will drop the C type param

	end(): Vow<void> {
		match(this.#state)({
			Alive: ({ stack, value }) => {
				this.#state = Ended(Ok(undefined));
			},
			Ending: () => {},
			Ended: () => {},
		});
	}

	[Symbol.dispose](): void {}

	[Symbol.asyncDispose](): Promise<void> {}
}

Deno.test("Lifetime", () => {});
```
