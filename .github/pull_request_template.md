## Summary

<!-- Describe what this PR changes and why. -->

## Branch & Commit Checklist

- [ ] PR title follows **Conventional Commits** (`feat|fix|chore|refactor|docs|test|style|perf|ci|build(scope): description`)
- [ ] Base branch is `dev` for `feature/*`, `fix/*`, `chore/*`, `refactor/*`, `docs/*` (or `main` only for `dev` / `hotfix/*`)
- [ ] Merge method matches target branch (**Squash and merge** into `dev`; **Create a merge commit** into `main`)
- [ ] If this is a `hotfix/*` into `main`, follow-up back-merge into `dev` is planned/opened

## Verification

- [ ] `npm run lint` passed
- [ ] `npm run typecheck` passed
- [ ] `node --test tests/*.test.mjs` passed
- [ ] `npm run build` passed
