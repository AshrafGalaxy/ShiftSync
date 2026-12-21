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

---

## <img src="https://api.iconify.design/lucide:layers.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> System Overview

**ShiftSync** is a full-stack scheduling platform that combines a **Next.js 16** web client, a **FastAPI** optimization service running **Google OR-Tools CP-SAT**, and **Supabase (PostgreSQL)** with multi-tenant Row Level Security (RLS).

Source-verified architectural details and empirical solver benchmarks are documented in [docs/architecture_audit.md](docs/architecture_audit.md).

---

## <img src="https://api.iconify.design/lucide:cpu.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> System Architecture

```mermaid
flowchart TD
    classDef client fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#fff
    classDef engine fill:#0f766e,stroke:#2dd4bf,stroke-width:2px,color:#fff
    classDef database fill:#14532d,stroke:#4ade80,stroke-width:2px,color:#fff

    subgraph Client ["Browser Client: Next.js 16 App Router"]
        UI["Dashboard UI and Timetable Grid"]:::client
        Builder["Data Ingestion and Constraints"]:::client
    end

    subgraph Backend ["Solver Engine: FastAPI + Python 3.11"]
        API["REST API (/api/v1/generate, /readiness)"]:::engine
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

    UI -->|JSON HTTP Request| API
    Builder -->|Payload Config| API
    API --> Validator
    Validator --> CPSAT
    CPSAT -->|Infeasible State| Refiner
    CPSAT -->|Optimized Schedule| DB
    UI -->|Direct Queries and Auth| RLS
    RLS --> Tables
    RLS --> History
```

---

## <img src="https://api.iconify.design/lucide:zap.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Core Capabilities

- **CP-SAT Constraint Solver:** Enforces hard constraints for faculty/room/group non-overlap, exact weekly hours, shift windows, dynamic lunch breaks, lab continuity, fatigue limits, parent-child batch exclusion, and manual `FORCE_PIN` locks.
- **Ghost Resource Overflow:** Supports virtual overflow rooms inside the solver engine so missing physical room tags surface as flagged assignments instead of silent crashes.
- **Conflict Refiner:** Returns structured diagnostic summaries pinpointing overloaded faculty or insufficient shift time when a payload is mathematically infeasible.
- **Substitution and Email Notifications:** Includes a substitute request workflow, timetable overlay badges, and SMTP email delivery via Nodemailer.
- **Exports and Calendar Sync:** Supports CSV/Excel export, `.ics` download, and Google Calendar OAuth push integration.
- **Multi-Tenant Security:** Isolates institutional records with Supabase PostgreSQL Row Level Security (RLS).

---

## <img src="https://api.iconify.design/lucide:code-2.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Technology Stack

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

## <img src="https://api.iconify.design/lucide:folder-tree.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Project Structure

```text
ShiftSync/
  backend/      FastAPI app, CP-SAT solver, validator, diagnostics, pytest suite
  docs/         Architecture specification and CP-SAT benchmark report
  frontend/     Next.js 16 App Router client, API routes, UI components, logic tests
  scripts/      Single-terminal dev server runner and database utility scripts
  supabase/     Archived SQL schema and RLS migration scripts (supabase/sql_archive/)
  .githooks/    Tracked commit-msg and pre-commit hooks
  .github/      GitHub Actions CI workflow
  start_servers.bat
```

---

## <img src="https://api.iconify.design/lucide:terminal.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Getting Started

### Prerequisites
- Node.js 20+
- Python 3.11 (recommended for OR-Tools stability on Windows)
- Supabase project instance

### 1. Clone the Repository
```bash
git clone https://github.com/AshrafGalaxy/ShiftSync.git
cd ShiftSync
```

### 2. Enable Git Hooks
```bash
git config core.hooksPath .githooks
```

### 3. Install Backend Dependencies
```bash
cd backend
python -m venv venv311

# Windows
venv311\Scripts\activate
# macOS/Linux
source venv311/bin/activate

pip install -r requirements.txt
```

### 4. Install Frontend Dependencies
```bash
cd ../frontend
npm install
```

Create `frontend/.env.local` based on `frontend/.env.local.example`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_API_URL=http://localhost:8000

# Optional: server-side email and calendar integrations
GMAIL_USER=your-email@gmail.com
GMAIL_APP_PASSWORD=your-app-password
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

For production deployments, set `ALLOWED_ORIGIN` on the backend to your frontend origin (defaults to `http://localhost:3000`).

### 5. Database Schema
Apply `supabase/sql_archive/supabase_schema.sql` (and `supabase_rls_fix.sql` if needed) in your Supabase SQL Editor.

### 6. Run Both Servers
On Windows, run `start_servers.bat` (or the VS Code build task `Start ShiftSync Servers`) to start both FastAPI (`http://127.0.0.1:8000`) and Next.js (`http://localhost:3000`) inside the same terminal with plain output.

Alternatively, run them manually:
```bash
# Terminal 1 (backend)
cd backend
uvicorn main:app --reload --port 8000

# Terminal 2 (frontend)
cd frontend
npm run dev
```

---

## <img src="https://api.iconify.design/lucide:check-circle-2.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Testing and CI

Run all verification checks locally:
```bash
# Backend unit tests
cd backend
pytest tests/ -v --tb=short

# Frontend typecheck, logic tests, and production build
cd ../frontend
npx tsc --noEmit
node --test tests/logic.test.mjs
npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on pushes and pull requests to `main`:
- **Commit Message Policy:** Checks subject length (max 50 characters) and repository policy rules.
- **Backend Tests:** Runs `pytest` on Python 3.11.
- **Frontend Checks:** Runs `tsc --noEmit`, `tests/logic.test.mjs`, and `npm run build` on Node 20.

---

## <img src="https://api.iconify.design/lucide:shield-check.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Security

- **Multi-Tenant Isolation:** Database access is scoped by `institution_id` using Supabase Row Level Security (RLS) policies.
- **Secrets Handling:** Never commit `.env.local`, `.env.db`, service-role keys, SMTP passwords, or OAuth secrets. These files are gitignored and additionally blocked by `.githooks/pre-commit`.
- **CORS Restriction:** Configure `ALLOWED_ORIGIN` in production rather than exposing wide cross-origin access.
- **Server-Side Privileged Operations:** Sensitive routes (email delivery, account deletion, OAuth token handling) run in Next.js server route handlers, not in browser components.
- **Reporting Issues:** If you discover a security vulnerability, avoid opening a public issue containing exploit details or secrets. Report it privately through the repository owner's GitHub profile or security contact channel, and rotate any exposed credentials immediately.

---

## <img src="https://api.iconify.design/lucide:git-pull-request.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> Contributing

Contributions are welcome, especially around solver quality, test coverage, and documentation accuracy.

1. Fork the repository and create a feature branch from `main`.
2. Enable tracked git hooks: `git config core.hooksPath .githooks`.
3. Keep changes focused and make separate commits for separate logical changes.
4. Keep commit message subjects concise, clear, and capped at **50 characters** (enforced by `.githooks/commit-msg` and CI).
5. Run backend `pytest`, frontend `tsc --noEmit`, `tests/logic.test.mjs`, and `npm run build` before opening a pull request.
6. Use canonical class types (`Theory`, `Lab`, `Tutorial`) across code, schemas, and tests.

---

## <img src="https://api.iconify.design/lucide:scale.svg?color=%2338bdf8" width="24" height="24" style="vertical-align: middle;" /> License

Copyright 2026 Ashraf. All Rights Reserved.

This repository does not currently include an open-source license file. No permission is granted to copy, modify, distribute, or sublicense this software without explicit written consent from the copyright holder.
