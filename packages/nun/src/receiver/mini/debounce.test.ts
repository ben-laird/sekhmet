import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@/src/scheduler/scheduler.ts";
import type { Sender } from "@/src/sender/sender.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { channel } from "./channel.ts";
import { close, type Receiver, subscribe } from "./core.ts";
import { debounce } from "./debounce.ts";
import { map } from "./transform.ts";

/** A debounced channel on virtual time, and what its subscriber heard, stamped with the time. */
function debounced(): {
	readonly scheduler: VirtualScheduler;
	readonly sender: Sender<string, string>;
	readonly output: Receiver<string, string>;
	readonly heard: string[];
	readonly at: (time: number, work: () => void) => void;
} {
	const scheduler = new VirtualScheduler();
	const { sender, receiver } = channel<string, string>({
		panics: definePanicRuntime(),
	});
	const output = debounce(receiver, { delay: 40, scheduler });
	const heard: string[] = [];
	subscribe(output, (signal: Signal<string, string>) => {
		const what = match(signal)({
			Next: (value) => value,
			Done: () => "done",
			Failed: (error) => `failed ${String(error)}`,
			Closed: ({ by }) => `closed by ${by}`,
			Panicked: (payload) => `panicked ${String(payload)}`,
		});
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

Deno.test("Done and Closed flush a waiting value before the terminal", () => {
	// Given: a value still waiting when the sender closes
	const { scheduler, sender, heard, at } = debounced();
	at(0, () => void sender.send("waiting"));
	at(10, () => sender.close());

	// When: the timeline plays
	scheduler.run();

	// Then: the value passed at once, then the terminal
	assertEquals(
		heard,
		["waiting@10", "closed by sender@10"],
		"the waiting value should pass before Closed, at once",
	);
});

Deno.test("Failed drops a waiting value", () => {
	// Given: a value still waiting when the producer fails
	const { scheduler, sender, heard, at } = debounced();
	at(0, () => void sender.send("lost"));
	at(10, () => void sender.fail("offline"));

	// When: the timeline plays
	scheduler.run();

	// Then: only the failure passed
	assertEquals(
		heard,
		["failed offline@10"],
		"a failure should pass through at once",
	);
});

Deno.test("closing the debounced receiver cancels its wait", () => {
	// Given: a value waiting on a debounced receiver
	const { scheduler, sender, output, heard, at } = debounced();
	at(0, () => void sender.send("waiting"));
	at(10, () => close(output));

	// When: the timeline plays
	scheduler.run();

	// Then: the subscriber heard only the close, and nothing fired later
	assertEquals(
		heard,
		["closed by receiver@10"],
		"closing should pass through and cancel the pending value",
	);

	assertEquals(scheduler.now(), 10, "the clock should stop at the close");
});

Deno.test("Panicked drops a waiting value, like a failure", () => {
	// Given: a debounce over a mapping that throws on "boom"
	const scheduler = new VirtualScheduler();
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<string, string>({ panics });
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
	assertEquals(heard, ["Panicked@10"], "a panic should pass through at once");
});
