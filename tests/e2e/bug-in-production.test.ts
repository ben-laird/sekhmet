/**
 * A bug in production. A shop's quote service handles each request as a job
 * run (`@sekhmet/job`): a `handle` job prices the item through a pricing
 * client that a breaker guards (`@sekhmet/breaker`), and an `always()`
 * `notify` job pages on-call with how `handle` ended. The client is a
 * recovery (`@sekhmet/breaker`) that fetches the reply and validates it with a
 * schema (`@sekhmet/schema`), whose currency refinement assumes every
 * currency has a conversion rate, an invariant (`@sekhmet/workflow`). One
 * item is quoted in a currency the rate table lacks, so each request for it
 * panics. The app's one panic hook (`@sekhmet/panic`) logs each panic once,
 * the request's job fails, and on-call hears of it. The breaker counts each
 * panic as a failure, opens, answers with a stand-in while it cools down,
 * and closes again once a trial succeeds.
 */

import {
	Breaker,
	type Clock,
	Closed,
	consecutiveFailures,
	cooldown,
	Open,
} from "@sekhmet/breaker";
import { fromPromise } from "@sekhmet/breaker/recovery";
import * as enumCore from "@sekhmet/enum/core/mini";
import { FailedOpen } from "@sekhmet/enum/failure-mode";
import {
	always,
	defineJobs,
	Failed,
	type JobEnd,
	runJobs,
	Succeeded,
} from "@sekhmet/job";
import type { PanicRuntime } from "@sekhmet/panic";
import { object } from "@sekhmet/schema/composites";
import { number, string } from "@sekhmet/schema/primitives";
import { invariant, invariantInfo } from "@sekhmet/workflow/invariant";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { fakeClock, recordingPanicRuntime } from "../support/mod.ts";

/** A price, as the pricing service quotes it and the shop shows it. */
interface Quote {
	/** The amount, in {@linkcode Quote.currency} */
	readonly price: number;
	/** The currency the amount is in */
	readonly currency: string;
}

/** One request to the quote service: the item to price. */
interface QuoteRequest {
	/** The item to price */
	readonly sku: string;
}

/** An item the pricing service quotes in a currency the shop converts. */
const WIDGET = "widget";

/** An item the pricing service quotes in a currency the rate table lacks. */
const GADGET = "gadget";

/** The pricing service's replies, by item: an in-memory dependency. */
const PRICE_LIST: ReadonlyMap<string, Quote> = new Map([
	[WIDGET, { price: 10, currency: "USD" }],
	[GADGET, { price: 25, currency: "CHF" }],
]);

/** The shop's conversion rates to USD. The bug: it has no rate for CHF. */
const RATES_TO_USD: ReadonlyMap<string, number> = new Map([
	["USD", 1],
	["EUR", 1.1],
]);

/** What the shop shows while the pricing service is turned away. */
const PRICE_UNAVAILABLE: Quote = { price: 0, currency: "USD" };

/**
 * Whether the shop can convert `currency`. It assumes the rate table covers
 * every currency the pricing service quotes in, so a missing rate breaks an
 * invariant: a bug in the shop, not a bad reply.
 */
function convertible(currency: string): boolean {
	const rate = RATES_TO_USD.get(currency);
	invariant(rate !== undefined, {
		expectedBehavior:
			"every currency the pricing service quotes in should have a rate",
	});

	return rate > 0;
}

/** The schema a pricing reply is validated with. */
const quoteSchema = object({
	shape: {
		price: number(),
		currency: string().filter({
			predicate: (currency): currency is string => convertible(currency),
			error: (currency) => `${currency} is not convertible`,
		}),
	},
});

/** The quote service: its breaker, its request jobs, and what it saw. */
interface QuoteService {
	/** The breaker guarding the pricing client */
	readonly breaker: Breaker;
	/** The jobs one request runs, given its {@linkcode QuoteRequest} as meta */
	readonly jobs: ReturnType<typeof requestJobs>;
	/** The items whose requests reached the pricing service, in order */
	readonly fetched: readonly string[];
	/** How `handle` ended, as `notify` paged it, one per request */
	readonly pages: readonly JobEnd<unknown>[];
}

/**
 * The two jobs a request runs: `handle` prices the item through `priceOf`
 * and unwraps the outcome, and `notify` pages how `handle` ended, always.
 */
function requestJobs({
	priceOf,
	pages,
}: {
	readonly priceOf: (sku: string) => Promise<Quote>;
	readonly pages: JobEnd<unknown>[];
}) {
	const { job } = defineJobs((_meta: QuoteRequest) => ({}));
	const handle = job({
		name: "handle",
		run: (r) => priceOf(r.meta.sku),
	});
	const notify = job({
		name: "notify",
		plan: (p) => ({ handle: p.needs(handle) }),
		runIf: always(),
		run: (_r, { handle }) => void pages.push(handle),
	});

	return { handle, notify };
}

/**
 * The quote service under one app panic runtime: a pricing client that
 * fetches from {@linkcode PRICE_LIST} and validates with
 * {@linkcode quoteSchema}, behind a breaker that answers a turned-away call
 * with {@linkcode PRICE_UNAVAILABLE}.
 */
function quoteService({
	panics,
	clock,
	tripAfter,
	cooldownMs,
}: {
	readonly panics: PanicRuntime;
	readonly clock: Clock;
	readonly tripAfter: number;
	readonly cooldownMs: number;
}): QuoteService {
	const fetched: string[] = [];
	const pages: JobEnd<unknown>[] = [];
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(tripAfter),
		probes: cooldown(cooldownMs),
	});
	const pricingClient = fromPromise({
		repair: (sku: string) => {
			fetched.push(sku);
			return Promise.resolve(PRICE_LIST.get(sku));
		},
		panics,
	}).andThen((reply) => quoteSchema.parse({ input: reply, panics }));
	const guardedPricing = breaker.guard({
		recovery: pricingClient,
		whenOpen: () => FailedOpen(PRICE_UNAVAILABLE),
	});

	const priceOf = async (sku: string): Promise<Quote> => {
		// A panic unwraps to a rethrow here, in the job body (#189).
		return (await guardedPricing.run(sku).wait()).unwrap().unwrap();
	};

	return {
		breaker,
		jobs: requestJobs({ priceOf, pages }),
		fetched,
		pages,
	};
}

Deno.test("a request whose reply breaks an invariant in the schema's refinement is logged once, fails its job, and pages on-call", async () => {
	// Given: the app's one recording panic hook, and a fake clock
	/** Failures in a row that open the breaker: more than this test makes. */
	const TRIP_AFTER = 3;

	/** How long the breaker stays open before a trial, in milliseconds. */
	const COOLDOWN_MS = 1_000;

	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();

	// Given: the quote service
	const service = quoteService({
		panics,
		clock,
		tripAfter: TRIP_AFTER,
		cooldownMs: COOLDOWN_MS,
	});

	// When: a request for the item quoted in CHF runs
	const report = (
		await runJobs({ jobs: service.jobs, meta: { sku: GADGET } })
	).unwrap();

	// Then: the hook logged the invariant's panic exactly once
	assertEquals(
		reported.length,
		1,
		"the app's hook should log the panic once, however many boundaries it crosses",
	);

	const [payload] = reported;

	assert(
		invariantInfo(payload).isSome(),
		"the logged payload should be the refinement's invariant panic",
	);

	// Then: the request's job failed with that panic
	// Pins today's behavior: `runJobs` has no panic boundary, so the unwrapped
	// panic ends `handle` Failed, not Panicked (#189; the next test).
	assertEquals(
		report.outcomes.handle,
		Failed(payload),
		"today the request's job should end Failed with the logged panic",
	);

	assert(!report.passed, "a request whose job failed should not pass");

	// Then: the always() notify job paged on-call with that same end
	assertEquals(
		service.pages,
		[Failed(payload)],
		"the always() notify job should page once, with the failed job's end",
	);

	assertStrictEquals(
		service.pages[0]?.failed().unwrap(),
		payload,
		"the page should carry the same panic the hook logged",
	);

	// Then: the breaker counted the panic as one failure (breaker decision 5)
	assertEquals(
		service.breaker.state(),
		Closed({ failures: 1, era: 0 }),
		"the breaker should count a panicking call as one failure",
	);
});

Deno.test({
	name: "a request whose reply breaks an invariant in the schema's refinement ends its job Panicked, logged once, and pages on-call (ignored until #189)",
	ignore: true,
	fn: async () => {
		// Given: the app's one recording panic hook, and a fake clock
		/** Failures in a row that open the breaker: more than this test makes. */
		const TRIP_AFTER = 3;

		/** How long the breaker stays open before a trial, in milliseconds. */
		const COOLDOWN_MS = 1_000;

		const { panics, reported } = recordingPanicRuntime();
		const { clock } = fakeClock();

		// Given: the quote service
		const service = quoteService({
			panics,
			clock,
			tripAfter: TRIP_AFTER,
			cooldownMs: COOLDOWN_MS,
		});

		// When: a request for the item quoted in CHF runs
		// #189 has `runJobs` take a `PanicBoundary`; pass the app's `panics` here.
		const report = (
			await runJobs({ jobs: service.jobs, meta: { sku: GADGET } })
		).unwrap();

		// Then: the hook logged the invariant's panic exactly once
		assertEquals(
			reported.length,
			1,
			"the job's boundary should not log a panic the schema already logged",
		);

		assert(
			invariantInfo(reported[0]).isSome(),
			"the logged payload should be the refinement's invariant panic",
		);

		// Then: the request's job ended Panicked, and on-call was paged with it
		// #189 leaves the variant's name open, so the kind is read as a string.
		const ended: string = enumCore.unionKinds(report.outcomes.handle);

		assertEquals(
			ended,
			"Panicked",
			"a panic in the job body should end the job Panicked",
		);

		assertEquals(
			service.pages,
			[report.outcomes.handle],
			"the always() notify job should page once, with the panicked job's end",
		);
	},
});

Deno.test("panicking requests open the breaker, later ones get the stand-in, and a trial past the cooldown closes it", async () => {
	// Given: the app's one recording panic hook, and a fake clock
	/** Failures in a row that open the breaker. */
	const TRIP_AFTER = 3;

	/** How long the breaker stays open before a trial, in milliseconds. */
	const COOLDOWN_MS = 1_000;

	const { panics, reported } = recordingPanicRuntime();
	const { clock, advance } = fakeClock();

	// Given: the quote service
	const service = quoteService({
		panics,
		clock,
		tripAfter: TRIP_AFTER,
		cooldownMs: COOLDOWN_MS,
	});

	// When: as many requests for the item quoted in CHF as trip the breaker run
	const failing: JobEnd<unknown>[] = [];
	for (let request = 0; request < TRIP_AFTER; request++) {
		const report = (
			await runJobs({ jobs: service.jobs, meta: { sku: GADGET } })
		).unwrap();
		failing.push(report.outcomes.handle);
	}

	// Then: the hook logged one invariant panic per request
	assertEquals(
		reported.length,
		TRIP_AFTER,
		"the hook should log each request's panic once",
	);

	assert(
		reported.every((payload) => invariantInfo(payload).isSome()),
		"every logged payload should be the refinement's invariant panic",
	);

	// Then: each request's job failed with its own panic, and on-call heard each
	// Pinned: Failed, not Panicked, until #189.
	assertEquals(
		failing,
		reported.map((payload) => Failed(payload)),
		"today each request's job should end Failed with its own logged panic",
	);

	assertEquals(
		service.pages,
		failing,
		"the always() notify job should page on-call once per failed request",
	);

	// Then: the panics opened the breaker (breaker decision 5)
	assertEquals(
		service.breaker.state(),
		Open(clock()),
		"the panic that meets the threshold should open the breaker",
	);

	// When: a request for a healthy item runs while the breaker is open
	const whileOpen = (
		await runJobs({ jobs: service.jobs, meta: { sku: WIDGET } })
	).unwrap();

	// Then: it gets the stand-in, without reaching the pricing service
	assertEquals(
		whileOpen.outcomes.handle,
		Succeeded(PRICE_UNAVAILABLE),
		"a request while the breaker is open should get the stand-in",
	);

	assertEquals(
		service.fetched,
		Array.from({ length: TRIP_AFTER }, () => GADGET),
		"a turned-away request should never reach the pricing service",
	);

	// When: the cooldown passes, and a request for the healthy item runs
	advance(COOLDOWN_MS);
	const trial = (
		await runJobs({ jobs: service.jobs, meta: { sku: WIDGET } })
	).unwrap();

	// Then: it runs as the trial and gets the live quote
	assertEquals(
		trial.outcomes.handle,
		Succeeded(PRICE_LIST.get(WIDGET)),
		"the trial past the cooldown should get the live quote",
	);

	assertEquals(
		service.fetched.at(-1),
		WIDGET,
		"the trial should reach the pricing service",
	);

	// Then: the trial's success closed the breaker
	assert(
		service.breaker.isClosed(),
		"the trial's success should close the breaker",
	);

	assertEquals(
		reported.length,
		TRIP_AFTER,
		"the stand-in and the trial should log nothing more",
	);
});
