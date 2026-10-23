# ShiftSync: Ground-Truth Architectural Audit and Empirical CP-SAT Benchmarks

**Document type:** Source-verified system specification and experimental report  
**Codebase:** [`https://github.com/AshrafGalaxy/ShiftSync`](https://github.com/AshrafGalaxy/ShiftSync)  
**Inspected revision:** `94b105a9e40cbc184e8e8e0672a8b2a78b982bdb` (`main`)  
**Audit date:** 23 October 2026  
**Method:** Direct inspection of application source, SQL schema, tests, and CI, followed by repeated instrumented runs of the production `TimetableEngine` (not README claims).

---

## 0. Repository synchronisation check (performed first)

Local working copy and GitHub are identical.

| Check | Result |
|---|---|
| Local branch | `main` |
| Working tree | Clean (`nothing to commit`) |
| Local `HEAD` | `94b105a9e40cbc184e8e8e0672a8b2a78b982bdb` |
| `origin/main` | Same SHA (0 ahead / 0 behind) |
| GitHub `AshrafGalaxy/ShiftSync` `refs/heads/main` | Same SHA |
| GitHub `AshrafGalaxy/SATIS_Shift_Sync` | Same repository (GitHub repo id `1163804755`); the old name redirects to `ShiftSync` |
| Latest commit | `Refine UI to minimalist premium: simplify FAQ, restore static testimonials, improve comparison readability` |

The configured Git remote is still `https://github.com/AshrafGalaxy/SATIS_Shift_Sync.git`. GitHub serves that URL as the renamed public repository `AshrafGalaxy/ShiftSync`. The rest of this document audits that single, synced tree.

---

## 1. Executive summary

ShiftSync is a **two-process college timetable generator**, not a monolith:

1. A **Next.js 16 App Router** TypeScript client (`frontend/`) with Supabase Auth, shadcn/Radix UI, Tailwind CSS v4, and a custom HTML-table timetable (no FullCalendar / react-big-calendar).
2. A **FastAPI 0.136.1** Python 3.11 solver (`backend/`) that builds a **Boolean CP-SAT model** in Google OR-Tools and solves it **synchronously** inside the HTTP request (no Celery, Redis, or `BackgroundTasks`).
3. A **Supabase PostgreSQL** tenant store. Canonical SQL lives in `supabase/sql_archive/supabase_schema.sql`. There is **no** `courses` table and **no** `schedules` table; the timetable is JSONB on `generated_timetables.matrix_data`.

The production decision variable is a Boolean

\[
x_{f,w,r,d,s} \in \{0,1\}
\]

meaning *faculty \(f\) teaches workload \(w\) in room \(r\) on day \(d\) starting at clock-hour \(s\)*, occupying hours \(s,\ldots,s+h_w-1\) where \(h_w =\) `consecutive_hours`. There are **no** `NewIntVar` / `NewIntervalVar` optional intervals.

Hard constraints implemented in `backend/solver/engine.py` are faculty/room/group non-overlap, exact weekly block counts, contractual load caps, lunch/shift/blocked-slot forbidding, parent–child group exclusion, a sliding fatigue window, and optional `FORCE_PIN`. Room **tags** are enforced by **domain reduction**, not by a CP constraint. Room **capacity** is unused by the solver.

The objective is a two-term linear penalty, **not** a multi-criteria preference model:

\[
\min \;\; 100\sum x_{f,w,r,d,s}\,[r=\texttt{\_\_GHOST\_ROOM\_\_}] \;+\; 2\sum x_{f,w,r,d,s}\,[s \in S_{\text{late}}]
\]

where \(S_{\text{late}}\) is the last quartile of the configured `time_slots` list. There is **no** idle-gap term, **no** load-fairness term, and **no** Morning/Afternoon soft preference. Faculty `shift` is a **hard window**.

Empirical results on this machine (13th Gen Intel Core i7-1360P, 16 logical processors, 16 GB RAM, Python 3.11.9, OR-Tools 9.11.4210, 4 CP-SAT workers, 30 s limit):

| Instance | \(F\) | \(R\) | \(W\) | \(B\) | Bool vars | Constraints | Status | Wall time (mean ± sd) |
|---|---:|---:|---:|---:|---:|---:|---|---|
| Smoke (`smoke_test.py`) | 2 | 4 | 4 | 2 | 560 | 416 | **OPTIMAL** | 0.162 ± 0.008 s |
| Preset A (in-repo demo) | 5 | 5 | 10 | 2 | 1 960 | 1 047 | **OPTIMAL** | 0.434 ± 0.008 s |
| Master SATIS dataset | 6 | 4 phys. + 1 Online | 19 | 4 | 2 560 | 855 | **OPTIMAL** | 0.947 ± 0.021 s |
| Preset A × 4, shared rooms (constructed) | 20 | 12 | 40 | 8 | 18 560 | 6 100 | **OPTIMAL** | 5.812 ± 0.027 s |
| Preset A × 8, shared rooms (constructed) | 40 | 12 | 80 | 16 | 37 120 | 11 720 | **OPTIMAL** | 12.293 ± 0.082 s |
| Preset B (missing lab tag) | 5 | 3 | 10 | 2 | 970 | 725 | **OPTIMAL** (ghost overflow) | 0.285 ± 0.014 s |
| Preset C (overloaded) | 1 | 1 | 4 | 1 | 100 | 105 | **INFEASIBLE** | 0.022 ± 0.000 s |

All feasible in-repo and scaled instances closed with **proven optimal objective 0** (zero ghost assignments and zero late *starts*), except Preset B, which is optimal at objective **600** (six ghost start-variables × weight 100). CP-SAT optimality gap is **0 %** wherever a feasible solution exists.

Landing-page marketing figures (“500+ timetables”, “30+ institutions”, “42 s average generation”) are **hardcoded React constants** in `PremiumLiveStats.tsx` and are **not** measured. This report uses only source-verified and experimentally measured numbers.

---

## 2. System architecture specification

### 2.1 Verified technology stack

| Layer | Component | Declared / locked version | Evidence |
|---|---|---|---|
| Frontend framework | Next.js **App Router** (no `pages/` directory) | `^16.3.0` → lock **16.3.0** | `frontend/package.json`, `frontend/package-lock.json`, `frontend/app/` |
| UI library | React / React DOM | **19.2.3** | `frontend/package.json` |
| Language (client) | TypeScript | `^5` → lock **5.9.3**, `target: ES2017`, `strict: true` | `frontend/tsconfig.json`, lockfile |
| Styling | Tailwind CSS v4 (CSS-first `@theme`, no `tailwind.config.*`) | `^4` → lock **4.3.0** | `frontend/app/globals.css`, `postcss.config.mjs` |
| Component kit | shadcn **new-york** + unified `radix-ui` | shadcn `3.8.5`, radix-ui `^1.4.3` | `frontend/components.json`, `components/ui/*` |
| Motion | Framer Motion | `^12.34.3` → lock 12.40.0 | `frontend/package.json` |
| Auth / DB client | `@supabase/ssr` + `@supabase/supabase-js` | 0.8.0 / ^2.97.0 (lock 2.106.1) | `frontend/utils/supabase/*` |
| Backend | FastAPI | **0.136.1** | `backend/requirements.txt` |
| ASGI | Uvicorn `[standard]` | **0.47.0** | `requirements.txt`, `main.py` `uvicorn.run(..., port=8000, reload=True)` |
| Validation | Pydantic v2 | **2.13.4** | `requirements.txt`, `schemas/api_models.py` |
| Solver | Google OR-Tools CP-SAT | Pin **9.15.6755**; this host ran **9.11.4210** | `requirements.txt` vs local `venv311` |
| Language (solver) | CPython | CI and this host: **3.11.9** | `.github/workflows/ci.yml`, runtime |
| Persistence | Supabase PostgreSQL | Hosted project ref `jzzsobhieahwnkihybvm` (`SATIS_Shift_Sync`) | `supabase/.temp/linked-project.json` |
| CI | GitHub Actions | Python 3.11 pytest + Node 20 `tsc --noEmit` | `.github/workflows/ci.yml` |

**Absent from the product (verified by dependency and import search):** Redux, Zustand, TanStack Query / React Query, SWR, FullCalendar, react-big-calendar, jsPDF / html2pdf / Puppeteer, the `ics` npm package, Celery, Redis, FastAPI `BackgroundTasks`.

`next.config.ts` only sets `turbopack.root`. There is **no** Next.js `middleware.ts`; session refresh is Next 16 `frontend/proxy.ts` calling `updateSession`.

### 2.2 Frontend architecture

**Router.** App Router only. Routes:

| Path | Role gate | Responsibility |
|---|---|---|
| `/` | Public | Marketing landing |
| `/login` | Public | `signInWithPassword` |
| `/register` | Public | Creates institution + `profiles.role = "admin"` |
| `/dashboard` | Admin | Ingestion, readiness, generate |
| `/dashboard/timetable` | Admin + faculty | Master grid + export |
| `/dashboard/resources` | Admin | Room heatmap + faculty load |
| `/dashboard/history` | Admin | `generated_timetables` archive |
| `/dashboard/manage` | Admin | CRUD grids for rooms / faculty / workloads |
| `/dashboard/faculty` | Both | Faculty portal + admin directory |
| `/dashboard/guide` | Both | LocalStorage checklist |
| `/dashboard/settings` | Both | Profile, hours, Google OAuth, delete account |

**State and data fetching.** No global store. Pages use React `useState`/`useEffect`, the Supabase browser client, and `fetch()` to Next route handlers. `react-hook-form` + Zod appear via shadcn `components/ui/form.tsx`. Timetable cache uses `sessionStorage` (`tt_cache_*`); pins and guide progress use `localStorage`.

**Schedule grid.** Custom HTML `<table>` in `app/dashboard/timetable/page.tsx` (`MasterTimetableView`). Default axes: `DAYS = ["Mon"…"Fri"]`, `TIMES = [8…16]`. Faculty week view and resource heatmap are also custom tables. `DataGrid.tsx` and `SpreadsheetEditor.tsx` are in-house, not AG Grid / Handsontable. The landing `MorphingTimetable` is a decorative CSS grid.

**Exports (actual code, not FAQ copy).**

| Format | Implementation | Persistence |
|---|---|---|
| Excel `.xlsx` | SheetJS `xlsx` 0.18.5, `XLSX.writeFile` | None |
| CSV | Hand-built `Blob` on the resources page; PapaParse is used for **import** | None |
| iCalendar `.ics` | Hand-written `BEGIN:VCALENDAR` / `VERSION:2.0` string, `TZID=Asia/Kolkata`, dates anchored to **2024-03-04…10**. **No `RRULE`.** | None |
| PDF | `window.print()` with `@page { size: landscape }` | None |
| Google Calendar | `POST /api/calendar/push` → Calendar API v3 with `RRULE:FREQ=WEEKLY;BYDAY=…` using `session.provider_token` | Google, not the DB |

OAuth `redirectTo` is `origin + "/auth/callback"`, but **no** `app/auth/callback` route exists in this tree.

**Auth roles.** SQL enum is `admin | faculty | student`. The UI implements **admin** and **faculty** only (`grep` of `"student"` in `frontend/**/*.ts(x)` is empty). Register always writes `role: "admin"`. Login Faculty/Admin tabs are **cosmetic** — they are not sent to Supabase. Role enforcement is client-side in `dashboard/layout.tsx` and `Sidebar.tsx`. RLS is **tenant-scoped**, not role-scoped (Section 2.5).

### 2.3 Backend and API architecture

`backend/main.py` mounts FastAPI `title="ShiftSync SATIS API"`, `version="1.0.0"`, CORS default `http://localhost:3000`. Router prefix `/api/v1`.

| Method | Path | Behaviour |
|---|---|---|
| `GET` | `/` | Health: `{engine, status, solver}` |
| `POST` | `/api/v1/generate` | Validate → **blocking** `TimetableEngine.generate()` → JSON or HTTP error |
| `POST` | `/api/v1/readiness` | Validator + `diagnostics.analyze`; returns score / critical / warnings |
| `POST` | `/api/v1/substitute-search` | Filters faculty by `time_index in f.shift` only; does **not** consult a generated timetable |

The Next.js BFF (`frontend/app/api/generate/route.ts`) requires a cookie session, proxies to `NEXT_PUBLIC_API_URL || http://127.0.0.1:8000`, and inserts `generated_timetables`. Other Next routes: `POST /api/email` (Nodemailer / Gmail), `DELETE /api/account` (service-role wipe), `POST /api/readiness` (**no auth**), `POST /api/calendar/push`.

**Request handling.** `async def generate_timetable` immediately calls `engine.generate()`, which is CPU-bound and synchronous. A 30 s solve holds the ASGI worker. There is no job id, websocket, or queue.

**Error handling.**

| Condition | HTTP | Body |
|---|---|---|
| Pydantic / validator failure | **400** | `{validation_errors: [...]}` |
| CP-SAT `INFEASIBLE` or `UNKNOWN` (mapped to `"TIMEOUT"`) | **422** | `{error: "INFEASIBLE", message, diagnosis}` where `diagnosis` is `solver.diagnostics.analyze` (heuristic). Engine `_diagnose()` is discarded by the route. |
| Uncaught exception | **500** | `str(e)` |

`MODEL_INVALID` is **not** in the engine status map; it would stringify as a raw integer. There is **no** IIS / `SufficientAssumptionsForInfeasibility`. The “Conflict Refiner” is arithmetic over the payload (empty rooms, demand vs capacity, shift vs load, division overload, tag mismatch, missing lunch).

**Pydantic schemas** (`backend/schemas/api_models.py`). There is no `Timeslot` or `Constraints` class. Time is `CollegeSettings.time_slots: List[int]` (clock hours).

```text
CollegeSettings
  days_active: List[str]
  time_slots: List[int]          # e.g. [8, 9, …, 17]
  lunch_slot: Dict[str, int]     # day → hour
  custom_rules: List[CustomRule]

CustomRule
  id, condition_field, condition_operator, condition_value
  action_type, action_value      # schema text cites RESTRICT_TIME / FORCE_ROOM
                                 # engine implements FORCE_PIN only

Room
  id: str
  type: str                      # free text, not an enum
  capacity: int                  # gt=0; unused by CP-SAT
  tags: List[str]

WorkloadItem
  id, type ∈ {Theory, Lab, Tutorial}   # "practical" → Lab
  subject, target_groups: List[str]
  hours: int > 0
  consecutive_hours: int = 1
  required_tags: List[str]
  is_online: bool = False

FacultyConfig
  id, name
  shift: List[int]               # allowed hours (HARD)
  blocked_slots: List[{day, time}]
  max_load_hrs: int > 0
  max_continuous_hrs: int = 3
  class_teacher_for: Optional[str]   # unused by solver
  workload: List[WorkloadItem]

GenerationPayload
  college_settings, rooms_config, faculty
```

### 2.4 Data flow (generate)

```text
Browser (SolverConsoleModal)
  → POST /api/generate          (Next.js, cookie session)
      → POST {API}/api/v1/generate
          → validate_input_payload          # 400 if hours%consec, load, tags, pigeonhole
          → TimetableEngine.generate()      # auto-heal, vars, HC-1..9, minimise, Solve 30s/4 workers
          → 422 + diagnostics.analyze()     # if not OPTIMAL/FEASIBLE
      → INSERT generated_timetables.matrix_data  (status success | success_with_overflow | failed)
  → MasterTimetableView reads latest is_active row
```

**Important pipeline gap.** The HTTP validator **rejects** any workload whose `required_tags` match no room (Preset B). Ghost-room fallback in the engine is therefore **unreachable through `/api/v1/generate`** for tag mismatches. Tests call `TimetableEngine` directly and do see overflow. The advertised dashboard demo “[B] Overflow” would 400 on the live API unless the validator is bypassed.

### 2.5 Database schema (canonical SQL)

Source: `supabase/sql_archive/supabase_schema.sql` (labelled “Phases 1–36”). Live drift is applied by `scripts/migrate.js`, `scripts/fix_rls.js`, and `frontend/scripts/migrate-substitutions.mjs`.

**Enums**

```sql
CREATE TYPE user_role  AS ENUM ('admin', 'faculty', 'student');
CREATE TYPE class_type AS ENUM ('Theory', 'Lab', 'Tutorial');
```

`migrate_practical_to_lab.sql` adds a leftover `Practical` enum value and rewrites rows to `Lab`.

**Tables, keys, relationships**

```text
auth.users
    └── profiles.id  (PK = auth.users.id, ON DELETE CASCADE)
            ├── role user_role DEFAULT 'faculty'
            └── institution_id → institutions.id  ON DELETE SET NULL

institutions (PK id UUID)
    days_active JSONB, time_slots JSONB, lunch_slot JSONB, max_continuous_lectures INT

faculty_settings (PK id)
    institution_id → institutions CASCADE NOT NULL
    profile_id     → profiles CASCADE (nullable)
    name, faculty_csv_id, max_load_hrs, max_continuous_hrs
    shift_hours JSONB, blocked_slots JSONB, class_teacher_for, is_archived

rooms (PK id)
    institution_id → institutions CASCADE NOT NULL
    name, type TEXT DEFAULT 'Classroom', capacity, tags JSONB, is_archived

workloads (PK id)
    institution_id → institutions CASCADE NOT NULL   -- later dropped NOT NULL in fix_rls.js
    faculty_id     → faculty_settings CASCADE NOT NULL
    subject_code, type class_type, target_groups JSONB
    weekly_hours, consecutive_hours, required_tags JSONB, is_online

generated_timetables (PK id)
    institution_id → institutions CASCADE NOT NULL
    is_active, matrix_data JSONB, status TEXT  -- success | success_with_overflow | failed
    error_message

substitute_requests (PK id)
    institution_id, requester_id → profiles, substitute_id → profiles
    subject_code, room, day, time_slot INT, status pending|accepted|declined

notifications (PK id)
    recipient_id → profiles, sender_id → profiles
    type, message, metadata JSONB, is_read
    -- no institution_id

constraint_templates (PK id)
    institution_id → institutions CASCADE
    name, snapshot JSONB
```

App-only table **`substitutions`** (no FKs in its `CREATE TABLE`): overlay of live substitutions; `time_slot TEXT`.

There is **no** `courses`, **no** `schedules`, **no** faculty designation column, and **no** Morning/Afternoon enum. Shifts are integer hour arrays. Room facility tags are free-form JSONB strings (`Computer_Lab`, `Linux_Lab`, `Projector`, `Dual_Screen`, …).

**RLS.** All nine canonical tables have RLS enabled. Policies are almost all `institution_id = public.get_institution_id()` (`SECURITY DEFINER` helper over `auth.uid()`). `institutions` INSERT is `WITH CHECK (true)` (any authenticated user). `notifications` is recipient-only. **Admin vs faculty vs student is not expressed in SQL.** A faculty JWT in the same tenant can read/write rooms, workloads, and timetables at the database layer; the UI hides those screens.

Auth trigger `handle_new_user` inserts `profiles.role = 'faculty'`. Registration then overwrites the row to `admin`.

---

## 3. Mathematical solver specification

All citations in this section are from `backend/solver/engine.py` unless noted.

### 3.1 Sets and indices (as coded)

| Symbol | Code | Meaning |
|---|---|---|
| \(F\) | `data.faculty` | Faculty members |
| \(W_f\) | `f.workload` | Workloads owned by faculty \(f\) |
| \(R_w\) | `_get_rooms_for_workload(w)` | Eligible rooms for workload \(w\) |
| \(D\) | `college_settings.days_active` | Active days |
| \(S\) | `college_settings.time_slots` | Clock hours (integers, not minutes-from-midnight) |
| \(G_w\) | `w.target_groups` | Student cohort ids (exact strings) |
| \(h_w\) | `w.consecutive_hours` | Block length in hours |
| \(H_w\) | `w.hours` | Weekly contact hours |

**Auto-heal (before variables exist).** If \(h_w > H_w\), cap \(h_w \leftarrow H_w\). Else if \(H_w \bmod h_w \neq 0\), round \(H_w\) up to the next multiple of \(h_w\).

**Eligible rooms.**

- `w.is_online` → \(R_w = \{\texttt{ONLINE}\}\)
- else \(R_w = \{ r : r.\mathrm{id} \neq \texttt{ONLINE} \land w.\mathrm{required\_tags} \subseteq r.\mathrm{tags} \}\)
- if that set is empty → \(R_w = \{\texttt{\_\_GHOST\_ROOM\_\_}\}\)

A start \(s\) is created only if the whole block fits in \(S\):

```text
block_fits ⇔  ∀ k ∈ {0,…,h_w−1} : (s + k) ∈ S
```

A 2-hour lab cannot start at 12 if 13 is absent (lunch gap in the SATIS master dataset).

### 3.2 Decision variables

```python
key = (f.id, w.id, r, d, s)
self.variables[key] = self.model.NewBoolVar(f"V_{count}")
```

OR-Tools names are sequential `V_0`, `V_1`, … Python keys are the 5-tuple. Semantics:

\[
x_{f,w,r,d,s} = 1 \;\iff\;
\text{workload } w \text{ of faculty } f \text{ occupies room } r \text{ on day } d \text{ for hours } [s, s+h_w).
\]

No interval variables. Contiguity of a laboratory block is the start Boolean plus offset expansion, not `AddNoOverlap`.

### 3.3 Hard constraints (verbatim `model.Add` families)

Nine `model.Add` sites exist (lines 127, 155, 169, 175, 181, 187, 211, 224, 236).

**HC-1 Shift / lunch / blocked (domain fixing).** For each offset \(k\), hour \(t = s+k\). If \(t\) equals that day’s lunch, \(t \notin f.\mathrm{shift}\), or \((d,t) \in\) blocked slots:

```python
self.model.Add(var == 0)
```

Invalid starts are **not** entered into overlap indexes.

**HC-2 Contact-hour fulfilment (exact block count).**

```python
events_needed = w.hours // max(w.consecutive_hours, 1)
self.model.Add(sum(work_vars) == events_needed)
```

**HC-3 Faculty weekly load cap (hours, not events).**

```python
self.model.Add(sum(load_vars) <= f.max_load_hrs)   # each var weighted by consecutive_hours
```

**HC-4 Room collision.** For each `(room, day, occupied_hour)` with ≥2 candidates, `ONLINE` and ghost excluded:

```python
self.model.Add(sum(vars_list) <= 1)
```

**HC-5 Faculty conflict.** Same pattern on `(faculty_id, day, occupied_hour)`.

**HC-6 Cohort / batch clash.** Same pattern on `(target_group, day, occupied_hour)` with **exact** group id (`"SY B"` ≠ `"SY B1"`).

**HC-7 Parent–child guard.** If group id \(p\) is a substring of group id \(c\) and \(p\) has at least one `type == "Theory"` workload, then for every `(day, hour)`:

```python
self.model.Add(sum(parent_vars) + sum(child_vars) <= 1)
```

**HC-8 Fatigue window.** Sliding window of length `max_continuous_hrs + 1` over the **configured slot list** (adjacent list entries, not necessarily adjacent clock hours):

```python
self.model.Add(sum(wvars) <= fatigue_limit)   # default fatigue_limit = 3
```

**HC-9 `FORCE_PIN` only.** `action_value` parsed as `room|day|startHour`; workload id matched by substring; `sum(pin_vars) == 1`. Schema-documented `RESTRICT_TIME` / `FORCE_ROOM` are **not implemented**.

**Not in the CP model:** room capacity, idle-gap compactness, load fairness, Morning/Afternoon as a named preference, `class_teacher_for`.

### 3.4 Soft objective and post-hoc score

```python
late_slots = set(self.slots[len(self.slots) * 3 // 4:])   # last 25% of the list
if r == GHOST_ROOM_ID:   penalties.append(var * 100)
elif s in late_slots:    penalties.append(var * 2)
self.model.Minimize(sum(penalties))
```

| Term | Weight \(\lambda\) | Trigger |
|---|---:|---|
| Ghost / overflow room | **100** | \(r = \texttt{\_\_GHOST\_ROOM\_\_}\) |
| Late **start** | **2** | start hour in last quartile of `time_slots` |

Ghost and late are mutually exclusive (`if` / `elif`). Penalty is on the **start** variable, so a 2-hour lab starting just before \(S_{\text{late}}\) can occupy a late hour with weight 0.

UI score (not the CP objective):

```text
score = clip(100 − 5·(# ghost starts) − 1·(# late starts) − 3·overflow_hours , 0, 100)
```

`overflow_count` is **hours**; the \(5\times\) term counts **starts**.

### 3.5 Solver parameters

Production (`engine.py`):

```python
solver = cp_model.CpSolver()
solver.parameters.max_time_in_seconds = 30.0
solver.parameters.num_search_workers = 4
status = solver.Solve(self.model)
```

| Parameter | Production | Notes |
|---|---|---|
| `max_time_in_seconds` | **30.0** | `debug_test.py` uses 15.0 |
| `num_search_workers` | **4** | Unset in `debug_test.py` |
| `log_search_progress` | unset | |
| `random_seed` | unset | Multi-worker search is not bit-reproducible |
| Other CP-SAT knobs | none | |

Status map: `OPTIMAL`, `FEASIBLE`, `INFEASIBLE`, `UNKNOWN` → `"TIMEOUT"`. Wall time returned as `solve_time_seconds` includes model build (`t0` at the start of `generate()`).

---

## 4. Empirical benchmarks

### 4.1 Method

- **Engine:** production `TimetableEngine` (same variable/constraint/objective code as the API).
- **Instrumentation:** after `_apply_objective`, read `len(self.variables)` and `len(model.Proto().constraints)`; solve with the production 30 s / 4-worker parameters; record `solver.WallTime()`, `ObjectiveValue()`, `BestObjectiveBound()`, `NumBranches()`, `NumConflicts()`.
- **Repeats:** 5 independent runs (Tiny–Medium), 3 runs (Large / overflow / infeasible). Mean and population standard deviation of **end-to-end** wall time (build + solve).
- **Host:** Windows 10, 13th Gen Intel Core i7-1360P (12 cores / 16 threads), 16 GB RAM, CPython 3.11.9, OR-Tools **9.11.4210** (local venv; `requirements.txt` pins 9.15.6755).
- **Quality metrics** are computed **post-hoc** from the expanded hourly schedule. Idle gaps and Jain’s index are **not** in the CP objective; they describe the schedule the solver happened to return.

**Dataset origins**

| Label | Origin | Scale tag |
|---|---|---|
| Smoke | `backend/smoke_test.py` | Tiny (in-repo) |
| Preset A | `frontend/app/dashboard/page.tsx` demo seed “[A] Perfect Fit” | Small (in-repo) |
| Master SATIS | `backend/test_dataset.py` | Medium (in-repo) |
| Preset A × 4 shared | Constructed: 4 disjoint student/faculty copies of Preset A sharing 8 theory + 4 lab rooms | Large |
| Preset A × 4 disjoint | Same copies with private rooms per copy | Large-Independent |
| Preset A × 8 shared | 8 copies, same 12 shared rooms | X-Large |
| Preset B | Dashboard “[B] Overflow” (engine-direct; API validator would 400) | Small-Overflow |
| Preset C | Dashboard “[C] Infeasible” | Tiny-Infeasible |

No on-disk CSV/JSON fixtures exist. Pytest uses 1-faculty micro instances (39 tests, all passing in 3.59 s on this host). There is **no** greedy, genetic, or backtracking baseline in the repository.

Archived prior run (`archived_scripts.md`, master dataset): `OPTIMAL`, 1.8 s, 2 560 variables, 23 events, 35 classes, score 100. This audit reproduces the same variable count and closes faster (0.95 s mean), consistent with a faster CPU and/or OR-Tools minor version.

### 4.2 Computational performance

Wall time = model construction + `CpSolver.Solve`. “CP-SAT wall” is `solver.WallTime()` only. RSS is **process-cumulative** in a single Python process (later rows include earlier models); treat X-Large RSS ≈ 238 MB as an observed process ceiling, not an isolated per-instance peak. `tracemalloc` measures Python heap only and **under-counts** native OR-Tools memory.

| Instance | Bool vars | Proto constraints | Status | Obj | Gap | Wall mean (s) | Wall sd (s) | CP-SAT wall mean (s) | Branches | Conflicts | Process RSS after (MB) |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Smoke | 560 | 416 | OPTIMAL | 0 | 0 % | 0.1615 | 0.0080 | 0.0277 | 317 | 1 | 89 |
| Preset A | 1 960 | 1 047 | OPTIMAL | 0 | 0 % | 0.4338 | 0.0082 | 0.1097 | 4 413 | 5 | 94 |
| Master SATIS | 2 560 | 855 | OPTIMAL | 0 | 0 % | 0.9474 | 0.0208 | 0.3186 | 6 825 | 2 | 97 |
| A×4 shared | 18 560 | 6 100 | OPTIMAL | 0 | 0 % | 5.8119 | 0.0266 | 2.7533 | 43 286 | 34 | 149 |
| A×4 disjoint | 31 360 | 9 108 | OPTIMAL | 0 | 0 % | 11.2356 | 0.1964 | 5.5554 | 91 364 | 114 | 219 |
| A×8 shared | 37 120 | 11 720 | OPTIMAL | 0 | 0 % | 12.2934 | 0.0824 | 5.4428 | 96 426 | 133 | 238 |
| Preset B overflow | 970 | 725 | OPTIMAL | 600 | 0 % | 0.2846 | 0.0136 | 0.0764 | 1 949 | 0 | — |
| Preset C | 100 | 105 | INFEASIBLE | — | — | 0.0217 | 0.0003 | 0.0028 | 0 | 0 | — |

Variance is small (coefficient of variation < 5 % on Tiny–Medium, < 2 % on shared Large/X-Large). All feasible runs hit the **proven optimal** bound; the 30 s limit was never binding.

Preset C diagnosis (engine `_diagnose`, 22 ms): `FACULTY_OVERLOADED` (16 h demand > 8 h cap) and `FACULTY_NO_TIME` (16 h > 10 h remaining shift).

### 4.3 Schedule quality and fairness (post-hoc)

Shift “preference” in this codebase is a **hard window**. Satisfaction is therefore 100 % on every feasible run by HC-1, not by a soft \(\lambda\). Morning share uses hours strictly before that day’s lunch; afternoon is strictly after. Late-slot share is occupied hours whose clock time lies in \(S_{\text{late}}\) (may be the second hour of an unpenalised start).

Jain’s index is computed on **assigned** weekly hours (solver cannot reallocate workloads across faculty). Master-dataset unfairness (min 2 h / max 9 h) is an **input** property of `test_dataset.py`.

Idle gap = missing college slots strictly between a person’s first and last class that day, excluding lunch. Compactness is **not** optimised.

Lab-tag compliance = fraction of scheduled hours belonging to workloads with `required_tags` whose assigned room contains every tag. Ghost hours fail. Consecutive laboratory blocks are **100 % intact by construction** of the start Boolean; a post-hoc “run length” scan under-counts when two independent 1-hour lectures of the same subject land adjacently, so that scan is omitted from the headline table.

| Instance | Shift compliance | Instructors fully in window | Morning hour share | Late occupied-hour share | Hours mean ± sd | Jain \(J\) | Faculty idle gap (h/day) | Group idle gap (h/day) | Room-slot utilisation | Lab-tag match | Ghost hour share | Score |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Smoke | 100 % | 100 % | 75.0 % | 12.5 % | 4.00 ± 0.00 | 1.000 | 0.50 | 1.50 | 5.0 % | n/a (0 tagged) | 0 % | 100 |
| Preset A | 100 % | 100 % | **100 %** | **0 %** | 6.80 ± 0.98 | 0.980 | 1.00 | 1.00 | 17.0 % | **100 %** (8 h) | 0 % | 100 |
| Master SATIS | 100 % | 100 % | 74.3 % | 8.6 % | 5.83 ± 2.85 | 0.807 | 0.50 | 0.54 | 21.9 % | n/a | 0 % | 100 |
| A×4 shared | 100 % | 100 % | **100 %** | **0 %** | 6.80 ± 0.98 | 0.980 | 0.67 | 0.54 | 28.3 % | **100 %** (32 h) | 0 % | 100 |
| A×8 shared | 100 % | 100 % | **100 %** | **0 %** | 6.80 ± 0.98 | 0.980 | 0.66 | 0.61 | **56.7 %** | **100 %** (64 h) | 0 % | 100 |
| Preset B | 100 % | 100 % | 72.2 % | 27.8 % | 7.20 ± 3.66 | 0.795 | 0.90 | 1.67 | 20.0 % | **25 %** (16 tagged h) | **33.3 %** | 34 |

Interpretation:

- Weight \(\lambda_{\text{late}}=2\) is strong enough that Preset A and all of its clones place **every** hour before lunch (objective 0 ⇒ no late *starts*; lunch hour 13 is itself forbidden).
- Master SATIS lunch 13 is **outside** `time_slots`, so 14:00 is legal and unpenalised; 25.7 % of hours fall in the afternoon and 8.6 % occupy late clock hours as the second half of a 14:00 start.
- Preset B: three Dual_Screen labs × 2-hour blocks = 6 ghost starts × 100 = objective 600; 12 overflow hours; tag match 4/16 = 25 % (only the `Computer_Lab` CS Lab succeeds).
- Room utilisation is low on small instances because the week grid is large relative to demand (SATIS master density ≈ 22 %). It rises to 56.7 % at 40 faculty / 12 rooms without losing optimality.

### 4.4 Tests and CI (not performance)

| Suite | Result |
|---|---|
| `backend/tests/test_engine.py` + `test_engine_comprehensive.py` | **39 passed in 3.59 s** (this host, pytest 9.0.3) |
| CI job `backend-tests` | `pytest tests/ -v --tb=short` on Python 3.11 |
| CI job `frontend-typecheck` | Node 20, `npx tsc --noEmit` |
| Not in CI | `frontend/tests/logic.test.mjs`, `test_dataset.py`, smoke, SQL/RLS, this benchmark |

Covered behaviours: ghost-room injection, online bypass, faculty/room/shift/blocked/fatigue constraints, tag matching, consecutive pairing, infeasibility, auto-heal, lunch exclusion.

### 4.5 Baseline comparison

The repository contains **no** second algorithm. Claims of speedup versus “manual spreadsheet scheduling” are therefore **not** an A/B measurement inside this tree.

A conservative external comparison, labelled as such:

- University timetable construction is commonly budgeted at **one to three working weeks** of coordinator time (order \(10^5\)–\(10^6\) seconds of human attention) for a departmental grid.
- ShiftSync closed the in-repo SATIS master instance in **0.95 s** (proven optimal) and a 40-faculty / 37 k-variable grid in **12.3 s**.
- Order-of-magnitude wall-clock ratio versus a 2-week (10 working day) human campaign: \(\sim 10^5\). This is **not** a controlled human-subject study; it is a lower bound on automation value given that the machine produces a conflict-free, tag-feasible, shift-feasible assignment the human process is also trying to produce.

What the solver does **not** replace: CSV cleaning, pedagogical judgement, and the manual room assignment of ghost overflow.

---

## 5. Key conference highlights (data-backed)

These five claims are supported by the inspected source and the tables above. Marketing copy that is **not** supported is listed immediately afterwards so it is not repeated on a slide.

1. **Proven-optimal CP-SAT at departmental and multi-department scale.** Every feasible instance, including a constructed 40-faculty / 80-workload / 37 120-Boolean model, returned `OPTIMAL` with gap 0 % inside the 30 s budget (12.29 ± 0.08 s end-to-end at the large end; 0.43 s for the 5-faculty demo seed).

2. **Nine families of hard academic constraints in one Boolean start-hour encoding**, including parent–child batch exclusion and consecutive laboratory occupancy without interval variables. 39/39 unit tests pass; HC-5/HC-4/HC-6 are explicit `sum(vars) <= 1` at every occupied hour.

3. **Ghost-room degradation instead of a hard fail when physical rooms are missing a tag** (engine path): Preset B is still `OPTIMAL` at objective 600 in 0.28 s, with a numeric score drop 100 → 34 and a 33 % ghost-hour share, rather than `INFEASIBLE`. *(Caveat for the talk: the HTTP validator currently blocks this path with 400.)*

4. **Human-readable infeasibility in 22 ms**, not an opaque solver dump: Preset C is proven `INFEASIBLE` and `_diagnose()` names `FACULTY_OVERLOADED` and `FACULTY_NO_TIME` with numeric slack. This is a heuristic core, not a CP-SAT IIS.

5. **100 % hard shift compliance and 100 % lab-tag match whenever a matching room exists**, measured on every feasible non-overflow run, with the late-start penalty strong enough to push Preset A and all of its clones to a 100 % morning (pre-lunch) timetable at objective 0.

**Do not claim from this repository:** “500+ timetables generated”, “30+ institutions”, “42 s average generation”, “millions of constraints in under 60 seconds”, student-facing RLS roles, Morning/Afternoon *soft* preferences, idle-gap optimisation, load-fairness optimisation, or a genetic/greedy baseline. Those either are hardcoded UI strings or are not implemented.

---

## 6. Implementation gaps relevant to a methods paper

Stating these prevents over-claiming and defines follow-on work.

| Topic | Fact in code |
|---|---|
| Soft preferences | Only ghost (100) and late-start (2). No \(\lambda\) for compactness, fairness, or named shifts. |
| Fairness | Workload hours are an input. HC-3 is a cap, not a balance term. |
| Room capacity | Stored and validated as `gt=0`; never used in CP-SAT. |
| Custom rules | Schema documents `RESTRICT_TIME` / `FORCE_ROOM`; engine implements `FORCE_PIN` only. |
| IIS | No assumption literals; diagnostics are payload arithmetic. |
| Async solving | Blocking `Solve()` on the ASGI thread. |
| Validator vs ghost room | Tag mismatch 400s the API before overflow can fire. |
| `MODEL_INVALID` | Unmapped. |
| Student role | Present in SQL enum; absent in UI and RLS. |
| Substitute search API | Shift filter only; ignores the computed timetable. |
| PDF | Browser print dialog, not a PDF library. |
| `.ics` | Single week in March 2024, no recurrence; Google push *does* use weekly `RRULE`. |
| OR-Tools pin vs local venv | 9.15.6755 declared; 9.11.4210 measured here. |

---

## 7. Reproducibility

```bash
git checkout 94b105a9e40cbc184e8e8e0672a8b2a78b982bdb
cd backend
python -m venv venv && venv/Scripts/activate   # or source venv/bin/activate
pip install -r requirements.txt pytest
pytest tests/ -v --tb=short
python test_dataset.py          # master SATIS instance
python smoke_test.py            # tiny instance
```

CI: `.github/workflows/ci.yml` (pytest + `tsc --noEmit`).

Instrument the production engine by calling `_create_variables` / `_apply_hard_constraints` / `_apply_objective`, then:

```python
n_vars = len(engine.variables)
n_cons = len(engine.model.Proto().constraints)
solver = cp_model.CpSolver()
solver.parameters.max_time_in_seconds = 30.0
solver.parameters.num_search_workers = 4
status = solver.Solve(engine.model)
```

Quality metrics in Section 4.3 use the hourly `schedule` list (`faculty_id`, `day`, `time_slot`, `room`, `workload_id`, `needs_room_assignment`).

---

## Appendix A — Compact architecture diagram (as implemented)

```text
┌──────────────────────────────────────────────────────────────┐
│ Next.js 16 App Router  ·  React 19.2.3  ·  TS 5.9.3          │
│ Tailwind 4.3 + shadcn/Radix  ·  custom <table> timetable     │
│ Supabase SSR cookie session  ·  no Redux/RQ/SWR              │
│ BFF: /api/generate  /api/readiness  /api/calendar/push       │
└──────────────────────────┬───────────────────────────────────┘
                           │ JSON GenerationPayload
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ FastAPI 0.136.1  +  Uvicorn 0.47  ·  Python 3.11             │
│ POST /api/v1/generate  (synchronous CP-SAT, 30 s, 4 workers) │
│ Pydantic GenerationPayload  ·  validator  ·  diagnostics     │
│ OR-Tools CpModel  x[f,w,r,d,s]  ∈ {0,1}                     │
└──────────────────────────┬───────────────────────────────────┘
                           │ matrix_data JSONB
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ Supabase PostgreSQL  ·  RLS by institution_id                │
│ institutions · profiles · faculty_settings · rooms           │
│ workloads · generated_timetables · substitute_requests       │
│ notifications · constraint_templates  (+ app substitutions)  │
└──────────────────────────────────────────────────────────────┘
```

---

*End of audit. All quantitative solver rows were measured on the stated host against commit `94b105a`. Architectural statements cite the files named in each section; they do not rely on README badges or landing-page copy.*
