# ShiftSync: Constraint-Aware Timetable Generator

<p align="center">
  <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Google_OR--Tools-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Google OR-Tools" />
  <img src="https://img.shields.io/badge/Python_3.11-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
</p>

> Automated, constraint-aware timetable and shift generation powered by Google OR-Tools CP-SAT, FastAPI, and Next.js 16.

<p align="center">
  <a href="#getting-started">Getting Started</a> |
  <a href="#api-and-routes">API and Routes</a> |
  <a href="#solver-constraints-and-benchmarks">Benchmarks</a> |
  <a href="#testing-and-ci">Testing</a> |
  <a href="#security">Security</a> |
  <a href="#contributing">Contributing</a>
</p>

---

## <img src="docs/icons/layers.svg" width="22" height="22" style="vertical-align: middle;" /> System Overview

**ShiftSync** is a full-stack scheduling platform built as a two-process architecture:

1. **Web Client (`frontend/`):** Next.js 16 App Router app using React 19, TypeScript, Tailwind CSS v4, shadcn/Radix UI, Framer Motion, and Supabase SSR auth.
2. **Solver API (`backend/`):** FastAPI service powered by Google OR-Tools CP-SAT on Python 3.11, solving scheduling payloads synchronously with structured conflict diagnostics.
3. **Database (`supabase/`):** Supabase PostgreSQL enforcing multi-tenant Row Level Security (RLS) scoped by `institution_id`, storing schedules as JSONB in `generated_timetables.matrix_data`.

For full source-verified specifications and empirical experiments, see [docs/architecture_audit.md](docs/architecture_audit.md).

---

## <img src="docs/icons/cpu.svg" width="22" height="22" style="vertical-align: middle;" /> System Architecture

```mermaid
flowchart TD
    classDef client fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#fff
    classDef engine fill:#0f766e,stroke:#2dd4bf,stroke-width:2px,color:#fff
    classDef database fill:#14532d,stroke:#4ade80,stroke-width:2px,color:#fff

    subgraph Client ["Browser Client: Next.js 16 App Router"]
        UI["Dashboard UI and Timetable Grid"]:::client
        Builder["Data Ingestion and Constraints"]:::client
        BFF["Next.js API Routes (/api/*)"]:::client
    end

    subgraph Backend ["Solver Engine: FastAPI + Python 3.11"]
        API["REST API (/api/v1/*)"]:::engine
        Validator["Payload Validator and Pydantic Models"]:::engine
        CPSAT["Google OR-Tools CP-SAT Engine"]:::engine
        Refiner["Conflict Refiner Diagnostics"]:::engine
        SubFinder["Substitute Finder Endpoint"]:::engine
    end

    subgraph DB ["Data and Auth: Supabase PostgreSQL"]
        RLS["Multi-Tenant RLS Policies"]:::database
        Tables["Institutions, Profiles, Rooms, Faculty, Workloads"]:::database
        History["Generated Timetables and Substitutions"]:::database
    end

    UI -->|Form and CSV Data| Builder
    Builder --> BFF
    BFF -->|JSON HTTP Request| API
    API --> Validator
    Validator --> CPSAT
    CPSAT -->|Infeasible State| Refiner
    CPSAT -->|Optimized Schedule| DB
    UI -->|Direct Queries and Auth| RLS
    RLS --> Tables
    RLS --> History
```

---

## <img src="docs/icons/zap.svg" width="22" height="22" style="vertical-align: middle;" /> Core Capabilities

- **CP-SAT Scheduling Engine:** Boolean start-hour encoding enforcing hard constraints for shifts, rooms, faculty, groups, lab continuity, fatigue caps, parent-child batch exclusion, and pinned slots.
- **Ghost Resource Overflow:** Supports virtual overflow rooms inside the solver engine so missing physical room tags degrade to flagged assignments instead of failing silently.
- **Conflict Refiner Diagnostics:** Returns human-readable diagnostic findings when constraints are infeasible (such as overloaded faculty or insufficient shift hours).
- **Data Ingestion and Management:** Supports CSV upload with live validation preview, inline spreadsheet editing, CRUD data grids, soft-delete archive/restore, and three demo presets.
- **Substitution Workflow and Email:** Provides substitute requests, Master Timetable overlay badges (`SUB`), admin faculty-simulation mode, and Gmail SMTP email templates via Nodemailer.
- **Exports and Calendar Integration:** Exports schedules as CSV, Excel (`.xlsx`), and `.ics`, plus Google Calendar OAuth push with weekly recurrence.
- **Multi-Tenant Security:** Isolates institutional records using Supabase Auth and PostgreSQL Row Level Security (RLS).

---

## <img src="docs/icons/code.svg" width="22" height="22" style="vertical-align: middle;" /> Technology Stack

<table>
  <tr>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/nextjs/nextjs-original.svg" width="48" height="48" alt="Next.js" /><br />
      <b>Next.js 16</b>
    </td>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/typescript/typescript-original.svg" width="48" height="48" alt="TypeScript" /><br />
      <b>TypeScript</b>
    </td>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/tailwindcss/tailwindcss-original.svg" width="48" height="48" alt="Tailwind CSS" /><br />
      <b>Tailwind CSS</b>
    </td>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/python/python-original.svg" width="48" height="48" alt="Python" /><br />
      <b>Python 3.11</b>
    </td>
  </tr>
  <tr>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/fastapi/fastapi-original.svg" width="48" height="48" alt="FastAPI" /><br />
      <b>FastAPI</b>
    </td>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/supabase/supabase-original.svg" width="48" height="48" alt="Supabase" /><br />
      <b>Supabase</b>
    </td>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/postgresql/postgresql-original.svg" width="48" height="48" alt="PostgreSQL" /><br />
      <b>PostgreSQL</b>
    </td>
    <td align="center" width="160">
      <img src="https://raw.githubusercontent.com/devicons/devicon/master/icons/google/google-original.svg" width="48" height="48" alt="Google Cloud" /><br />
      <b>Google OR-Tools</b>
    </td>
  </tr>
</table>

---

## <img src="docs/icons/server.svg" width="22" height="22" style="vertical-align: middle;" /> API and Routes

### Backend Solver API (`http://127.0.0.1:8000`)

| Method | Endpoint | Purpose | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Service health and solver identity check | `200` |
| `POST` | `/api/v1/generate` | Validate payload and solve timetable with CP-SAT | `200`, `400`, `422`, `500` |
| `POST` | `/api/v1/readiness` | Pre-flight readiness score and diagnostic issues | `200` |
| `POST` | `/api/v1/substitute-search` | Filter faculty covering a requested day and slot | `200` |

Interactive OpenAPI docs are available locally at `http://127.0.0.1:8000/docs`.

### Frontend Routes (`http://localhost:3000`)

| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Product landing page |
| `/login`, `/register` | Public | Supabase email/password authentication and onboarding |
| `/dashboard` | Admin | Ingestion, CSV uploads, demo presets, readiness, generation |
| `/dashboard/timetable` | Admin, Faculty | Master schedule grid, filters, pinning, overlays, exports |
| `/dashboard/resources` | Admin | Room utilization heatmap and faculty workload sidebar |
| `/dashboard/manage` | Admin | CRUD grids for faculty, rooms, workloads, and soft-delete archive |
| `/dashboard/faculty` | Admin, Faculty | Personal schedule view and substitute request workflow |
| `/dashboard/student` | Admin, Student | Read-only batch schedule view |
| `/dashboard/history` | Admin | Saved generation archive, version activation, solver logs |
| `/dashboard/guide` | Admin, Faculty | Setup checklist and constraint documentation |
| `/dashboard/settings` | Admin, Faculty | Profile, institution hours, Google Calendar OAuth, account deletion |

Next.js server route handlers live under `frontend/app/api/` (`/api/auth/register`, `/api/generate`, `/api/readiness`, `/api/email`, `/api/calendar/status`, `/api/calendar/push`, `/api/calendar/disconnect`, `/api/account`) plus `/auth/callback` for PKCE OAuth.

---

## <img src="docs/icons/activity.svg" width="22" height="22" style="vertical-align: middle;" /> Solver Constraints and Benchmarks

### Canonical Class Types
ShiftSync standardizes on three class types across schemas, UI, and solver models: `Theory`, `Lab`, and `Tutorial`. Legacy `Practical` inputs are normalized to `Lab`.

### Constraints Implemented in `backend/solver/engine.py`
- **Hard constraints (HC-1 to HC-9):** Shift window compliance, dynamic lunch exclusion, blocked slots, exact weekly hours, faculty load caps, room/faculty/student-group non-overlap, parent-child subgroup exclusion, sliding fatigue limit, and custom rules (`FORCE_PIN`, `RESTRICT_TIME`, `FORCE_ROOM`).
- **Domain pruning:** Required room tags and minimum/group room capacity filter feasible room variables before solving; online workloads bypass physical rooms, and unmet room constraints degrade to ghost-room overflow slots.
- **Soft objectives:** Linear penalties for ghost room assignment, late-start slots, idle gaps, and daily load balance.

### Empirical Benchmarks (Python 3.11.9, 4 CP-SAT workers, 30s limit)
Measured directly against the production `TimetableEngine` in [docs/architecture_audit.md](docs/architecture_audit.md):

| Instance | Faculty | Workloads | Bool Vars | Status | Wall Time |
| :--- | ---: | ---: | ---: | :--- | :--- |
| Smoke (`smoke_test.py`) | 2 | 4 | 560 | `OPTIMAL` | 0.16 s |
| Preset A (demo seed) | 5 | 10 | 1,960 | `OPTIMAL` | 0.43 s |
| Master SATIS dataset | 6 | 19 | 2,560 | `OPTIMAL` | 0.95 s |
| Preset A x 8 (shared rooms) | 40 | 80 | 37,120 | `OPTIMAL` | 12.29 s |
| Preset C (overloaded) | 1 | 4 | 100 | `INFEASIBLE` | 0.02 s |

---

## <img src="docs/icons/folder-tree.svg" width="22" height="22" style="vertical-align: middle;" /> Project Structure

```text
ShiftSync/
  backend/      FastAPI app, CP-SAT solver, validator, diagnostics, pytest suite
  docs/         Architecture audit, benchmark report, and local SVG icons
  frontend/     Next.js 16 App Router client, API routes, UI components, logic tests
  scripts/      Single-terminal dev server runner (dev.py) and DB utility scripts
  supabase/     Authoritative SQL schema migration (supabase/migrations/)
  .githooks/    Tracked commit-msg and pre-commit hooks
  .github/      GitHub Actions CI workflow
  .vscode/      VS Code terminal and task configuration
  start_servers.bat
```

---

## <img src="docs/icons/terminal.svg" width="22" height="22" style="vertical-align: middle;" /> Getting Started

### Prerequisites
- Node.js 20+
- Python 3.11 (recommended for OR-Tools stability on Windows)
- Supabase project instance

### 1. Clone and Enable Hooks
```bash
git clone https://github.com/AshrafGalaxy/ShiftSync.git
cd ShiftSync
git config core.hooksPath .githooks
```

### 2. Install Backend Dependencies
```bash
cd backend
python -m venv venv311

# Windows
venv311\Scripts\activate
# macOS/Linux
source venv311/bin/activate

pip install -r requirements.txt
```

### 3. Install Frontend Dependencies
```bash
cd ../frontend
npm install
```

### 4. Environment Variables

Create `frontend/.env.local` based on `frontend/.env.local.example`:

| Variable | Scope | Required | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Frontend | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Frontend | Yes | Supabase anon public key |
| `NEXT_PUBLIC_API_URL` | Frontend | Yes | FastAPI solver base URL (`http://localhost:8000`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | For account delete | Supabase service role key (never expose to browser) |
| `GMAIL_USER` | Server | Optional | Gmail sender address for Nodemailer SMTP |
| `GMAIL_APP_PASSWORD` | Server | Optional | Gmail app password for SMTP auth |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Frontend | Optional | Google Calendar OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Server | Optional | Google Calendar OAuth client secret |
| `ALLOWED_ORIGIN` | Backend | Prod | Allowed CORS origin (defaults to `http://localhost:3000`) |

### 5. Database Schema
Apply `supabase/migrations/20261222000000_baseline_schema.sql` in your database SQL editor or migration runner.

### 6. Run Both Servers
On Windows, run `start_servers.bat` (or the VS Code task `Start ShiftSync Servers`) to run both FastAPI (`http://127.0.0.1:8000`) and Next.js (`http://localhost:3000`) inside the same terminal with plain ASCII output.

Manual alternative:
```bash
# Terminal 1 (backend)
cd backend
uvicorn main:app --reload --port 8000

# Terminal 2 (frontend)
cd frontend
npm run dev
```

---

## <img src="docs/icons/check-circle.svg" width="22" height="22" style="vertical-align: middle;" /> Testing and CI

Run all verification checks locally:
```bash
# Backend unit tests
cd backend
pytest tests/ -v --tb=short

# Backend smoke and master dataset checks
python smoke_test.py
python test_dataset.py

# Frontend typecheck, lint, logic/security tests, and production build
cd ../frontend
npx tsc --noEmit
npx eslint . --max-warnings=0
node --test tests/*.test.mjs
npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main`:
- **Commit Message Policy:** Enforces Conventional Commits format, 50-character max subject length, and repository rules.
- **Backend Tests:** Runs `pytest` and `pyrefly` checks on Python 3.11.
- **Frontend Checks:** Runs `tsc --noEmit`, `eslint --max-warnings=0`, `tests/*.test.mjs`, and `npm run build` on Node 20.

---

## <img src="docs/icons/shield-check.svg" width="22" height="22" style="vertical-align: middle;" /> Security

- **Multi-Tenant Isolation:** Database access is scoped by `institution_id` via Supabase PostgreSQL Row Level Security (RLS) policies.
- **Secrets Protection:** Never commit `.env`, `.env.local`, `.env.db`, service-role keys, SMTP credentials, or OAuth secrets. They are excluded via `.gitignore` and blocked by `.githooks/pre-commit`.
- **CORS Configuration:** Set `ALLOWED_ORIGIN` on the backend in production instead of leaving local defaults active.
- **Server-Side Privileged Routes:** Email dispatch, OAuth token exchange, and account deletion execute exclusively inside Next.js server route handlers.
- **Vulnerability Reporting:** Do not open public issues with exploit details or exposed secrets. Contact the repository maintainer privately and rotate any affected credentials immediately.

---

## <img src="docs/icons/list-checks.svg" width="22" height="22" style="vertical-align: middle;" /> Known Notes and Open Follow-Ups

Current maintenance and UX items tracked outside the closed audit phases:
- Historical benchmark details live in [docs/architecture_audit.md](docs/architecture_audit.md) (baseline captured prior to later solver capacity, custom-rule, and role updates).
- Authenticated dashboard pages (`/dashboard`, `/dashboard/timetable`, `/dashboard/manage`, `/dashboard/faculty`, `/dashboard/student`) still merit a live logged-in visual/theme-switch polish pass alongside ongoing landing page refinements.
- Frontend dependency `xlsx` remains unpatched on npm; evaluating a replacement such as `exceljs` is tracked as future maintenance.
- `frontend/components/ConflictRefinerModal.tsx` is currently unused and can be wired in or removed.

---

## <img src="docs/icons/git-pull-request.svg" width="22" height="22" style="vertical-align: middle;" /> Contributing

Contributions are welcome, especially around solver constraints, API fixes, test coverage, and documentation.

1. Fork the repository and branch from `main`.
2. Enable tracked hooks: `git config core.hooksPath .githooks`.
3. Keep commits small and separate each logical change into its own commit.
4. Follow **Conventional Commits** (`type(scope): short summary` or `type: short summary`, max **50 characters**) with a blank line and a detailed body explaining why the change was made, what changed or was fixed, and key files touched (no fixed line limit; enforced by `.githooks/commit-msg` and CI).
5. Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
6. Allowed scopes (optional; omit when redundant like `docs:` or `ci:`): `web`, `api`, `solver`, `db`, `deps`, `repo`.
7. Use canonical class types (`Theory`, `Lab`, `Tutorial`) consistently across code, schemas, and tests.
8. Run backend `pytest`, `pyrefly`, frontend `tsc --noEmit`, `eslint --max-warnings=0`, `node --test tests/*.test.mjs`, and `npm run build` before opening a pull request.

---

## <img src="docs/icons/scale.svg" width="22" height="22" style="vertical-align: middle;" /> License

Licensed under the [MIT License](LICENSE). Copyright (c) 2026 ShiftSync Contributors.
