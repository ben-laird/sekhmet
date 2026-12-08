import { assertEquals, assertInstanceOf, assertNotEquals } from "@std/assert";
import { Subtle, useSubtle } from "./subtle.ts";

Deno.test("Subtle usage", async (t) => {
	// Given

	interface CounterTransactionController {
		get(): number;
		set(count: number): void;
	}

	class CounterTransaction {
		constructor(ctrl: CounterTransactionController) {
			this.#ctrl = ctrl;
			this.transactionCount = ctrl.get();
		}

		#ctrl: CounterTransactionController;

		get counterCount(): number {
			return this.#ctrl.get();
		}

		transactionCount: number;

		commit(): void {
			this.#ctrl.set(this.transactionCount);
		}
	}

	class Counter extends Subtle<CounterTransaction> {
		constructor(start = 0) {
			super({
				create: () => {
					return new CounterTransaction({
						get: () => this.#count,
						set: (count) => {
							this.#count = count;
						},
					});
				},
			});

			this.#count = start;
		}

		#count: number;

		get count() {
			return this.#count;
		}
	}

	const counter = new Counter();

	await t.step("Subtle instances allow access to special code", () => {
		// When

		const transaction = useSubtle(counter);

		// Then

		assertInstanceOf(
			transaction,
			CounterTransaction,
			"useSubtle should return what the Subtle's creator builds",
		);
	});

	await t.step(
		"Subtle provides privileged access to modify private state",
		() => {
			// Given: Counter has private #count that's read-only from outside
			/** The count the transaction commits. */
			const COMMITTED = 42;

			const initialCount = counter.count;

			// When: Using subtle access to get a controller that can modify it
			const transaction = useSubtle(counter);
			transaction.transactionCount = COMMITTED;
			transaction.commit();

			// Then: The private state was modified despite no public setter
			assertEquals(
				counter.count,
				COMMITTED,
				"Subtle access should allow modifying private state",
			);

			assertNotEquals(
				initialCount,
				COMMITTED,
				"the count before the commit should differ from the committed one",
			);
		},
	);

	await t.step(
		"Subtle bypasses normal encapsulation to read private state",
		() => {
			// Given: Counter's #count is private with no direct access
			const transaction = useSubtle(counter);

			// When: Reading through the subtle transaction controller
			const privateCount = transaction.counterCount;

			// Then: We can read the private #count field indirectly
			assertEquals(
				privateCount,
				counter.count,
				"Subtle should provide access to read private state",
			);
		},
	);

	await t.step(
		"Each subtle invocation creates independent privileged contexts",
		() => {
			// Given: Multiple subtle accesses to the same object
			/** The pending count the first transaction holds. */
			const FIRST_PENDING = 100;

			/** The pending count the second transaction holds. */
			const SECOND_PENDING = 200;

			const tx1 = useSubtle(counter);
			const tx2 = useSubtle(counter);

			// When: Each transaction modifies its own state
			tx1.transactionCount = FIRST_PENDING;
			tx2.transactionCount = SECOND_PENDING;

			// Then: Each has independent state despite accessing same object
			assertNotEquals(
				tx1.transactionCount,
				tx2.transactionCount,
				"Each subtle invocation should create independent state",
			);

			assertEquals(
				tx1.counterCount,
				tx2.counterCount,
				"both transactions should see the same underlying private count",
			);
		},
	);

	await t.step(
		"Subtle controller can perform operations impossible through public API",
		() => {
			// Given: No public method to set counter directly
			/** The count set through the subtle controller. */
			const TARGET = 999;

			// When: Using subtle to directly set the value
			const transaction = useSubtle(counter);
			transaction.transactionCount = TARGET;
			transaction.commit();

			// Then: Private state modified without any public setter method
			assertEquals(
				counter.count,
				TARGET,
				"Subtle should enable operations not in public API",
			);
		},
	);
});
