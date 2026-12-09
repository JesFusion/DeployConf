#!/bin/sh
# POSIX sh. Tears everything down, in the right order, so you don't get
# stuck with an orphaned ALB (which blocks VPC/subnet deletion) or an EKS
# cluster billing you ~$73/mo in control-plane cost after you're done
# experimenting.
set -eu
cd "$(dirname "$0")/.."

echo "==> Deleting the Ingress first so the AWS Load Balancer Controller"
echo "    deregisters/deletes the ALB before Terraform touches the VPC..."
kubectl delete ingress deployconf -n deployconf --ignore-not-found
kubectl delete -f k8s/monitoring/backend-servicemonitor.yaml --ignore-not-found || true

echo "==> Uninstalling Helm releases..."
helm uninstall kube-prometheus-stack -n monitoring || true
helm uninstall elasticsearch -n monitoring || true
helm uninstall kibana -n monitoring || true
helm uninstall filebeat -n monitoring || true

echo "==> Waiting 30s for the ALB to finish deregistering..."
sleep 30

echo "==> Destroying Terraform-managed infrastructure (EKS, VPC, DynamoDB, ECR, IAM)..."
terraform -chdir=infra/terraform destroy

echo "==> Done. Remember: the S3 state bucket + DynamoDB lock table from"
echo "    scripts/bootstrap-aws-oidc.sh are NOT deleted by this script"
echo "    (they cost pennies/month and you'll want them for next time)."
