---
type: feat!
packages:
  - "@sekhmet/issue"
---

Main Recovery's andThen takes the step's error where the receiver can't fail, so a step that can fail may follow a succeed, and when infers what it repairs from the recovery and the test together; andThen rejects a union of recoveries that fail with unrelated errors, and when one that repairs unrelated inputs; a generic step passed by name to a recovery that can't fail now infers its error parameter's constraint or default, or unknown, so call it; Recovery is declared in T; a subclass overriding one repeats its signature; a step whose one vow holds a main Ok and a mini Err needs its return type annotated; ReturnType of either method sees unknown, and a Pick of one, or a method pulled off its recovery, can't be called; a union of recoveries whose one arm's error fits the other's takes the wider; in code generic over E | NotFound, after one step that has only one part of the error and one that has only the other, a step that leaves it open needs an annotation on what it returns; a generic step passed by name to a generic recovery, andThen(parse), doesn't fit a result annotated with its error (write (r) => parse(r)); after a step that has one part, an instanceof doesn't narrow the error; and on TypeScript 5.8 and older andThen rejects a fresh literal, tuple or tagged object (name its type)
