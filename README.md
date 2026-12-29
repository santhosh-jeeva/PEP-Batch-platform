# PEP-HOPE Platform

End-to-end **Student Selection, Eligibility Evaluation, Merit Ranking, Training Batch Allocation, Admin Approval & AI Readiness Insights Platform**.

## Architecture

```
PEP-HOPE platform/
├── frontend/     React 19 + Vite Admin Dashboard (port 5173)
├── backend/      Node.js + Express 5 + Supabase REST API (port 5000)
├── ai-service/   Python Flask AI Recommendation & Cohort Analytics (port 5001)
└── database/     CSV datasets, preparation/validation scripts, design doc & schema.sql
```

## Features

- **Dashboard Overview**: Live KPIs, 4-stage pipeline tracker, program demand vs capacity bars, department distribution, top-5 ranked students, and recent audit activity.
- **Student Directory**: Search, filter (department, year, internship, eligibility), sort, paginate, export CSV, and click any student to inspect their complete profile & AI domain-fit analysis modal.
- **Eligibility Rule Engine**: Configurable thresholds (default: CGPA ≥ 7.0, Attendance ≥ 75%, Avg Assessment ≥ 50), live pass/fail reasons, filter tabs, and CSV export.
- **Merit Rankings**: Configurable weighted formula (default: Coding 40% + DSA 30% + Aptitude 20% + CGPA×10 10%), Top-3 podium highlight, leaderboard with inline score bars, and CSV export.
- **Training Batch Allocation**: Rank-ordered, capacity-aware allocation engine with batch utilization cards, safe clear-proposed reset dialog, unallocated student alerts, and CSV export.
- **Approvals & Audit Logs**: Single and bulk Approve/Reject queue with reviewer tracking, remarks, decision history tab, and complete audit log trail.
- **AI Insights & Domain-Fit Service**: Python Flask microservice (`ai-service/`) computing placement readiness scores, readiness tiers, top-5 program fit scores, skill-gap coaching tips, eligibility bottleneck analysis, and department readiness leaderboards. Includes automatic built-in JS fallback in `backend/aiClient.js` if the Python service is offline.

## Quick Start

### 1. Start Backend (`http://localhost:5000`)

Ensure `backend/.env` contains `SUPABASE_URL`, `SUPABASE_KEY`, and `PORT=5000` (optionally `AI_SERVICE_URL=http://localhost:5001`).

```powershell
cd backend
npm install
npm start
```

### 2. Start AI Service (`http://localhost:5001`) — Optional

```powershell
cd ai-service
pip install -r requirements.txt
python app.py
```

### 3. Start Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm install
npm run dev
```

## Verification & Tests

- **AI Service unit tests**: `cd ai-service; python -m pytest -v`
- **Backend syntax check**: `cd backend; npm test`
- **Frontend build & lint**: `cd frontend; npm run build; npm run lint`

## Key API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/dashboard/summary` | Live KPIs, batches, programs, top ranked, recent logs |
| `GET` | `/api/students` | Searchable, filterable, sortable, paginated student records |
| `GET` | `/api/students/:id` | Full student profile + AI domain-fit recommendation |
| `GET` | `/api/eligibility` / `/api/eligibility/count` | Eligibility results & count |
| `POST` | `/api/eligibility/evaluate` | Evaluate students with configurable thresholds |
| `GET` | `/api/rankings` | Paginated merit rankings joined with student & score info |
| `POST` | `/api/rankings/generate` | Generate rankings with configurable weights |
| `GET` | `/api/programs` & `/api/batches` | Programs & batches with live occupancy |
| `POST` | `/api/allocations/generate` | Generate proposed allocations respecting capacity |
| `DELETE` | `/api/admin/allocations/proposed` | Clear unreviewed proposed allocations |
| `GET` | `/api/admin/allocations` | Enriched allocations list |
| `POST` | `/api/admin/allocations/:id/decision` | Approve/reject single allocation |
| `POST` | `/api/admin/allocations/bulk-decision` | Bulk approve/reject proposed allocations |
| `GET` | `/api/approvals` & `/api/audit-logs` | Decision history & system audit trail |
| `GET` | `/api/ai/health`, `/api/ai/insights`, `/api/ai/recommend/:studentId` | AI engine health, cohort analytics & student recommendations |
