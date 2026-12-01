# Git

- **Commit format**: Conventional Commits — `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`, `perf:`. Subject in imperative mood, ≤ 72 chars.
- **Granularity**: small, focused commits. One logical change per commit.
- **When to commit**: only when the user asks. Don't auto-commit after edits.
- **Branching**: one branch and one PR per change against `catchline`; merge once CI passes. `main` is Parallax and is never touched. `release/4.0.x-learn` branches carry the Learn footage: push them only to the `private` remote, never to `origin`, and never merge them into `catchline`.
- **Never**: `--no-verify`, force-push to `main`, or commit secrets (`.env`, `*.pem`, `*.key`, credentials — a hook blocks writes to these).
- **Co-author trailer** (when committing on the user's behalf):
  `Co-Authored-By: Claude <noreply@anthropic.com>`
