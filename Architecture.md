# DeployConf Architecture

This document describes the containerized architecture, request flow, service configuration, and database schema for **DeployConf**.

## System Overview

DeployConf is composed of three Docker services managed via `docker-compose.yml`:

1. **`deployconf-frontend` (`deployconf_frontend`)** — NGINX web server and reverse proxy.
2. **`deployconf-backend` (`deployconf_backend`)** — FastAPI + Uvicorn microservice backed by SQLAlchemy.
3. **`db` (`deployconf_database`)** — PostgreSQL 16 database instance.

```mermaid
flowchart LR
    Browser["User Browser"] -->|":9648 (HTTP)"| Nginx["deployconf_frontend\n(NGINX :80)"]
    Nginx -->|"GET / (Static HTML/CSS/JS)"| Static["/usr/share/nginx/html"]
    Nginx -->|"Proxy /api/* -> :3892"| Backend["deployconf_backend\n(FastAPI / Uvicorn :3892)"]
    Backend -->|"SQLAlchemy / psycopg2 :5432"| DB[("deployconf_database\n(PostgreSQL 16 :5432)")]
```

## Services & Networking

All services run on the default Docker Compose bridge network, allowing internal DNS resolution by service name (`deployconf-backend`, `db`).

| Service | Container Name | Base Image | Internal Port | Host Port |
| :--- | :--- | :--- | :--- | :--- |
| `deployconf-frontend` | `deployconf_frontend` | `nginx:stable-alpine3.24` | `80` | `9648` |
| `deployconf-backend` | `deployconf_backend` | `python:3.11.16-slim-trixie` | `3892` | `4000` |
| `db` | `deployconf_database` | `postgres:16.15-alpine3.24` | `5432` | `5432` |

## Request Flow

### 1. Frontend & Reverse Proxy (`frontend/nginx.conf`)
- Requests to `/` serve static files from `/usr/share/nginx/html` (`index.html`, `style.css`, `app.js`, `assets/`, `favicon.ico`).
- Requests to `/api/` are proxied to `http://deployconf-backend:3892` with `Host` and `X-Real-IP` headers preserved. This avoids cross-origin issues for browser requests and keeps the backend behind a single entry point on port `9648`.

### 2. Registration Flow (`POST /api/register-for-conference`)
1. The user submits `attendeeFullName`, `attendeeEmail`, and `attendeeTechRole` from the frontend form (`frontend/app.js`).
2. NGINX forwards `POST /api/register-for-conference` to `deployconf-backend:3892`.
3. FastAPI validates the payload with Pydantic (`CreateAttendeeForm`).
4. The backend generates a registration ID (`DConf-<6-char hex>`) and inserts a `ModelOfAttendees` record into PostgreSQL.
5. Responses:
   - `201 Created`: Returns `DConfAPIResponse` (`gen_reg_ID`, `attendeeFullName`, `attendeeEmail`, `attendeeTechRole`, `confirmationMessage`).
   - `409 Conflict`: Returned if `email_add` violates the unique constraint (`IntegrityError`).
   - `500 Internal Server Error`: Returned on unexpected database errors.

### 3. Health Check Flow (`GET /api/health`)
- Executes `SELECT 1` against PostgreSQL via SQLAlchemy to verify database connectivity.
- Checks free disk space on `/` using `shutil.disk_usage("/")` (flags degraded if `< 0.25 GB` free).
- Returns `200 OK` (`status: "healthy"`) or `503 Service Unavailable` (`status: "unhealthy"`).

## Database Schema

On startup, `deployconf-database-api.py` runs `BASE.metadata.create_all(bind=database_engine)` to ensure the table exists.

**Table:** `deployconf-attendees`

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | `PRIMARY KEY`, indexed | Auto-incrementing row ID |
| `reg_id` | `String(32)` | `UNIQUE`, `NOT NULL`, indexed | Format: `DConf-XXXXXX` |
| `name` | `String(220)` | `NOT NULL` | Attendee full name |
| `email_add` | `String(275)` | `UNIQUE`, `NOT NULL`, indexed | Normalized lowercase email |
| `tech` | `String(95)` | `NOT NULL` | Selected technical role |
| `time_created` | `DateTime` | Default: UTC timestamp | Registration timestamp |

### Connection Handling
`backend/database.py` constructs the SQLAlchemy connection URL using `sqlalchemy.URL.create(...)` with environment variables (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`) and `pool_pre_ping=True` to safely handle special characters in credentials and stale connections.
