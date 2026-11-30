/**
 * Example client: a `Latch` handle (#98). `Latch<A, I>` stays a covariant
 * value; a `Switch<A, I>` machine is the invariant handle that flips it, so
 * the two holes #98 found in the in-place mutators are closed.
 */

import { Enum, type Split, union } from "@sekhmet/enum/core/mini";
import {
	Active,
	Inactive,
	isActive,
	isInactive,
	type Latch,
	type LatchVariants,
} from "@sekhmet/enum/latch/mini";
import { Ok } from "@sekhmet/enum/result/mini";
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
		return Ok(Active<A, I>(union(event)));
	};
	const deactivate = ({ event }: Flip<A, I, "deactivate">) => {
		return Ok(Inactive<A, I>(union(event)));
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
	const { machine: server, writer } = switchOf<number, string>(Active(8080));

	// When: it is deactivated with a reason
	writer.send(new Enum("deactivate", "stopped"));

	// Then: its snapshot is an inactive latch holding the reason
	const latch: Latch<number, string> = server.state();

	assert(isInactive(latch));

	assertEquals(union(latch), "stopped");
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
	const { machine: server, writer } = switchOf<number, string>(Active(42));
	const stop = (to: Writer<Switch<number, string>>): void => {
		to.send(new Enum("deactivate", "stopped"));
	};
	const latch = server.state();

	assert(isActive(latch));

	// When: the helper stops the switch
	stop(writer);

	// Then: #98's second hole is closed: the snapshot still holds its number
	const port: number = union(latch);

	assertEquals(port, 42);

	assert(isInactive(server.state()));
});
