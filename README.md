# AcadFlow: Unified Academic Platform

> An all-in-one academic intelligence and workflow platform with early-warning risk radar, subject-level attendance planning, and streamlined faculty management.
> **Course:** Full Stack AI Engineering (24CAI0304)

AcadFlow solves the core problem of academic visibility: students discovering attendance shortfalls or assignment bottlenecks when it is already too late. It provides a unified portal where faculty manage schedules, notices, and attendance in one click, students track real-time attendance buffers and plan leaves proactively, and an early-warning ML risk engine flags academic risk for timely intervention.

---

## 🌐 Live Deployment & Mobile App

- **Web App (Vercel):** `https://acad-flow-nine.vercel.app`
- **Backend API (Render):** `https://acadflow-cjp5.onrender.com` (`/docs` and `/api/v1/health/ready`)
- **Database & File Storage (Supabase):** Cloud **PostgreSQL** + private **Supabase Storage** bucket (`acadflow-uploads`), with automatic fallback to local SQLite (`acadflow.db`) and local disk in development.
- **Android Mobile App (Capacitor 9):** Built via [GitHub Actions](.github/workflows/android-apk.yml) (`Build Android APK` → download `acadflow-android-apk` from **Actions → Artifacts**). See [MOBILE_BUILD_GUIDE.md](MOBILE_BUILD_GUIDE.md) for local APK build steps.

---

## 🏛️ Architecture Overview

- **Frontend Client (Web & Mobile):**
  - React 18 (Vite), React Router 6, TanStack Query (React Query v5), Axios.
  - Holst editorial design system (Fraunces serif & Inter sans-serif typography, light paper-grid tokens).
  - Dual layout: full sidebar desktop UI (`>= 768px`) and native-feeling mobile app UI (`< 768px` in `frontend/src/styles/mobile.css`, `MobileStartScreen.jsx`) with 5-tab bottom navigation, bottom sheets, and compact register lists.
  - **Capacitor 9 Android (`frontend/android/`):** Hardware back-button handling, persistent sessions (`@capacitor/preferences`), offline banner (`@capacitor/network`), and native PDF/CSV viewing (`@capacitor/filesystem` + `@capacitor/share`).
- **Backend API:**
  - Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (typed `Mapped[]` style), OpenPyXL.
  - Background async workers (`reminder_worker`, `missed_submission_worker`, `risk_worker`).
- **Data & Persistence:**
  - **Supabase PostgreSQL** (production) with automatic fallback to local **SQLite (`acadflow.db`)** when `USE_POSTGRES=false`.
  - **Supabase Storage** (`backend/app/core/storage.py`) for medical leave certificates, notice PDFs, and assignment files, with local disk fallback.
  - Optional **Redis** & **MongoDB** support with automatic in-memory/SQL fallback.
- **ML / Risk Engine:**
  - Risk scoring & early-warning snapshots with real-time attendance cushion calculations and automated notification dispatch.

---

## 🌟 Key Features & Capabilities

### 1. Faculty Attendance Management
- **Option 1: Direct Roster Checklist (Tick Circles)**
  - View enrolled students for any selected session date.
  - Interactive circular tick buttons: checked (**✓**) for **Present** (green), unchecked for **Absent** (soft red).
  - Bulk actions: *Mark All Present*, *Mark All Absent*, and live student search.
  - Real-time stat chips: `✓ 24 Present (96%)` & `✕ 1 Absent`.
  - **Zero-verification 1-step save**: records attendance and updates risk scores immediately without dry-run preview steps.
- **Option 2: Excel / CSV Spreadsheet Upload**
  - Instant drag-and-drop file ingest.
  - **Improved Template Generation**: downloads `.xlsx` templates pre-filled with enrolled students and session date, featuring native Excel **DataValidation dropdowns** (`Present`, `Absent`) and checkbox compatibility (`TRUE`/`FALSE`, `1`/`0`, `✓`/`✕`, `P`/`A`).

### 2. Student Attendance, Buffer & Impact Preview
- **Subject-Wise Attendance (`/student/attendance`)**:
  - Card-based breakdown of all enrolled subjects with attendance percentages, classes needed (`still_need`), reserve cushion (`buffer`), and supportive status badges.
  - Direct 1-click navigation to per-subject calendar and impact preview.
- **Strict Present / Absent Tracking**:
  - Normalized all attendance strictly to **Present** and **Absent**.

### 3. Leave Requests, Condonation & Interventions
- **Student Leave (`/student/leave`)**:
  - Segmented category selector (**Medical** or **Duty / Event**) with keyboard navigation.
  - **Medical leave** requires a supporting document upload (PDF/JPG/PNG, max 5 MB via `multipart/form-data`).
  - **Duty / Event leave** captures event/duty name (required), club/organisation, and role/duty.
  - Neutral attendance arithmetic: approved leave sessions are excluded from held/total/attended counts.
- **Faculty / Mentor Leave Inbox (`/faculty/leave`)**:
  - Review pending and decided leave submissions from assigned mentees with **Approve** and **Reject** (note required) actions.
- **Dean Condonation Queue (`/dean/condonation`)** & **Intervention Log**:
  - Mentors log structured student interventions (`talk`, `call`, `email`, `referral`, `other`) with follow-up dates and outcomes, and recommend eligible students for condonation review by the Dean.

### 4. Interactive Calendar & Academic Pressure Heatmap (Module F) (`/student/calendar`, `/pressure`)
- **Subject-Level Scoping & Daily Attendance Ratios**:
  - Calendar grid cells and day detail drawers display attendance as exact session ratios (e.g. `3/4 Present`, `1/1 Present`, `0/1 Absent`) and institutional holidays.
- **PRD Module F Pressure Forecast (`GET /api/v1/me/forecast?month=YYYY-MM`)**:
  - Formula: `pressure(day) = sum(due today weights) + 0.5 * sum(D+1..D+3 weights) + (1 if Must attend) + (1 if >= 4 classes)`.
  - Weights: `exam = 4`, `review = 3`, `assignment = 2`, `lab file = 2`, `notice deadline = 1`.
  - Levels: `0 None (0)`, `1 Low (< 3)`, `2 Medium (3 to 5)`, `3 High (6+)`, rendered in a single-hue sequential scale with receipt-style breakdown drawers.

### 5. Assignments, Submissions & Grading (`/student/tasks`, `/student/assignments/:id`, `/faculty/courses/:id/assignments`)
- **Faculty Assignment Publishing & Grading**: Create/edit assignments with deadline collision warnings, optional PDF brief attachment, submission status filtering, file preview, numeric/feedback grading, and audited excuses.
- **Student Tasks & Submissions**: Tabs for **All**, **Overdue**, **Upcoming**, **This Week**, and **Submitted**, PDF brief download, file upload with remove/replace control, timestamped receipts, and version history.

### 6. Targeted Notices, Circulars, Timetable & Notifications
- **Targeted Notices & Live Notifications (`/notices`, `/student/notices`, `/student/notifications`)**: 3-step compose wizard with audience targeting, optional PDF attachment, real-time toast popups, and role-aware deep-linking.
- **Department Circulars (`/circulars`, `/circulars/register`)**: Sequentially numbered official circulars with revision history and read tracking.
- **Timetable Manager (`/student/timetable`, `/faculty/timetable`, `/coordinator/timetable`)**: Weekly schedules with room allocations, non-blocking clash warnings, version publish/restore, and diff notifications.
- **Dean Trends & Admin Console (`/dean/trends`, `/admin`, `/admin/data`)**: Department-wide attendance/risk trends, Excel export, user provisioning, CSV import, risk config, and audit log.

### 7. ML Risk Engine, ONNX & Cloud-Native Deployment
- **ML Serving & Optimization (`ml/`)**: FastAPI inference service, experiment tracking (MLflow), data/concept drift checks, ONNX export, quantization, and latency/throughput benchmarking.
- **Containers, K8s & CI/CD (`deploy/`, `.github/workflows/`)**: Multi-service Dockerfiles, Kubernetes manifests, GitHub Actions CI (`ci.yml`), CD (`cd.yml`), and cloud Android APK builds (`android-apk.yml`).

---

## 📂 Project Structure

```
acadflow/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/   # Modular API routes (attendance, courses, me, notices, timetable, risk)
│   │   ├── core/               # Security, tokens, permissions, database & Supabase Storage helper
│   │   ├── models/             # SQLAlchemy 2.0 declarative database models
│   │   ├── schemas/            # Pydantic v2 request/response schemas
│   │   └── services/           # Business logic (calendar, risk data, csv/excel ingest, notifications)
│   ├── tests/                  # Integration and unit test suites (289 pytest cases)
│   ├── seed_clean_demo.py      # Clean 20-student single-section demo data seeder
│   └── acadflow.db             # Local persistent SQLite fallback database
├── frontend/
│   ├── android/                # Capacitor 9 Android native project
│   ├── src/
│   │   ├── api/                # Axios API client and endpoint service bindings
│   │   ├── app/                # Router configuration and role guards
│   │   ├── components/         # Reusable UI primitives, stat cards, drawers, notification toasts
│   │   ├── features/auth/      # Asymmetric split login UI, ProductScene, SignInCard
│   │   ├── features/landing/   # Desktop landing page & native mobile start screen (splash + slides)
│   │   ├── layouts/            # AppShell (desktop sidebar + mobile topbar/bottom nav)
│   │   ├── pages/              # Role-based pages (student, faculty, dean, coordinator, admin)
│   │   ├── styles/             # Design tokens (tokens.css) and mobile-only rules (mobile.css)
│   │   └── utils/              # Attendance advice helpers & native Capacitor file/runtime utilities
│   ├── vercel.json             # Vercel SPA rewrite configuration
│   └── package.json            # Frontend dependencies & Vitest suite
├── ml/                         # ML training, drift detection, ONNX export/quantization, FastAPI serve
├── deploy/                     # Docker Compose, Kubernetes manifests (base/HPA/canary), Prometheus & Grafana
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Python:** 3.11+
- **Node.js:** 24+ (required by Capacitor 9 CLI for Android sync/builds; 20+ works for web-only dev)
- **Git**

### 2. Backend Setup
```bash
cd backend
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
```

Start the FastAPI development server:
```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
*Note: AcadFlow connects to PostgreSQL if available, and seamlessly falls back to `acadflow.db` (SQLite) if PostgreSQL is not running locally.*

- **Interactive API Documentation:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc Documentation:** [http://localhost:8000/redoc](http://localhost:8000/redoc)

### 3. Frontend Setup
In a new terminal window:
```bash
cd frontend
npm install
npm run dev
```

Open your browser at **[http://localhost:3000](http://localhost:3000)** (or the port Vite outputs).

---

## 👥 Default Demo Accounts

All 4 demo login types use the standard password: `AcadFlow@123` (seeded via `backend/seed_clean_demo.py` with 20 Section A students, 5 subjects, timetable, attendance, leaves, notices, and notifications).

| Login Type | Email | Capabilities |
| :--- | :--- | :--- |
| **Student** | `student@acadflow.edu` | Attendance buffer, calendar ratios, medical/duty leave requests, notices, timetable |
| **Faculty / Mentor** | `faculty@acadflow.edu` | Mark attendance, Excel upload with preview/undo, mentee leave inbox, interventions |
| **Dean / Coordinator** | `coordinator@acadflow.edu` | Condonation queue, department trends & Excel export, targeted notices, timetable editor |
| **Admin** | `admin@acadflow.edu` | System risk configuration, user provisioning, course allocations, audit logs |

To reset and re-seed the local demo database:
```bash
cd backend
python seed_clean_demo.py
```

---

## 🧪 Testing & Code Quality

### Backend Tests (pytest)
```bash
cd backend
pytest tests/ -q
# 289 unit and integration tests passing
```

### Linter (ruff)
```bash
ruff check backend/
```

### Frontend Tests (vitest)
```bash
cd frontend
npx vitest run
```

### Production Build
```bash
cd frontend
npm run build
```

---

## 📄 License
This project was developed for the **Full Stack AI Engineering (24CAI0304)** curriculum. All rights reserved.
