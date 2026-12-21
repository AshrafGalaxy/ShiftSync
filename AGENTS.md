# Agent Guidelines & Project Rules

## Repository & Commit Rules

1. **Auto-Push After Every Change**:
   - After making any code or documentation changes within this repository, commit and push them to GitHub immediately.

2. **Commit Message Format (Conventional Commits)**:
   - Use standard format: `<type>: <short summary>` (or `<type>(<scope>): <short summary>`).
   - Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
   - Maximum length: **50 characters** (subject line).
   - Keep the summary simple, generalized, short, and understandable.

3. **Separate Commits**:
   - Do not combine unrelated changes into a single commit. Commit each logical change separately.

4. **Forbidden Term in Commit Messages**:
   - NEVER use the phrase or term `"word"` (or `"Word"`, `"WORD"`) in any commit message when pushing to GitHub.

5. **Git Hooks**:
   - Enable tracked hooks once per clone with: `git config core.hooksPath .githooks`
