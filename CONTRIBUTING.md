# Contributing & Branch Workflow

This repository uses a two-branch promotion model (`dev` -> `main`).

## Branch Roles

- **`main`** *(production)* — Protected. Never commit directly. Only accepts PRs from `dev` or `hotfix/*`.
- **`dev`** *(integration / staging)* — Protected. Default base branch for all regular work. Never commit directly.
- **`feature/<name>`**, **`fix/<name>`**, **`chore/<name>`**, **`refactor/<name>`**, **`docs/<name>`** — Branch from `dev`, open PR into `dev`.
- **`hotfix/<name>`** — Urgent production fixes only. Branch from `main`, open PR into `main`, then **immediately back-merge into `dev`**.

## Merge Strategy

- **Working branches -> `dev`**: **Squash and merge**
- **`dev` -> `main`** *(and `hotfix/*` back-merges into `dev`)*: **Create a merge commit** (do not squash `dev` -> `main`, to preserve shared history and prevent repeated conflicts)
- Delete short-lived branches (`feature/*`, `fix/*`, `hotfix/*`, etc.) after merging.

## Commit & PR Convention

Use **Conventional Commits** for commit messages and PR titles (PRs into `dev` are squash-merged using the PR title):

- **Format:** `<type>(<scope>): <description>` (scope optional; add `!` before `:` for breaking changes)
- **Allowed types:** `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `style`, `perf`, `ci`, `build`
- **Examples:** `feat(auth): add User ID login`, `fix(payments): prevent duplicate billing`, `chore(release): promote dev to main`

## Required Pre-Merge Checks

All PRs targeting `dev` or `main` must pass:

1. **Lint** (`npm run lint` — ESLint + `@shadcn/lint`)
2. **Typecheck** (`npm run typecheck`)
3. **Tests** (`npm test`)
4. **Build** (`npm run build`)

## License

Contributions are accepted under the MIT License.
