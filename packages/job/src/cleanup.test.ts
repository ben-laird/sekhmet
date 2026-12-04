import { readIssue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import {
	cleanupStack,
	LocalSuppressedError,
	suppressedError,
} from "@/src/cleanup.ts";

Deno.test("dispose runs every registration once, last in first out", async () => {
	// Given: a stack with a defer, an adopt and a use, in that order
	/** The value adopted into the stack. */
	const CONN = "conn";

	const order: string[] = [];
	const { cleanup, dispose } = cleanupStack();
	cleanup.defer(() => {
		order.push("defer");
	});
	const adopted = cleanup.adopt(CONN, (value) => {
		order.push(`adopt ${value}`);
	});
	cleanup.use({
		[Symbol.dispose]: () => {
			order.push("use");
		},
	});

	// When: it is disposed twice
	const first = await dispose(undefined);
	const second = await dispose(undefined);

	// Then: each ran once, in reverse order, and nothing threw
	assertEquals(adopted, CONN, "adopt should hand back the value it adopted");

	assertEquals(
		order,
		["use", `adopt ${CONN}`, "defer"],
		"each registration should be disposed once, last in first out",
	);

	assertEquals(first, undefined, "a clean disposal should report no error");

	assertEquals(
		second,
		undefined,
		"a second disposal should have nothing to do and report no error",
	);
});

Deno.test("dispose awaits each async disposal before the next", async () => {
	// Given: an async defer registered before a sync one
	/** How long the later, slower disposal takes, in milliseconds. */
	const SLOW_MS = 5;

	/** What the earlier registration records. */
	const FIRST = "first registered";

	/** What the later registration records. */
	const LAST = "last registered";

	const order: string[] = [];
	const { cleanup, dispose } = cleanupStack();
	cleanup.defer(async () => {
		await Promise.resolve();
		order.push(FIRST);
	});
	cleanup.defer(async () => {
		await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
		order.push(LAST);
	});

	// When: it is disposed
	await dispose(undefined);

	// Then: the slow, later one finished before the earlier one started
	assertEquals(
		order,
		[LAST, FIRST],
		"a slow disposal should finish before the one registered before it starts",
	);
});

Deno.test("use disposes resources as AsyncDisposableStack does", async (t) => {
	await t.step("an async disposable is awaited", async () => {
		// Given: a resource with Symbol.asyncDispose
		/** What the async dispose records. */
		const ASYNC = "async";

		const disposed: string[] = [];
		const { cleanup, dispose } = cleanupStack();
		const resource = {
			[Symbol.asyncDispose]: async () => {
				await Promise.resolve();
				disposed.push(ASYNC);
			},
		};

		// When: it is used, then the stack disposed
		const used = cleanup.use(resource);
		await dispose(undefined);

		// Then: the same value came back, and its async dispose ran
		assertStrictEquals(used, resource, "use should hand back the resource");

		assertEquals(
			disposed,
			[ASYNC],
			"the resource's async dispose should run and be awaited",
		);
	});

	await t.step("an async dispose wins over a sync one", async () => {
		// Given: a resource with both methods
		/** What the async dispose records. */
		const ASYNC = "async";

		const disposed: string[] = [];
		const { cleanup, dispose } = cleanupStack();
		cleanup.use({
			[Symbol.asyncDispose]: () => {
				disposed.push(ASYNC);
				return Promise.resolve();
			},
			[Symbol.dispose]: () => {
				disposed.push("sync");
			},
		});

		// When: the stack is disposed
		await dispose(undefined);

		// Then: only the async one ran
		assertEquals(
			disposed,
			[ASYNC],
			"only the async dispose should run when a resource has both",
		);
	});

	await t.step("null and undefined pass through", async () => {
		// Given: an empty stack
		const { cleanup, dispose } = cleanupStack();

		// When: null and undefined are used, then the stack disposed
		const none = cleanup.use(null);
		const missing = cleanup.use(undefined);
		const thrown = await dispose(undefined);

		// Then: they came back as they were, and disposal had nothing to do
		assertEquals(none, null, "use should hand back null as is");

		assertEquals(missing, undefined, "use should hand back undefined as is");

		assertEquals(
			thrown,
			undefined,
			"disposing nothing but null and undefined should report no error",
		);
	});

	await t.step("a value with no dispose method panics", () => {
		// Given: an empty stack
		const { cleanup } = cleanupStack();

		// When: an untyped caller uses a plain object
		const misuse = (): unknown => Reflect.apply(cleanup.use, cleanup, [{}]);

		// Then: it panics with a job/NotDisposable issue naming the method
		const error = assertThrows(
			misuse,
			Panic,
			"cleanup.use() was given a value with neither Symbol.asyncDispose nor Symbol.dispose",
			"using a value with no dispose method should panic",
		);

		assertEquals(
			error.name,
			"Panic (job/NotDisposable)",
			"the panic should be named after its issue's code",
		);

		const cause = readIssue(error.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			{ code: cause.code(), message: cause.message(), value: cause.value() },
			{
				code: "job/NotDisposable",
				message:
					"cleanup.use() was given a value with neither Symbol.asyncDispose nor Symbol.dispose.",
				value: { method: "use" },
			},
			"the issue should be job/NotDisposable, naming the method misused",
		);
	});
});

Deno.test("registering once disposal started panics", async (t) => {
	await t.step("after disposal", async () => {
		// Given: a disposed stack
		const { cleanup, dispose } = cleanupStack();
		await dispose(undefined);

		// When: each method is called

		// Then: each panics with a job/CleanupAfterDispose issue naming it
		for (const [method, register] of [
			["defer", () => cleanup.defer(() => {})],
			["use", () => cleanup.use(null)],
			["adopt", () => cleanup.adopt(1, () => {})],
		] as const) {
			const error = assertThrows(
				register,
				Panic,
				`cleanup.${method}() was called after the job's cleanup started`,
				"registering on a disposed stack should panic",
			);

			assertEquals(
				error.name,
				"Panic (job/CleanupAfterDispose)",
				"the panic should be named after its issue's code",
			);

			const cause = readIssue(error.cause);

			assert(cause !== undefined, "the panic's cause should be an issue");

			assertEquals(
				{ code: cause.code(), message: cause.message(), value: cause.value() },
				{
					code: "job/CleanupAfterDispose",
					message: "A cleanup was registered after the job's cleanup started.",
					value: { method },
				},
				"the issue should be job/CleanupAfterDispose, naming the method misused",
			);
		}
	});

	await t.step("from inside a disposal", async () => {
		// Given: a defer that registers another while being disposed
		const { cleanup, dispose } = cleanupStack();
		cleanup.defer(() => {
			cleanup.defer(() => {});
		});

		// When: the stack is disposed
		const thrown = await dispose(undefined);

		// Then: the late registration panicked, and disposal kept that panic
		assertInstanceOf(
			thrown?.error,
			Panic,
			"a registration from inside a disposal should panic",
		);

		assertEquals(
			thrown.error.name,
			"Panic (job/CleanupAfterDispose)",
			"disposal should keep the job/CleanupAfterDispose panic",
		);
	});
});

Deno.test("disposal errors compose as SuppressedError does", async (t) => {
	await t.step("one throw, with no prior error, is kept as is", async () => {
		// Given: a disposal that throws, and others around it
		/** What the earlier registration records. */
		const FIRST = "first registered";

		const boom = new Error("close failed");
		const disposed: string[] = [];
		const { cleanup, dispose } = cleanupStack();
		cleanup.defer(() => {
			disposed.push(FIRST);
		});
		cleanup.defer(() => {
			throw boom;
		});

		// When: the stack is disposed
		const thrown = await dispose(undefined);

		// Then: the error is the throw itself, and later disposals still ran
		assertStrictEquals(
			thrown?.error,
			boom,
			"a single throw with no prior error should be kept as is",
		);

		assertEquals(disposed, [FIRST], "disposals after a throw should still run");
	});

	await t.step("no throw leaves the prior error untouched", async () => {
		// Given: a stack whose disposals succeed, and a prior error
		const { cleanup, dispose } = cleanupStack();
		cleanup.defer(() => {});
		const prior = { error: new Error("body broke") };

		// When: it is disposed with that error
		const thrown = await dispose(prior);

		// Then: the very same value comes back
		assertStrictEquals(
			thrown,
			prior,
			"disposals that succeed should hand back the prior error itself",
		);
	});

	await t.step("a throw suppresses the prior error", async () => {
		// Given: a throwing disposal, and a prior error
		const body = new Error("body broke");
		const close = new Error("close failed");
		const { cleanup, dispose } = cleanupStack();
		cleanup.defer(() => {
			throw close;
		});

		// When: it is disposed with that error
		const thrown = await dispose({ error: body });

		// Then: the disposal's error suppresses the body's
		assertInstanceOf(
			thrown?.error,
			SuppressedError,
			"a disposal's throw over a prior error should be a SuppressedError",
		);

		assertStrictEquals(
			thrown.error.error,
			close,
			"the disposal's throw should be the outer error",
		);

		assertStrictEquals(
			thrown.error.suppressed,
			body,
			"the prior error should be the suppressed one",
		);
	});

	await t.step("several throws chain, the last outermost", async () => {
		// Given: two throwing disposals
		const first = new Error("registered first");
		const last = new Error("registered last");
		const { cleanup, dispose } = cleanupStack();
		cleanup.defer(() => {
			throw first;
		});
		cleanup.defer(() => {
			throw last;
		});

		// When: the stack is disposed
		const thrown = await dispose(undefined);

		// Then: the one disposed last (registered first) suppresses the other
		assertInstanceOf(
			thrown?.error,
			SuppressedError,
			"several throws should chain as a SuppressedError",
		);

		assertStrictEquals(
			thrown.error.error,
			first,
			"the throw disposed last (registered first) should be outermost",
		);

		assertStrictEquals(
			thrown.error.suppressed,
			last,
			"the throw disposed first should be suppressed",
		);
	});
});

Deno.test("suppressedError falls back to a local class of the same shape", () => {
	// Given: an error and the earlier one it suppresses
	const error = new Error("cleanup");
	const suppressed = new Error("body");

	// When: they compose without a native SuppressedError
	const local = suppressedError({ error, suppressed, native: undefined });

	// Then: it has SuppressedError's name, error and suppressed
	assertInstanceOf(
		local,
		LocalSuppressedError,
		"without a native class, the local fallback should be used",
	);

	assertInstanceOf(local, Error, "the fallback should be an Error");

	assertEquals(
		local.name,
		"SuppressedError",
		"the fallback should carry SuppressedError's name",
	);

	assertStrictEquals(
		local.error,
		error,
		"the fallback should hold the newer error",
	);

	assertStrictEquals(
		local.suppressed,
		suppressed,
		"the fallback should hold the suppressed error",
	);

	assert(
		!(local instanceof SuppressedError),
		"the fallback should not be the native SuppressedError",
	);
});
