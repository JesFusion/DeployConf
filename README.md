# DeployConf

A containerized registration portal for a DevOps conference, built with a static NGINX frontend, a FastAPI backend microservice, and a PostgreSQL database orchestrated with Docker Compose.

## Features

- **Interactive Registration Portal**: Responsive frontend (`frontend/index.html`, `frontend/style.css`, `frontend/app.js`) with live registration card preview and form validation.
- **REST API**: FastAPI backend (`backend/deployconf-database-api.py`) with Pydantic request/response validation and unique registration ID generation (`DConf-XXXXXX`).
- **Database Persistence**: PostgreSQL storage via SQLAlchemy ORM (`backend/database.py`) with duplicate email protection (`409 Conflict`).
- **Health Monitoring**: Deep `/api/health` endpoint verifying live database connectivity and container disk space.
- **Reverse Proxy**: NGINX (`frontend/nginx.conf`) serves static assets and proxies `/api/` requests to the backend container.

## Tech Stack

- **Frontend**: HTML, CSS, Vanilla JavaScript, NGINX (`nginx:stable-alpine3.24`)
- **Backend**: Python 3.11 (`python:3.11.16-slim-trixie`), FastAPI, Uvicorn, SQLAlchemy, Pydantic, `psycopg2-binary`
- **Database**: PostgreSQL 16 (`postgres:16.15-alpine3.24`)
- **Orchestration**: Docker & Docker Compose

## Project Structure

```text
DeployConf/
├── Dockerfiles/
│   ├── Dockerfile.frontend      # NGINX image serving frontend & reverse proxy
│   ├── Dockerfile.backend       # Python 3.11 FastAPI/Uvicorn image
│   └── Dockerfile.PostgreSQL    # PostgreSQL 16 image
├── assets/
│   └── host-photo.png
├── backend/
│   ├── database.py              # SQLAlchemy engine, session, and ModelOfAttendees
│   ├── deployconf-database-api.py # FastAPI app (/api/health, /api/register-for-conference)
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── nginx.conf               # Static hosting + /api/ proxy to deployconf-backend:3892
├── docker-compose.yml
├── favicon.ico
├── Architecture.md
├── LICENSE
└── README.md
```

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose

### Run with Docker Compose

1. Clone the repository and navigate into the project directory:
   ```bash
   git clone <your-repo-url>
   cd DeployConf
   ```

2. Build and start all services:
   ```bash
   docker compose up -d --build
   ```

3. Verify the containers are running:
   ```bash
   docker ps
   ```

4. Access the application:
   - **Frontend**: `http://localhost:9648`
   - **Backend API (direct)**: `http://localhost:4000`
   - **Health Check (via NGINX)**: `http://localhost:9648/api/health`

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Checks PostgreSQL connectivity (`SELECT 1`) and root disk space. Returns `200` when healthy or `503` when degraded. |
| `POST` | `/api/register-for-conference` | Registers an attendee (`attendeeFullName`, `attendeeEmail`, `attendeeTechRole`), generates a `DConf-XXXXXX` ID, and persists to PostgreSQL (`201 Created`, `409 Conflict` on duplicate email). |

## Inspecting the Database

To query registered attendees inside the running PostgreSQL container:

```bash
docker exec -it deployconf_database psql -U deployconf_conference -d deployconf_database -c 'SELECT * FROM "deployconf-attendees";'
```

## Architecture

See [Architecture.md](Architecture.md) for a detailed breakdown of the service topology, request flow, and database schema.

## License

See [LICENSE](LICENSE).
