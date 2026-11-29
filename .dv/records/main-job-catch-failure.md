---
type: feat!
packages:
  - "@sekhmet/job"
---

The main JobEnd's catchFailure (from @sekhmet/job/end) now holds a main Result (from @sekhmet/enum/result) in its Succeeded, instead of a mini one, so the caught outcome reads with methods: caught.value().unwrap().isErr(). Failed stays eliminated from its type. Only the Result catchFailure builds changes; the job's own value inside it is untouched. A main Result subclasses the mini one, so the @sekhmet/enum/result/mini functions still accept it. Code that compares it with mini Ok or Err (assertEquals checks the class) must use the main constructors instead. The mini catchFailure from @sekhmet/job/end/mini is unchanged (#109)
