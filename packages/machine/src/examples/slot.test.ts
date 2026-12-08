/**
 * Example client: an `Option` handle (#98). `Option<T>` is an immutable,
 * covariant value; a `Slot<T>` machine is the invariant handle that replaces
 * it, the role `&mut Option<T>` plays in Rust. Enum's own `OptionSlot`
 * (`@sekhmet/enum/option-slot`) is that handle with no machine around it.
 */

import { Enum, type Split } from "@sekhmet/enum/core";
import * as enumMini from "@sekhmet/enum/core/mini";
import {
	None,
	type Option,
	type OptionVariants,
	Some,
} from "@sekhmet/enum/option";
import * as optionMini from "@sekhmet/enum/option/mini";
import { Ok, type Result } from "@sekhmet/enum/result";
import { definePanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import type { Vow } from "@sekhmet/vow";
import { assert, assertEquals } from "@std/assert";
import {
	type Arrival,
	type Machine,
	type MachineWithWriter,
	machineWithWriter,
	type Rejection,
	type Spec,
	type StateKind,
	type Transition,
	type Writer,
} from "@/mod.ts";

type Slot<T> = Spec<OptionVariants<T>, Split<{ insert: [value: T]; take: [] }>>;

function fill<T>({ event }: Arrival<Slot<T>, StateKind<Slot<T>>, "insert">) {
	return Ok(Some(enumMini.union(event)));
}

function empty<T>(_: Arrival<Slot<T>, StateKind<Slot<T>>, "take">) {
	return Ok(None<T>());
}

function slot<T>(initial: Option<T>): MachineWithWriter<Slot<T>> {
	return machineWithWriter<Slot<T>>({
		initial,
		table: {
			Some: { insert: fill, take: empty },
			None: { insert: fill, take: empty },
		},
		panics: definePanicRuntime(),
	});
}

/** A slot's handlers are synchronous, so each send settles at once. */
function now<T>(
	sending: Vow<Outcome<Result<Transition<Slot<T>>, Rejection<Slot<T>>>>>,
): Transition<Slot<T>> {
	const settled = sending.value();

	assert(settled.isSome(), "a slot's sends settle synchronously");
	return settled.unwrap().unwrap().unwrap();
}

/** Puts `value` in the slot, returning what it held. */
function insert<T>({
	into,
	value: inserted,
}: {
	readonly into: Writer<Slot<T>>;
	readonly value: T;
}): optionMini.Option<T> {
	return now(into.send(new Enum("insert", inserted))).from;
}

/** Empties the slot, returning what it held. */
function take<T>(from: Writer<Slot<T>>): optionMini.Option<T> {
	return now(from.send(new Enum("take"))).from;
}

Deno.test("a slot inserts and takes, returning what it held", () => {
	// Given: an empty slot of names
	/** The name put in the slot. */
	const NAME = "ada";

	const { machine: names, writer } = slot<string>(None());

	// When: a name is inserted, then taken
	const before = insert({ into: writer, value: NAME });
	const taken = take(writer);

	// Then: each returned what the slot held, and it is empty again
	assert(
		optionMini.isNone(before),
		"inserting into an empty slot should return None",
	);

	assertEquals(
		taken,
		Some(NAME),
		"taking should return the name the slot held",
	);

	assert(
		optionMini.isNone(names.state()),
		"a taken slot should be empty again",
	);
});

Deno.test("a slot's snapshot is an Option, and its narrowing never goes stale", () => {
	// Given: a slot holding a name, and its snapshot narrowed to Some
	/** The name the slot holds. */
	const NAME = "ada";

	const { machine: names, writer } = slot(Some(NAME));
	const snapshot: optionMini.Option<string> = names.state();

	assert(optionMini.isSome(snapshot), "a filled slot's snapshot is Some");

	// When: the slot is taken through a helper
	take(writer);

	// Then: the snapshot still holds the name it was narrowed to (#98's second hole)
	assertEquals(
		enumMini.union(snapshot).toUpperCase(),
		"ADA",
		"the old, narrowed snapshot should still hold its name",
	);

	assert(optionMini.isNone(names.state()), "the taken slot should be empty");
});

Deno.test("a slot's writer cannot be widened, so it cannot write the wider type", () => {
	// Given: a slot of names
	const { machine: names, writer } = slot<string>(None());

	// When / Then: widening the writer is rejected (#98's first hole)
	// @ts-expect-error a Writer<Slot<unknown>> could insert a number
	const widened: Writer<Slot<unknown>> = writer;

	// Then: widening the machine is fine, since it only reads
	const wideMachine: Machine<Slot<unknown>> = names;

	// Then: widening the snapshot, a value nobody can write, is fine
	const view: optionMini.Option<unknown> = names.state();

	assert(
		optionMini.isNone(view),
		"the widened snapshot should still read the empty slot",
	);
	void [widened, wideMachine];
});
