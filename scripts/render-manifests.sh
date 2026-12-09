#!/bin/sh
# POSIX sh. Renders k8s/*.yaml's ${VAR} placeholders from `terraform output`
# and applies them - the same thing .github/workflows/deploy.yml does, for
# when you want to deploy by hand instead of waiting on CI (e.g. iterating
# on a manifest change). Requires: aws cli, kubectl, envsubst, terraform
# already applied.
set -eu
cd "$(dirname "$0")/.."

IMAGE_TAG="${1:?Usage: $0 <image-tag>   (the tag you built/pushed, e.g. a git sha)}"

export AWS_REGION="${AWS_REGION:-us-east-1}"
export BACKEND_IRSA_ROLE_ARN=$(terraform -chdir=infra/terraform output -raw backend_irsa_role_arn)
export USERS_TABLE=$(terraform -chdir=infra/terraform output -raw users_table_name)
export EMAIL_LOCK_TABLE=$(terraform -chdir=infra/terraform output -raw email_locks_table_name)
export ECR_BACKEND_IMAGE="$(terraform -chdir=infra/terraform output -raw ecr_backend_repository_url):${IMAGE_TAG}"
export ECR_FRONTEND_IMAGE="$(terraform -chdir=infra/terraform output -raw ecr_frontend_repository_url):${IMAGE_TAG}"

kubectl apply -f k8s/namespace.yaml
for f in k8s/backend-deployment.yaml k8s/frontend-deployment.yaml k8s/ingress.yaml; do
  echo "==> Applying $f"
  envsubst < "$f" | kubectl apply -f -
done

echo "==> Waiting for ALB hostname (can take a few minutes)..."
kubectl get ingress deployconf -n deployconf -w
