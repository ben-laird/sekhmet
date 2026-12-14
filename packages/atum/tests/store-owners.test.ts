/**
 * A store's fields are signals underneath, so what holds for signals holds
 * for them: an effect that owns another runs first when one update changes
 * what both read, and its re-run disposes the child before the child can
 * run on the update that replaces it; and an eager memo over a field
 * computes for that field's changes, and no other's.
 *
 * Exercises `@sekhmet/atum`'s `store`, `realm`, `eagerMemo`, `effect` and
 * `root`.
 */

import {
	eagerMemo,
	effect,
	type Realm,
	realm,
	root,
	type StorePair,
	store,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** Who is logged in, and whether anyone is. */
interface Session {
	readonly name: string;
	readonly loggedIn: boolean;
}

/** The name logged in at the start. */
const ADA = "Ada";

/** The name a logout leaves: none. */
const NOBODY = "";

/** A realm, and a store holding Ada's session. */
function sessionWorld(): {
	readonly world: Realm;
	readonly session: StorePair<Session>;
} {
	const world = realm({ panics: definePanicRuntime() });
	const session = store<Session>({
		realm: world,
		label: "session",
		initial: { name: ADA, loggedIn: true },
	});
	return { world, session };
}

Deno.test("one update that logs out never greets the cleared name", () => {
	// Given: a header reading the name first, and a greeting its session effect owns
	const { world, session } = sessionWorld();
	const headers: string[] = [];
	const greetings: string[] = [];
	root({
		realm: world,
		run: () => {
			// Read first, so the name's cell is written (and heard) before the login's
			effect({
				realm: world,
				run: () => void headers.push(session.reader.get().name),
			});
			effect({
				realm: world,
				run: () => {
					if (!session.reader.get().loggedIn) return;
					effect({
						realm: world,
						run: () => {
							greetings.push(`Hi, ${session.reader.get().name}`);
						},
					});
				},
			});
		},
	});

	// When: one update clears the name and the login
	session.writer.update((draft) => {
		draft.name = NOBODY;
		draft.loggedIn = false;
	});

	// Then: the header saw the change, and the greeting was disposed before it ran
	assertEquals(
		headers,
		[ADA, NOBODY],
		"the header should run once for the update",
	);

	assertEquals(
		greetings,
		[`Hi, ${ADA}`],
		"the greeting should never run for a name its owner is logging out",
	);
});

Deno.test("an eager memo over a store field computes per change of that field only", () => {
	// Given: an eager memo of the name's initial, kept warm by a root, read by no one
	const { world, session } = sessionWorld();
	const initials: string[] = [];
	const { value: initial } = root({
		realm: world,
		run: () => {
			return eagerMemo({
				realm: world,
				compute: () => {
					const letter = session.reader.get().name.charAt(0);
					initials.push(letter);
					return letter;
				},
			});
		},
	});

	// When: the login changes, then the name
	session.writer.update((draft) => {
		draft.loggedIn = false;
	});
	session.writer.update((draft) => {
		draft.name = "Grace";
	});

	// Then: it computed at creation and for the name, never for the login
	assertEquals(initials, ["A", "G"], "only the field it read should rerun it");

	assertEquals(initial.peek(), "G", "a read should find it warm");
});
