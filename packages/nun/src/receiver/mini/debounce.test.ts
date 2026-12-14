import { unionKinds } from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import type { Sender } from "@/src/sender/mini/sender.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap } from "@/src/signal/mini/unwrap.ts";
import { channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { debounce } from "./debounce.ts";
import { failFast } from "./fail-fast.ts";
import { map } from "./transform.ts";

/** A debounced channel on virtual time, and what its subscriber heard, stamped with the time. */
function debounced(): {
	readonly scheduler: VirtualScheduler;
	readonly sender: Sender<string>;
	readonly output: Receiver<string>;
	readonly heard: string[];
	readonly at: (time: number, work: () => void) => void;
} {
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const output = debounce(receiver, { delay: 40, scheduler });
	const heard: string[] = [];
	subscribe(output, (signal) => {
		const what = isNext(signal) ? unwrap(signal) : unionKinds(signal);
		heard.push(`${what}@${scheduler.now()}`);
	});
	return {
		scheduler,
		sender,
		output,
		heard,
		at: (time, work) => void scheduler.schedule({ work, delay: time }),
	};
}

Deno.test("debounce passes the last value of each burst once the source is quiet", () => {
	// Given: two bursts of keystrokes
	const { scheduler, sender, heard, at } = debounced();
	at(0, () => void sender.send("r"));
	at(10, () => void sender.send("re"));
	at(30, () => void sender.send("rea"));
	at(200, () => void sender.send("react"));

	// When: the timeline plays
	scheduler.run();

	// Then: each burst's last value passed, delay after it
	assertEquals(
		heard,
		["rea@70", "react@240"],
		"only each burst's last value should pass, its delay after it",
	);
});

Deno.test("Done and Closed flush a waiting value before the end", () => {
	// Given: a value still waiting when the sender closes
	const { scheduler, sender, heard, at } = debounced();
	at(0, () => void sender.send("waiting"));
	at(10, () => sender.close());

	// When: the timeline plays
	scheduler.run();

	// Then: the value passed at once, then the end
	assertEquals(
		heard,
		["waiting@10", "Ended@10"],
		"the waiting value should pass before the end, at once",
	);
});

Deno.test("an Err end drops a waiting value", () => {
	// Given: a debounce over a fail-fast view, with a value still waiting when an Err arrives
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<Result<string, string>>({
		panics: definePanicRuntime(),
	});
	const heard: string[] = [];
	subscribe(
		debounce(failFast(receiver), { delay: 40, scheduler }),
		(signal) => {
			heard.push(`${unionKinds(signal)}@${scheduler.now()}`);
		},
	);
	scheduler.schedule({ work: () => void sender.send(Ok("lost")), delay: 0 });
	scheduler.schedule({
		work: () => void sender.send(Err("offline")),
		delay: 10,
	});

	// When: the timeline plays
	scheduler.run();

	// Then: only the failure passed, at once
	assertEquals(heard, ["Ended@10"], "a failure should pass through at once");
});

Deno.test("closing the debounced receiver cancels its wait", () => {
	// Given: a value waiting on a debounced receiver
	const { scheduler, sender, output, heard, at } = debounced();
	at(0, () => void sender.send("waiting"));
	at(10, () => close(output));

	// When: the timeline plays
	scheduler.run();

	// Then: the subscriber heard only the end, and nothing fired later
	assertEquals(
		heard,
		["Ended@10"],
		"closing should pass through and cancel the pending value",
	);

	assertEquals(scheduler.now(), 10, "the clock should stop at the close");
});

Deno.test("Panicked drops a waiting value", () => {
	// Given: a debounce over a mapping that throws on "boom"
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<string>({ panics });
	const buggy = map(receiver, (text) => {
		if (text === "boom") throw "bad mapping";
		return text;
	});
	const heard: string[] = [];
	subscribe(debounce(buggy, { delay: 40, scheduler }), (signal) => {
		heard.push(`${unionKinds(signal)}@${scheduler.now()}`);
	});

	// When: a value waits, then the bug fires
	scheduler.schedule({ work: () => void sender.send("lost"), delay: 0 });
	scheduler.schedule({ work: () => void sender.send("boom"), delay: 10 });
	scheduler.run();

	// Then: only the panic passed, at once
	assertEquals(heard, ["Ended@10"], "a panic should pass through at once");
});

Deno.test("closing the debounced receiver cancels its timer, leaving nothing pending", () => {
	/** How long the debounce waits for quiet, so when its flush is due. */
	const DELAY = 40;

	// Given: a value waiting on a debounced receiver, its flush due DELAY from now
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const output = debounce(receiver, { delay: DELAY, scheduler });
	subscribe(output, () => {});
	sender.send("waiting");
	const before = scheduler.pending();

	// When: the debounced receiver closes
	close(output);

	// Then: its timer was pending, and now nothing is
	assertEquals(before, [DELAY], "the flush should be pending until the close");

	assertEquals(
		scheduler.pending(),
		[],
		"closing should cancel the debounce's timer",
	);
});
