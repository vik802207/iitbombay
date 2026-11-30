# Architecture & Engineering Decisions (`DESIGN.md`)

## 1. Interpretation of the Brief

The system models a deterministic 5×5 shuttle-served pallet warehouse:
- **Floor layout (`A1`–`E5`):** Columns `A`–`E` and rows `1`–`5` form 25 cells. `A1` is the transient transfer dock where pallets enter on **Load** and exit stock on **Unload** without requiring a separate tray-clear action. The remaining 24 cells (`B1`–`E5`) are single-pallet storage locations.
- **Immediate completion:** Shuttle transfers are modeled as atomic database transactions (`A1 -> slot` on Load, `slot -> A1 -> exit` on Unload), recording an immutable movement log and keeping shuttle state (`SH-01`) persisted in the database.
- **Strict RBAC:** Permissions are enforced both by DRF permission classes on the backend and by route/UI gating on the frontend:
  - `ADMIN`: Full access (map, shuttle, auditor dashboard, load/unload, user CRUD, password resets, role changes, access disable/enable).
  - `AUDITOR`: Read-only access to the map, pallet details, shuttle status, and auditor dashboard (`403 Forbidden` on Load/Unload and User Admin).
  - `TECHNICIAN`: Map, pallet details, shuttle status, and Load/Unload operations (`403 Forbidden` on Auditor Dashboard and User Admin).

## 2. Architecture & Data Model

### Backend (`wms-api` — Django 5.1 + DRF + SimpleJWT)
- **`accounts.User`** (custom `AbstractUser`): Stores `role` (`ADMIN`, `AUDITOR`, `TECHNICIAN`) and `token_version` (`PositiveIntegerField`).
- **`warehouse.Location`**: 25 seeded coordinates (`code` `A1`..`E5`, `column`, `row`, `kind` = `TRANSFER` | `STORAGE`).
- **`warehouse.Shuttle`**: Database-backed telemetry for `SH-01` (`identifier`, `status`, `battery_percent`, `last_location_code`, `updated_at`).
- **`warehouse.Pallet`**: Cargo record (`pallet_number`, `barcode`, `item_name`, `quantity`, `status` = `STORED` | `UNLOADED`, `loaded_at`, `loaded_by`, `unloaded_at`, `unloaded_by`) linked to `Location` via a nullable `OneToOneField`.
  - Using a nullable `OneToOneField` (`location = OneToOneField(Location, null=True, ...)`) enforces **at most one active pallet per storage location at the database schema level**, while setting `location = None` and `status = UNLOADED` preserves historical audit records.
  - A partial `UniqueConstraint` (`unique_stored_pallet_number`) prevents two `STORED` pallets from sharing the same `pallet_number` simultaneously while allowing a previously unloaded pallet number to re-enter later.
- **`warehouse.WarehouseMovement`**: Append-only audit log capturing every `LOAD` and `UNLOAD` route (`A1 -> B2` or `B2 -> A1`), operator, and timestamp.
- **`warehouse.DailyOccupancySnapshot`**: Stores daily `(date, occupied_count, free_count, is_synthetic)` records for the 7-day auditor chart.

### Frontend (`wms-ui` — React 18 + TypeScript + Vite + Material UI)
- Responsive layout using MUI `AppBar`, `Drawer` on mobile viewports, and a CSS Grid 5×5 floor (`repeat(5, minmax(0, 1fr))`) that scales cleanly down to `390px` mobile screens.
- Each grid tile conveys state via **color + icon + explicit text** (`TRANSFER`, `FREE`, `OCCUPIED` + pallet number) so color is never the sole indicator.
- **Live sync:** `WarehouseMapPage` polls `GET /api/warehouse/map/` every **2.5 seconds** while the browser tab is visible (and refreshes immediately on `visibilitychange` and after every Load/Unload mutation), keeping separate sessions synchronized well within the 5-second target.

## 3. Key Engineering Decisions & Trade-offs

1. **Bearer JWT with `token_version` revocation vs. cookie sessions**
   - *Decision:* `Authorization: Bearer <token>` via `djangorestframework-simplejwt`, paired with a `token_version` claim checked by `VersionedJWTAuthentication` and `CustomTokenRefreshSerializer`.
   - *Why:* Cross-origin deployments (e.g., UI and API on different domains) and multi-port local evaluation (`127.0.0.1:<ui_port>` -> `127.0.0.1:<api_port>`) avoid third-party cookie / `SameSite=None; Secure` issues on `http://127.0.0.1`. Storing `token_version` on `User` solves the usual stateless-JWT revocation drawback: when an Admin disables an account, changes its role, or resets its password, `token_version` increments and existing tokens are rejected immediately with `401`.
   - *Trade-off:* Adds one primary-key user lookup per authenticated request (already required by DRF `JWTAuthentication`).

2. **Polling (2.5s) vs. WebSockets / SSE**
   - *Decision:* Periodic polling (`2500 ms`) with `document.visibilityState` pause when hidden.
   - *Why:* Meets the 5-second cross-session sync requirement without requiring Redis/Channels/ASGI infrastructure on free-tier hosting, and keeps local execution compatible with `python manage.py runserver --noreload`.
   - *Trade-off:* Up to 2.5s latency between external changes and UI updates when idle, plus small background GET requests while active.

3. **Definition of the 7-Day Historical Occupancy Chart**
   - *Definition:* Each bar pair represents `(occupied_count, free_count)` out of the 24 storage slots (`occupied_count + free_count = 24`; transfer point `A1` is excluded).
   - *Past 6 days (`today - 6d` .. `today - 1d`):* Seeded reproducibly by `seed_demo` (`10, 12, 11, 14, 15, 13` occupied) as end-of-day sample snapshots (`is_synthetic = True`).
   - *Today (`date == today`):* Computed dynamically from live `STORED` pallets (`is_synthetic = False`) and synchronized on every `Load`, `Unload`, and `AuditorDashboard` fetch. Thus, performing stock operations today immediately updates both the live summary cards and today's rightmost chart bar.

4. **Validation, Concurrency & Safeguards**
   - **Location & capacity guards:** `A1` is excluded from the Load dialog dropdown and rejected with `400` on the API (`load_pallet_to_location` / `unload_pallet_from_location`).
   - **Atomic concurrency checks:** Both Load and Unload run inside `@transaction.atomic` with `select_for_update()` on the `Location` row (and `Pallet` row on Unload). Concurrent requests targeting the same slot or active pallet number receive `409 Conflict` with a clear message instead of overwriting stock.
   - **Admin self-lockout guardrails:** Administrators cannot deactivate, delete, or demote themselves, and the API blocks disabling/demoting/deleting the last active `ADMIN` account.
   - **Barcode uniqueness choice:** `pallet_number` must be unique among currently `STORED` pallets, whereas `barcode` is required non-empty without global uniqueness so multiple pallets of the same SKU/product barcode can be stored simultaneously.

5. **Deferred Work & Known Limitations**
   - **SQLite write-locking:** Under heavy concurrent writes, SQLite locks at the database level; PostgreSQL is recommended (and configured via `DATABASE_URL`) for multi-user hosted deployments.
   - **Shuttle telemetry:** `Shuttle` battery percentage and status (`ONLINE`, `88%`) are persisted in the database and updated with `last_location_code` on movements, without battery drain simulation or physical PLC communication (as scoped by the brief).
   - **Pagination:** Stored pallets and recent movements (latest 50) render without server-side pagination, which is sufficient for a 24-slot warehouse.
