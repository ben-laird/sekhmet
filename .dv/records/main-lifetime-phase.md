---
type: feat!
packages:
  - "@sekhmet/lifetime"
---

Every end report is now a main Result (from @sekhmet/enum/result), so it chains: the one ended dispatches and end returns, Ended's in phase(), and the one AfterEnd's vow settles in a Registration, as in (await lifetime.end("done").wait()).isOk(). EndReport is now an alias over the main Result, exported from @sekhmet/lifetime/phase (and its mini) as well as the root, since it names the payload Ended holds. Phase and Registration are main enums generated from mini ones, with new export paths: @sekhmet/lifetime/phase and @sekhmet/lifetime/registration (the main enums, also at the root), and @sekhmet/lifetime/phase/mini and @sekhmet/lifetime/registration/mini (the tree-shakable mini enums, with ./phase/mini/phase and ./registration/mini/registration). A main value subclasses the mini one, so it still passes wherever a mini Result, Vow, Phase or Registration is expected. Code that compares a report with a mini Ok or Err (assertEquals checks the class) must use the main constructors instead (#109)
