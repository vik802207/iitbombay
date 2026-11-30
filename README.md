# ShuttleWMS — Backend API (`wms-api`)

Django REST Framework API for the 5×5 Shuttle Warehouse Management System.

- **Supported Python version:** Python 3.12 (tested on Python 3.12.10)
- **Framework:** Django 5.1, Django REST Framework 3.16, SimpleJWT, django-cors-headers

## Features & Endpoints

- `GET /health/` (and `GET /`): Unauthenticated readiness check verifying database connectivity (`{"status": "ok"}`).
- `POST /api/auth/login/`: JWT login returning `access`, `refresh`, and `user` (`id`, `username`, `role`, `is_active`).
- `POST /api/auth/refresh/`: Refresh access token (rejects deactivated users or stale `token_version`).
- `GET /api/auth/me/`: Return authenticated user profile.
- `GET /api/warehouse/map/`: Full 25-cell 5×5 floor (`A1` transfer point + 24 storage slots `B1`–`E5`), occupancy summary, and shuttle status (all authenticated roles).
- `POST /api/warehouse/load/`: Palletize at `A1` and transfer to a free storage location (`TECHNICIAN`, `ADMIN`).
- `POST /api/warehouse/unload/`: Return a stored pallet to `A1` and remove it from stock (`TECHNICIAN`, `ADMIN`).
- `GET /api/shuttle/`: Database-backed shuttle identifier, status, and battery percentage (all authenticated roles).
- `GET /api/auditor/dashboard/`: Current occupancy summary, 7-day occupancy/free history, stored pallets, and movement ledger (`AUDITOR`, `ADMIN`).
- `/api/users/` & `/api/users/{id}/reset-password/`: User creation, role assignment, access removal (`is_active`), password reset, and deletion (`ADMIN` only).

## How to Run Locally (SQLite)

### Option A: Windows PowerShell

```powershell
# 1. Create and activate virtual environment (first time only)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 2. Configure SQLite, CORS, and disposable demo credentials (placeholders below)
$env:SQLITE_PATH = ".\db.sqlite3"
$env:DJANGO_ALLOWED_HOSTS = "127.0.0.1,localhost"
$env:CORS_ALLOWED_ORIGINS = "http://127.0.0.1:5173,http://localhost:5173"
$env:EVAL_ADMIN_USERNAME = "demo_admin"
$env:EVAL_ADMIN_PASSWORD = "<disposable-admin-password>"
$env:EVAL_AUDITOR_USERNAME = "demo_auditor"
$env:EVAL_AUDITOR_PASSWORD = "<disposable-auditor-password>"
$env:EVAL_TECHNICIAN_USERNAME = "demo_technician"
$env:EVAL_TECHNICIAN_PASSWORD = "<disposable-technician-password>"

# 3. Apply migrations, seed demo accounts + 5x5 grid + 7-day history, and start API
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

### Option B: Linux / macOS (bash)

```bash
# 1. Create and activate virtual environment (first time only)
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Configure SQLite, CORS, and disposable demo credentials (placeholders below)
export SQLITE_PATH="./db.sqlite3"
export DJANGO_ALLOWED_HOSTS="127.0.0.1,localhost"
export CORS_ALLOWED_ORIGINS="http://127.0.0.1:5173,http://localhost:5173"
export EVAL_ADMIN_USERNAME="demo_admin"
export EVAL_ADMIN_PASSWORD="<disposable-admin-password>"
export EVAL_AUDITOR_USERNAME="demo_auditor"
export EVAL_AUDITOR_PASSWORD="<disposable-auditor-password>"
export EVAL_TECHNICIAN_USERNAME="demo_technician"
export EVAL_TECHNICIAN_PASSWORD="<disposable-technician-password>"

# 3. Apply migrations, seed demo accounts + 5x5 grid + 7-day history, and start API
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

Verify the API is running by visiting `http://127.0.0.1:8000/health/` (returns `{"status": "ok"}`).

Then start the React frontend in a separate terminal (see the `wms-ui` README), open `http://127.0.0.1:5173/login`, and sign in with `demo_admin`, `demo_auditor`, or `demo_technician` using the disposable passwords you supplied in `EVAL_*`.

## Idempotent Seeding (`seed_demo`)

`python manage.py seed_demo`:
1. Reads `EVAL_ADMIN_*`, `EVAL_AUDITOR_*`, and `EVAL_TECHNICIAN_*` environment variables and creates/updates those three accounts without modifying or duplicating other user accounts.
2. Initializes the 25 floor locations (`A1`–`E5`) and shuttle `SH-01` if absent.
3. Seeds 6 initial synthetic pallets **only when the pallet and movement tables are empty**, so repeating `seed_demo` never overwrites live operational changes or destroys non-demo data.
4. Seeds deterministic occupancy snapshots for the prior 6 days and synchronizes today's snapshot from live stock.

## Running Backend Tests

```bash
python manage.py test accounts warehouse -v 2
```

## Local vs. Hosted Operation

- **Local evaluation:** Uses SQLite (`SQLITE_PATH` if supplied, otherwise `./db.sqlite3`) and Django's development server (`runserver --noreload`).
- **Hosted deployment:** Uses `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT` and PostgreSQL via `DATABASE_URL` so warehouse and account state remain durable across restarts instead of relying on an ephemeral container filesystem.
- **Cold starts:** Free-tier hosted instances may sleep after inactivity and take 20–50 seconds on the first request.
