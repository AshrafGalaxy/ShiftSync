# Agent Guidelines & Project Rules

## Repository & Commit Rules

1. **Auto-Push After Every Change**:
   - After making any code or documentation changes within this repository, commit and push them to GitHub immediately.

2. **Commit Message Format (Conventional Commits)**:
   - **Subject line (line 1):** `<type>: <short summary>` (or `<type>(<scope>): <short summary>`).
   - **Allowed types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
   - **Subject length:** Maximum **50 characters**, simple, generalized, short, and understandable.
   - **Blank line (line 2):** Always separate the subject from the body.
   - **Body (line 3+):** Required concise details (bullet points recommended, wrapped around 72 characters) explaining what changed and why so expanding the commit on GitHub shows full context.

3. **Separate Commits**:
   - Do not combine unrelated changes into a single commit. Commit each logical change separately.

4. **Forbidden Term in Commit Messages**:
   - NEVER use the phrase or term `"word"` (or `"Word"`, `"WORD"`) anywhere in the commit subject or body when pushing to GitHub.

5. **Git Hooks**:
   - Enable tracked hooks once per clone with: `git config core.hooksPath .githooks`
