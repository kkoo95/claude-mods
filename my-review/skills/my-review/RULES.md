# House rules

Jordan's review rules that the repo docs do not already state. Each one is checked only when the change touches the matching kind of file. A finding quotes the rule and the `file:line` that breaks it.

Anything written in the repo docs (`CLAUDE.md`, tribe `CLAUDE.md`, `docs/frontend.md`, `docs/backend.md`) is left to the CI review: do not restate it here or report it from this file.

## Every PR

- `describe` / `it` names and comments describe behaviour, with no story or PR number.
- A spec using `provideMockStore` must not assert state derived from a subscription right after a `dispatch`: MockStore runs no reducer. It drives selectors with `overrideSelector` + `refreshState`.
- A refactor of non-trivial code comes with characterization tests that pass on the base branch and on the tip, kept apart from the tests of the intended change.
- A shared utility class (`.ap-bold`, …) is never overridden in component styles, even scoped. The element gets its own semantic class.
- Authorization logic lives in the matching `PermissionAdvisor`, never as an inline gate in the service being protected. `@RequiresPermission` annotations on a service interface stay where they are.
- Adjacent pieces of code doing the same operation on the same data go through the same API, the one the surrounding code already uses. On someone else's PR this is a suggestion, never blocking.
- A function takes a possibly absent value and answers for that case itself, rather than each caller guarding before the call, when the answer for absent is the same as the `else` branch. When the caller uses the value afterwards, the function is a type guard (`x is Subtype`, never the base type). On someone else's PR this is a suggestion, never blocking.
- Per-case logic over a closed set of values (an enum, a union of literals, a sealed type) is an exhaustive `switch` listing every case, empty cases included, with the exhaustiveness check as default, rather than an `if` chain, a `Set`, a lookup with a fallback or an accumulator collected across a loop. The compiler then flags every place a new value must be handled. On someone else's PR this is a question, never blocking, unless a value already reaches a wrong branch: that is a `behaviour` finding.

## My PRs only

Personal preferences. Skip this section entirely when the PR belongs to someone else.

- A stated invariant is relied upon: defensive checks and dedup it makes useless are removed.
- In code already on classic NgRx (`@ngrx/store` + effects), a component triggers an HTTP side effect by dispatching an action handled by an effect, and the route registers that effect (an unregistered effect is a silent no-op). Does not apply to signal-store code.
