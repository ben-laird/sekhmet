/**
 * Example client: a `Latch` handle (#98). `Latch<A, I>` is an immutable,
 * covariant value; a `Switch<A, I>` machine is the invariant handle that flips
 * it. Enum's own `LatchSlot` (`@sekhmet/enum/latch-slot`) is that handle with
 * no machine around it.
 */

import { Enum, type Split } from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import {
	Active,
	Inactive,
	type Latch,
	type LatchVariants,
} from "@sekhmet/enum/latch";
import * as latchMini from "@sekhmet/enum/latch/mini";
import { Ok } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";
import {
	type Arrival,
	type Machine,
	type MachineWithWriter,
	machineWithWriter,
	type Spec,
	type StateKind,
	type Writer,
} from "@/mod.ts";

type Switch<A, I> = Spec<
	LatchVariants<A, I>,
	Split<{ activate: [value: A]; deactivate: [value: I] }>
>;

type Flip<A, I, J extends "activate" | "deactivate"> = Arrival<
	Switch<A, I>,
	StateKind<Switch<A, I>>,
	J
>;

function switchOf<A, I>(initial: Latch<A, I>): MachineWithWriter<Switch<A, I>> {
	const activate = ({ event }: Flip<A, I, "activate">) => {
		return Ok(Active<A, I>(enumMini.union(event)));
	};
	const deactivate = ({ event }: Flip<A, I, "deactivate">) => {
		return Ok(Inactive<A, I>(enumMini.union(event)));
	};

	return machineWithWriter<Switch<A, I>>({
		initial,
		table: {
			Active: { activate, deactivate },
			Inactive: { activate, deactivate },
		},
		panics: definePanicRuntime(),
	});
}

Deno.test("a switch flips between its two states", () => {
	// Given: an active switch holding a port
	/** Why the switch is deactivated. */
	const REASON = "stopped";

	const { machine: server, writer } = switchOf<number, string>(Active(8080));

	// When: it is deactivated with a reason
	writer.send(new Enum("deactivate", REASON));

	// Then: its snapshot is an inactive latch holding the reason
	const latch: latchMini.Latch<number, string> = server.state();

	assert(
		latchMini.isInactive(latch),
		"a deactivated switch should hold an inactive latch",
	);

	assertEquals(
		enumMini.union(latch),
		REASON,
		"the inactive latch should hold the reason it was deactivated with",
	);
});

Deno.test("a switch's writer cannot be widened, so it cannot write the wrong type", () => {
	// Given: a switch of a port and a reason
	const { machine: server, writer } = switchOf<number, string>(Active(42));

	// When / Then: #98's first hole, widening the writer, is rejected
	// @ts-expect-error a Switch<number, unknown> could deactivate with 7
	const widened: Writer<Switch<number, unknown>> = writer;

	// Then: widening the machine is fine, since it only reads
	const wideMachine: Machine<Switch<number, unknown>> = server;
	void [widened, wideMachine];
});

Deno.test("a narrowed snapshot never goes stale", () => {
	// Given: an active switch, its snapshot narrowed, and a helper that stops it
	/** The port the switch is active with. */
	const PORT = 42;

	const { machine: server, writer } = switchOf<number, string>(Active(PORT));
	const stop = (to: Writer<Switch<number, string>>): void => {
		to.send(new Enum("deactivate", "stopped"));
	};
	const latch = server.state();

	assert(latchMini.isActive(latch), "the switch should start active");

	// When: the helper stops the switch
	stop(writer);

	// Then: #98's second hole is closed: the snapshot still holds its number
	const port: number = enumMini.union(latch);

	assertEquals(
		port,
		PORT,
		"the old, narrowed snapshot should still hold its port",
	);

	assert(
		latchMini.isInactive(server.state()),
		"the stopped switch should hold an inactive latch",
	);
});
