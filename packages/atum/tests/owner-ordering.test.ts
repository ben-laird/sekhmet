/**
 * Owners run before the effects they own. A greeting effect is made inside
 * a session effect's run, only while someone is logged in, and greets them
 * by name. Logging out clears the name and the login together: the session
 * effect's re-run disposes the greeting, so the greeting must never run for
 * the cleared name, a half-updated pair (logged out, still greeted). The
 * flush makes sure of it: before an effect runs, every effect that owns it
 * and is queued runs first, top-down, whether it was queued in the same pass
 * or marked by an effect earlier in that pass.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `effect`, `root` and
 * `batch`.
 */

import {
	batch,
	effect,
	type Realm,
	realm,
	root,
	type SignalPair,
	signal,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** The name logged in at the start. */
const ADA = "Ada";

/** The name a logout leaves: none. */
const NOBODY = "";

/** A session: who is logged in, and whether anyone is. */
interface Session {
	readonly name: SignalPair<string>;
	readonly loggedIn: SignalPair<boolean>;
}

/** Starts a session over `world` with Ada logged in. */
function session(world: Realm): Session {
	return {
		name: signal({ realm: world, initial: ADA, label: "name" }),
		loggedIn: signal({ realm: world, initial: true, label: "loggedIn" }),
	};
}

/**
 * Makes the session effect, which owns a greeting effect while someone is
 * logged in: each of its runs makes a new greeting, and disposes the last.
 */
function greetWhileLoggedIn({
	world,
	session: { name, loggedIn },
	greetings,
}: {
	readonly world: Realm;
	readonly session: Session;
	readonly greetings: string[];
}): void {
	effect({
		realm: world,
		run: () => {
			if (!loggedIn.reader.get()) return;
			effect({
				realm: world,
				run: () => void greetings.push(`Hi, ${name.reader.get()}`),
			});
		},
	});
}

Deno.test("a batch that logs out never greets the cleared name", () => {
	// Given: Ada greeted by an effect her session effect owns
	const world = realm({ panics: definePanicRuntime() });
	const ada = session(world);
	const greetings: string[] = [];
	root({
		realm: world,
		run: () => greetWhileLoggedIn({ world, session: ada, greetings }),
	});

	// When: one batch clears the name, then the login
	batch({
		realm: world,
		run: () => {
			ada.name.writer.set(NOBODY);
			ada.loggedIn.writer.set(false);
		},
	});

	// Then: the session effect disposed the greeting before it could run
	assertEquals(
		greetings,
		[`Hi, ${ADA}`],
		"the greeting should never run for a name its owner is logging out",
	);
});

Deno.test("an owner an earlier effect marks still runs before its child", () => {
	// Given: a guard that logs out when the name is cleared, made first
	const world = realm({ panics: definePanicRuntime() });
	const ada = session(world);
	const greetings: string[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					if (ada.name.reader.get() === NOBODY) ada.loggedIn.writer.set(false);
				},
			});
			greetWhileLoggedIn({ world, session: ada, greetings });
		},
	});

	// When: the name alone is cleared, so the guard and the greeting share a pass
	ada.name.writer.set(NOBODY);

	// Then: the guard's write queued the owner, which ran first and disposed the greeting
	assertEquals(
		greetings,
		[`Hi, ${ADA}`],
		"the greeting should not run once its owner is queued to replace it",
	);
});

Deno.test("an owner that keeps its child lets the child run once", () => {
	// Given: Ada greeted by an effect her session effect owns
	const world = realm({ panics: definePanicRuntime() });
	const ada = session(world);
	const greetings: string[] = [];
	root({
		realm: world,
		run: () => greetWhileLoggedIn({ world, session: ada, greetings }),
	});

	// When: only the name changes
	ada.name.writer.set("Grace");

	// Then: the owner didn't change, so the greeting it owns ran once for it
	assertEquals(
		greetings,
		[`Hi, ${ADA}`, "Hi, Grace"],
		"a child whose owner has nothing to redo should run as usual",
	);
});
