---
type: feat!
packages:
  - "@sekhmet/job"
---

Job's panics now carry an @sekhmet/issue issue as the cause. Every expect… and unwrap… of JobEnd, JobEvent and GraphError goes through enum's assertIsolated, so a failed unwrap throws Panic (enum/UnexpectedVariant), with the same message as before and, as its cause, an issue whose value is { expected, actual, cause }: the kind required, the enum, and the payload of the variant found (it used to be the enum itself). The misuse panics are raised from issues too, coded job/NonPlainPlan, job/UndeclaredGuardRead, job/StepAfterFinish, job/CleanupAfterDispose and job/NotDisposable. Each panic is named after its code, so Panic (NonPlainPlan) is now Panic (job/NonPlainPlan), and so on; the panic's message is unchanged, the issue's message is fixed wording, and the issue's value is the record that used to be the cause (NonPlainPlanCause, UndeclaredGuardReadCause, JobMisuseCause, CleanupMisuseCause). Code that read error.cause reads the issue's value instead (readIssue from @sekhmet/issue/issue). The package now depends on @sekhmet/issue (#164)
