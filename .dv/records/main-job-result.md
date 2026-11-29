---
type: feat!
packages:
  - "@sekhmet/job"
---

Job now hands out main values, so they chain: runJobs resolves to a main Result and planJobs returns one (from @sekhmet/enum/result), as in (await runJobs({ jobs, meta })).unwrap() or planJobs({ jobs }).map(({ jobs }) => [...jobs.keys()]). A main Result subclasses the mini one, so it still passes wherever a mini Result is expected. Code that compares these results with mini Ok or Err (assertEquals checks the class) must use the main constructors instead (#109)
