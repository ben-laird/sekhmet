---
type: feat!
packages:
  - "@sekhmet/panic"
---

Main Outcome's and, andThen, or, orElse and recover take their step's value, error or payload where the receiver's is never, so Ok(1).andThen(() => Err("bad")) and the arms of a conditional type-check, and keep the receiver's everywhere else. unwrapOr and unwrapOrElse are unchanged. These calls stop compiling: any step on a union of Outcomes whose arms disagree on a type it shares, even one that throws or names its own type (annotate the receiver); in code generic over T | null, E | NotFound or P | Crash, a step that leaves that type open, such as Ok(1), after one step that has only one part of the union and one that has only the other (annotate what it returns), and a result annotated with the receiver's types after a generic step passed by name, andThen(parse) (write (t) => parse(t)); a method of a Pick of an Outcome, or one pulled off its receiver; a subclass's override without the whole signature; and, on TypeScript 5.8 and older, a fresh literal, tuple or tagged object (write Ok<"on" | "off">("off")). These change type: a generic step passed by name fills an open type with unknown, or its constraint, where it gave never (write (n) => parse(n)), and a union of Outcomes whose one arm fits the other takes the wider
