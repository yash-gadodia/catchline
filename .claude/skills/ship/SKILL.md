---
name: ship
description: Verify, commit, land on `catchline` by PR (or push a release branch to `private`), and watch CI. Use when the user says "ship it", "push it", or wants their changes saved to GitHub.
---

# Ship

Land the current changes. Never push red code, never push or commit to `main` (that is Parallax).

1. **Gate green** (show the output, don't infer): `npm run qa` (typecheck, check-all, jest, cv and worker pytest, deno test, `expo export -p ios`). Add `supabase test db` on the Mini if SQL/migrations changed. If anything fails, **stop and fix it** — tell the user plainly what's broken.
2. **Commit** only your own paths (`git commit -- <paths>`), Conventional Commits, imperative subject ≤72 chars, with the co-author trailer from `.claude/rules/git.md`.
3. **Push**:
   - Public line: push your branch to `origin`, open a PR against `catchline`, merge (squash) once CI passes.
   - Release line (`release/4.0.x-learn`, carries the Learn footage): `git push private <branch>` only. Never push it to `origin`, never merge it into `catchline`. CI does not run there; `scripts/store-build.sh` is its gate.
   - Never `--force`, never `--no-verify`, never `main`.
4. **Watch the CI run** (public line): `gh pr checks <number> --watch`. Red → fix forward with a new commit and watch again. "Job was not started ... billing issue" is the GitHub account lock, not your code: say so.
5. **Report** in one line: short hash + what shipped + gate and CI result (e.g. "shipped `a722728` — capture iCloud import, qa green, CI green run 123").
