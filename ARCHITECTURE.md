# Architecture

DeployConf is a conference-registration page deployed on AWS as two
independently-built, independently-scaled containers (real microservices,
not one image doing both jobs), on EKS, with Terraform-managed
infrastructure and a GitHub Actions pipeline that does the actual
provisioning and deploying.

## System diagram

```
                           ┌───────────────────────────────┐
   Browser ──HTTP────────▶ │  ALB (AWS Load Balancer         │
                           │  Controller, one public URL)    │
                           └───────┬─────────────┬───────────┘
                     "/"           │             │  "/api/*"
                                   ▼             ▼
                         ┌─────────────┐   ┌──────────────────┐
                         │  frontend    │   │     backend       │
                         │  (nginx,     │   │  (Go, net/http,   │
                         │  static)     │   │  IRSA -> DynamoDB)│
                         └─────────────┘   └─────────┬──────────┘
                                                       │
                                          ┌────────────┴────────────┐
                                          │       DynamoDB            │
                                          │   - deployconf-<env>-users│
                                          │   - ..._user-emails (lock)│
                                          └────────────────────────────┘

         Cluster-wide, scraped/shipped out of band:
         - backend emits Prometheus metrics (/metrics) -> kube-prometheus-stack -> Grafana
         - backend + nginx stdout (JSON) -> Filebeat -> Elasticsearch -> Kibana
```

One ALB Ingress does path-based routing so the browser only ever talks to
one hostname: `/` goes to the frontend Service, `/api/*` goes to the
backend Service. That's also why there's no CORS configuration to fight
with in production: same origin, no preflight. (`CORS_ALLOWED_ORIGINS` on
the backend exists only for running the static frontend on its own origin
during local development, e.g. `python3 -m http.server`.)

## Components

| Component | What it is | Where |
|---|---|---|
| Frontend | The DeployConf registration page: static HTML/CSS/vanilla JS, served by nginx (non-root, port 8080) | `frontend/` |
| Backend | Go HTTP API (stdlib `net/http`, no framework) implementing the contract below on top of DynamoDB | `backend/` |
| Infrastructure | VPC, EKS cluster + managed node group, ECR repos, DynamoDB tables, IAM/IRSA, AWS Load Balancer Controller | `infra/terraform/` |
| Orchestration | Kubernetes Deployments/Services/HPAs for both containers, one shared Ingress | `k8s/` |
| CI/CD | Test → provision → build/push → deploy, triggered on push to `main` | `.github/workflows/deploy.yml` |
| Observability | Prometheus + Grafana (metrics), Elasticsearch + Kibana + Filebeat (logs) | `k8s/monitoring/` |

## API contract (frontend ↔ backend)

The original DeployConf zip shipped its own one-off endpoint
(`POST /api/register-for-conference`, fields like `attendeeFullName`,
response field `gen_reg_ID`). `frontend/app.js` has been rewired instead to
the backend's actual, tested, documented contract below: the same contract
this project's backend has had since before DeployConf replaced the
previous frontend, so the backend didn't need a one-off endpoint bolted on
just for this page's original field names.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Liveness check (does not touch DynamoDB) |
| `POST` | `/api/users` | Register a new attendee |
| `GET` | `/api/users` | List all attendees, most-recently-registered first; powers the "Recent submissions" panel |
| `GET` | `/api/users/{id}` | Fetch one attendee record; powers the "inspect" button |
| `DELETE` | `/api/users/{id}` | Delete an attendee record; powers the "delete" button |

**Fields** (`full_name`, `email`, `phone`, `role`, `notes`; strict
snake_case both directions):

| Field | Required | Nullable | Constraints |
|---|---|---|---|
| `id` | server-generated | no | opaque string, e.g. `usr_K3J9X7K2M4`; treat as a black box |
| `full_name` | yes | no | 2–100 characters after trimming |
| `email` | yes | no | valid email, unique case-insensitively |
| `phone` | no | **yes** | free-form string; empty input sends `null`, never `""` |
| `role` | yes | no | one of: `"DevOps Engineer"`, `"Cloud Architect"`, `"Software Engineer"`, `"System Administrator"`, `"Other"`; matches `<select id="techRole">` in `frontend/index.html` exactly |
| `notes` | no | **yes** | max 500 characters; empty input sends `null`, never `""` |
| `created_at` | server-generated | no | ISO-8601 UTC, e.g. `2026-12-04T14:30:00Z` |

**Status codes:** `201` create / `200` read / `204` delete success;
`404` unknown id; `409` duplicate email; `422` validation failure, body
`{"detail": [{"loc": ["body", "<field>"], "msg": "...", "type": "..."}]}`
(FastAPI/Pydantic-shaped on purpose, so the error-handling code in
`frontend/app.js` needs no special-casing); `500` unexpected failure.

Full implementation: `backend/internal/handlers/handlers.go` (routing +
status codes), `backend/internal/models/user.go` (validation rules).
Round-trip tested end-to-end in `backend/internal/handlers/handlers_test.go`
against an in-memory fake store (`backend/internal/store/memory.go`), no
AWS credentials or network needed to run `go test ./...`.

## Data model: why two DynamoDB tables

The contract requires case-insensitive unique emails. DynamoDB only
enforces uniqueness on an item's own primary key, so a second table
(`..._user-emails`, keyed by lowercased email) exists purely to hold that
constraint, written atomically with the user record via
`TransactWriteItems` (`backend/internal/store/dynamo.go`). A naive
Scan-then-check-then-Put would race under concurrent signups for the same
address. `ListUsers` does a table `Scan` and sorts in application code:
fine at conference-registration scale; if attendee volume ever justified
it, the next step would be a GSI on a constant partition key + `created_at`
sort key to avoid the scan.

## Security model

- **No static AWS credentials anywhere in the cluster.** The backend's
  Kubernetes ServiceAccount (`k8s/backend-deployment.yaml`) is annotated
  with an IAM role ARN (`infra/terraform/iam.tf`). EKS's OIDC provider lets
  the pod exchange its Kubernetes identity for short-lived AWS credentials
  scoped to exactly two DynamoDB tables (`GetItem`, `PutItem`,
  `DeleteItem`, `Scan`, `DescribeTable`, `TransactWriteItems`); this is
  IRSA (IAM Roles for Service Accounts).
- **No static AWS credentials in GitHub, either.** `.github/workflows/deploy.yml`
  authenticates via OIDC federation (`aws-actions/configure-aws-credentials`
  with `role-to-assume`), using a role that `scripts/bootstrap-aws-oidc.sh`
  creates once, trusted only for this specific GitHub repo.
  Container security context: both containers run as non-root
  (`runAsNonRoot: true`), the backend's root filesystem is read-only, and
  both drop all Linux capabilities.
- Admin UIs (Grafana, Kibana) are reached via `kubectl port-forward`, not a
  second public load balancer; one ALB is the only public surface.

## CI/CD pipeline (`.github/workflows/deploy.yml`)

1. **test-backend**: `go vet`, `gofmt -l`, `go test ./...` against the
   in-memory store.
2. **terraform**: `terraform apply`: VPC, EKS, ECR, DynamoDB, IAM/IRSA,
   AWS Load Balancer Controller.
3. **build-and-push**: builds both Docker images, tags with the git SHA,
   pushes to ECR.
4. **deploy**: renders `k8s/*.yaml`'s `${VAR}` placeholders from Terraform
   outputs via `envsubst`, applies them, installs/upgrades the
   Prometheus/Grafana and EFK Helm releases, waits for the ALB hostname,
   and prints the live URL to the job summary.

## Observability

- **Metrics:** `backend/internal/handlers/middleware.go` exposes
  `deployconf_http_requests_total` (by route/method/status) and
  `deployconf_http_request_duration_seconds` (by route/method) at
  `GET /metrics`. A `ServiceMonitor` (`k8s/monitoring/backend-servicemonitor.yaml`)
  tells the `kube-prometheus-stack` Prometheus to scrape it; Grafana reads
  from the same Prometheus.
- **Logs:** `backend/internal/logging/logging.go` is the one place the
  backend's structured JSON logger is constructed (level via `LOG_LEVEL`,
  every line tagged `"service": "deployconf-backend"`), used by both
  startup logging (`cmd/server/main.go`) and the request/error logging in
  `internal/handlers/middleware.go` and `handlers.go`. Filebeat tails every
  container's stdout on each node and ships it into Elasticsearch; because
  the backend's lines are already JSON, Filebeat's `container` input
  decodes them into structured, filterable fields in Kibana with no
  Logstash transform stage needed. (This is Filebeat standing in for
  Logstash: "EFK" rather than a full ELK pipeline with a Logstash stage in
  the middle; see `k8s/monitoring/filebeat-values.yaml` for exactly where a
  real Logstash stage would plug in if custom parsing/enrichment were ever
  needed.)

## Scaling

Both Deployments have an `HorizontalPodAutoscaler` (`k8s/*-deployment.yaml`)
targeting 70% CPU utilization: backend 2–6 replicas, frontend 2–4. EKS node
group auto-scales 2–4 `t3.medium` nodes (`infra/terraform/variables.tf`).

## Key trade-offs

| Decision | Why | Alternative considered |
|---|---|---|
| EKS (Kubernetes) over ECS Fargate | Matches the Kubernetes tooling requirement; transferable skill | ECS Fargate; simpler, cheaper, no control-plane fee |
| Two DynamoDB tables over one | Correct atomic email-uniqueness enforcement | Single table + Scan-before-Put (races under concurrent signups) |
| EFK (Filebeat) over full ELK (Logstash) | Lighter resource footprint; the backend already emits structured JSON, so Logstash's transform stage isn't needed | Add a Logstash Helm release between Filebeat and Elasticsearch if custom log parsing is ever needed |
| GitHub Actions OIDC over static AWS keys | No long-lived credentials stored anywhere | Static `AWS_ACCESS_KEY_ID`/`SECRET` GitHub secrets |
| Terraform over boto3 scripts | Declarative, repeatable, diffable infrastructure | Imperative boto3/CLI provisioning scripts |

## Cost

Not free-tier-shaped: EKS control plane (~$73/mo) + EC2 node group + NAT
gateway + ALB + Elasticsearch/Prometheus storage. Rough ballpark left
running continuously: **$150–220/mo**. `scripts/teardown.sh` tears
everything down in the order that avoids orphaned ALBs/ENIs blocking VPC
deletion.
