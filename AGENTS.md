## Checks

- Before every commit, run `npm run check` and `npm test`.
- Type-check baseline: 3 errors. The count may never rise; lower this number whenever it falls.
- The starting baseline was 297 errors before declaring browser and station globals or annotating the game scripts.
- Every test must pass.
- Never silence the checker with `@ts-ignore`, `@ts-nocheck` or a bare `any`. If a type truly can't be expressed, use `@ts-expect-error` with a one-line reason.
- Keep type-only changes and behavior changes in separate commits.

## Commits

- One system per commit where practical. The message names every system the commit changes.
