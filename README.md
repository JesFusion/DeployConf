# DeployConf: on AWS, as microservices

This repo takes the DeployConf conference-registration page (`frontend/`)
and puts it into production on AWS as two independently deployed
containers. The page's visuals/copy are unchanged from the original
AI-generated design; `app.js` was rewired to call the backend's actual
endpoints (see "What changed in the frontend" below), and the form gained
phone number + notes fields plus a live "Recent submissions" panel.

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the full system design,
the API contract, data model, security model, and trade-offs. This README
is about running and deploying it.

```
                         ┌─────────────────────────────┐
  Browser  ──HTTP──▶     │   ALB (AWS Load Balancer      │
                         │   Controller, one public URL) │
                         └───────┬───────────┬───────────┘
                     "/"         │           │  "/api/*"
                                 ▼           ▼
                       ┌─────────────┐  ┌─────────────────┐
                       │  frontend   │  │     backend      │
                       │  (nginx,    │  │  (Go API, IRSA   │
                       │  static)    │  │  -> DynamoDB)    │
                       └─────────────┘  └────────┬─────────┘
                                                  │
                                      ┌───────────┴───────────┐
                                      │   DynamoDB            │
                                      │   - users             │
                                      │   - user_emails (lock)│
                                      └────────────────────────┘
```

Both containers run on **EKS** (Kubernetes), each with its own Deployment,
Service, and independent scaling (HPA): real microservices, not one image
doing both jobs. One ALB Ingress does path-based routing so the browser only
ever talks to one hostname: `/` goes to the frontend, `/api/*` goes to the
backend. That's also why there's no CORS configuration to fight with in
production: same origin, no preflight.

## What changed in the frontend

The original DeployConf zip posted to its own one-off endpoint
(`POST /api/register-for-conference`, camelCase fields, a `gen_reg_ID`
response field) with no list/delete functionality. `frontend/app.js` now
calls the backend's real, tested contract instead: `POST /api/users` with
snake_case fields, reading back `id`/`created_at`, and:

- adds **Phone number** (optional) and **Notes** (optional, 500 chars) to
  the registration form, matching the backend's existing optional fields;
- adds a **Recent submissions** panel (styled as `kubectl get attendees`,
  matching the page's Kubernetes/terminal theme) that lists every
  registered attendee with inspect/delete actions, backed by the existing
  `GET /api/users` and `DELETE /api/users/{id}` endpoints.

No backend endpoint was added or renamed for this; see ARCHITECTURE.md's
API contract section for why, and the exact field/role values.

## Is this possible? Yes, here's what maps to what

| You asked for | Where it is |
|---|---|
| Frontend container | `frontend/Dockerfile` (nginx, non-root, serves the DeployConf page) |
| Backend in Go, collecting frontend data | `backend/`, implements the contract in ARCHITECTURE.md |
| DynamoDB | `infra/terraform/dynamodb.tf`, 2 tables, see "Why two tables" below |
| Microservices | Separate Dockerfiles, separate k8s Deployments/Services/HPAs, independently built/pushed/scaled |
| Linux / POSIX shell | `scripts/*.sh`, all POSIX `sh`, checked with `dash -n` |
| Docker | `frontend/Dockerfile`, `backend/Dockerfile`, `docker-compose.local.yml` |
| Golang | `backend/` (stdlib `net/http` + AWS SDK v2, no web framework needed) |
| AWS/boto3 | Infra is Terraform-driven rather than boto3 scripts (the more standard pairing for "provision this once, repeatably"); `scripts/bootstrap-aws-oidc.sh` uses the AWS CLI for the one-time bootstrap step Terraform can't do for itself |
| Terraform | `infra/terraform/`, VPC, EKS, ECR, DynamoDB, IAM/IRSA |
| Kubernetes | `k8s/`, Deployments, Services, HPA, Ingress |
| GitHub Actions | `.github/workflows/deploy.yml`: test → provision → build/push → deploy, start to finish |
| Prometheus / Grafana | `k8s/monitoring/prometheus-values.yaml` (`kube-prometheus-stack` Helm chart) + `backend/internal/handlers/middleware.go` exposes `/metrics` |
| ELK | `k8s/monitoring/{elasticsearch,kibana,filebeat}-values.yaml`, see note below |
| FastAPI / PostgreSQL / Pytest / Python Logging | Not used; the backend is Go per your request, not Python, so these don't apply here |

**Note on "ELK":** this ships Filebeat instead of Logstash
(Elasticsearch + Kibana + Filebeat = "EFK"), which is the standard
lightweight substitute when you don't need Logstash's transform/enrichment
pipeline: Filebeat decodes the backend's JSON log lines on its own. A real
Logstash stage is one more Helm release away if you later need custom
parsing; `k8s/monitoring/filebeat-values.yaml` explains exactly where it'd
plug in.

**Why two DynamoDB tables, not one:** the contract requires case-insensitive
unique emails. DynamoDB only enforces uniqueness on an item's own primary
key, so a second table (`user_emails`, keyed by lowercased email) exists
purely to hold that constraint, written atomically with the user record via
`TransactWriteItems` (`backend/internal/store/dynamo.go`). A naive
Scan-then-check-then-Put would race under concurrent signups.

## Repo layout

```
frontend/               DeployConf page + Dockerfile + nginx.conf
backend/                Go API (cmd/server, internal/{models,store,handlers,logging})
infra/terraform/        VPC, EKS, ECR, DynamoDB, IAM/IRSA, AWS LB Controller
k8s/                    Deployments, Services, HPA, Ingress
k8s/monitoring/         Helm values: Prometheus/Grafana, Elasticsearch/Kibana/Filebeat
.github/workflows/      the CI/CD pipeline that does the actual deploying
scripts/                one-time AWS bootstrap, local dev, manual deploy, teardown
docker-compose.local.yml   full stack locally against dynamodb-local (no AWS needed)
```

## Running it locally first (no AWS, no cost)

```sh
./scripts/local-dev.sh
```

Then open **http://localhost:8081**. This runs the real frontend and
backend images against `dynamodb-local` in Docker, the exact same code
that ships to AWS, just pointed at a fake DynamoDB. Good way to confirm the
register/list/inspect/delete flow works before spending anything on AWS.

## Going live on AWS

I can't reach the real AWS API from the sandbox I built this in (its
outbound network is locked to package registries and GitHub), so I
couldn't run `terraform apply` myself. **GitHub Actions does the actual
deploying**: once you've done the one-time bootstrap below, every push to
`main` tests the Go backend, provisions/updates the AWS infrastructure,
builds and pushes both images, and deploys them, finishing with the live
URL printed in the workflow's summary.

### 0. Prerequisites

- An AWS account, and the AWS CLI configured locally (`aws configure`) with
  a user/role that can create IAM roles, S3 buckets, and DynamoDB tables.
- This repo pushed to GitHub.
- `terraform`, `kubectl`, and `helm` installed locally only if you want to
  run things by hand instead of through CI (optional; CI needs none of
  these preinstalled, it installs its own).

### 1. First-time AWS bootstrap (run once, from your machine)

```sh
GITHUB_REPO="your-username/your-repo" ./scripts/bootstrap-aws-oidc.sh
```

This creates a GitHub OIDC identity provider + a scoped IAM role that *only*
this repo's Actions workflows can assume (no static AWS keys stored in
GitHub), plus an S3 bucket and DynamoDB table for shared Terraform state.
It prints the two GitHub secrets to add next.

### 2. Add GitHub secrets

In your repo's **Settings → Secrets and variables → Actions**:

| Secret | Value |
|---|---|
| `AWS_ROLE_ARN` | printed by the bootstrap script |
| `GRAFANA_ADMIN_PASSWORD` | any password you choose (optional; a placeholder is used otherwise) |

### 3. Enable remote Terraform state

Uncomment the `backend "s3"` block in `infra/terraform/versions.tf` and
fill in the bucket/table names the bootstrap script printed.

### 4. Deploy

```sh
git push origin main
```

Watch it run under the **Actions** tab. First run takes ~15-20 minutes
(EKS cluster creation alone takes ~12 minutes); later runs are faster since
most infrastructure already exists. When it finishes, the live URL is in
that run's job summary, and also retrievable any time with:

```sh
aws eks update-kubeconfig --region us-east-1 --name deployconf-dev
kubectl get ingress deployconf -n deployconf
```

Open the `ADDRESS` shown (an `*.elb.amazonaws.com` hostname) in your
browser; that's the live site.

### Viewing Grafana / Kibana

Both are deliberately **not** exposed on their own public load balancer (one
ALB for the app is enough public surface area). Reach them via port-forward:

```sh
kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80
# -> http://localhost:3000  (user: admin, password: the GRAFANA_ADMIN_PASSWORD secret)

kubectl port-forward -n monitoring svc/kibana-kibana 5601:5601
# -> http://localhost:5601
```

### Cost awareness

This is not free-tier-shaped: an EKS control plane is ~$73/mo by itself,
plus EC2 node group, NAT gateway, ALB, and Elasticsearch/Prometheus storage.
Rough ballpark for this exact setup left running: **$150–220/mo**. Run
`./scripts/teardown.sh` when you're done experimenting; it deletes things
in the order that avoids orphaned ALBs/ENIs blocking VPC deletion.

### Redeploying after a code change

Just push to `main` again, the same workflow rebuilds, re-pushes, and
re-applies everything, including Terraform (which only changes what
actually differs).

### Tearing everything down

```sh
./scripts/teardown.sh
```

## Testing

```sh
cd backend
go mod tidy   # generates go.sum (needs network - run once, or let CI do it)
go test ./... -v -cover
```

`internal/handlers/handlers_test.go` exercises every endpoint in
ARCHITECTURE.md's API contract (success, validation errors, duplicate
email, 404s, create→get→delete round-trip) against an in-memory fake store
(`internal/store/memory.go`), so these run with no AWS credentials and no
network at all.
