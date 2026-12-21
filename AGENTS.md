# Agent Guidelines & Project Rules

## Repository & Commit Rules

1. **Auto-Push After Every Change**:
   - After making any code or documentation changes within this repository, commit and push them to GitHub immediately.

2. **Commit Message Format (Conventional Commits)**:
   - **Subject line (line 1):** `<type>: <short summary>` (or `<type>(<scope>): <short summary>`).
   - **Allowed types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
   - **Subject length:** Maximum **50 characters**, imperative mood, simple, generalized, no trailing period.
   - **Blank line (line 2):** Always separate the subject from the body.
   - **Body (line 3+, flexible length, no line cap):** Use the standard engineering commit format scaled to the change:
     - Start with a concise context paragraph explaining **why** the change was made.
     - Add clear bullet points describing **what changed** or **what got fixed** (and mention key files touched when helpful).
     - Wrap prose around 72 characters per line for readable GitHub and `git log` display.
     - Include optional footers (`Verified:`, `Breaking change:`, `Fixes #`) when relevant.

3. **Separate Commits**:
   - Do not combine unrelated changes into a single commit. Commit each logical change separately.

4. **Forbidden Term in Commit Messages**:
   - NEVER use the phrase or term `"word"` (or `"Word"`, `"WORD"`) anywhere in the commit subject or body when pushing to GitHub.

5. **Git Hooks**:
   - Enable tracked hooks once per clone with: `git config core.hooksPath .githooks`
