#!/bin/sh
# POSIX sh, run ONCE from your own machine with the AWS CLI already
# configured (aws configure) with an account that can create IAM roles and
# S3/DynamoDB resources. This is the chicken-and-egg step that nothing else
# in this repo can do for you: GitHub Actions needs an IAM role to assume
# before it can do anything, so that role has to be created outside CI.
#
# What it creates:
#   1. A GitHub OIDC identity provider in your AWS account (idempotent - a
#      no-op if one already exists).
#   2. An IAM role ("deployconf-github-actions") that only this repo's
#      GitHub Actions workflows can assume, via OIDC federation (no static
#      AWS access keys stored in GitHub).
#   3. An S3 bucket + DynamoDB table for shared Terraform state.
#
# Usage:
#   GITHUB_REPO="your-gh-username/your-repo-name" ./scripts/bootstrap-aws-oidc.sh
set -eu

: "${GITHUB_REPO:?Set GITHUB_REPO=owner/repo before running this script}"
AWS_REGION="${AWS_REGION:-us-east-1}"
ROLE_NAME="${ROLE_NAME:-deployconf-github-actions}"

ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
STATE_BUCKET="deployconf-tfstate-${ACCOUNT_ID}"
LOCK_TABLE="deployconf-tfstate-lock"
OIDC_PROVIDER_URL="token.actions.githubusercontent.com"

echo "==> Account: ${ACCOUNT_ID}   Region: ${AWS_REGION}   Repo: ${GITHUB_REPO}"

echo "==> Ensuring GitHub OIDC provider exists..."
if ! aws iam get-open-id-connect-provider \
      --open-id-connect-provider-arn "arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${OIDC_PROVIDER_URL}" >/dev/null 2>&1; then
  aws iam create-open-id-connect-provider \
    --url "https://${OIDC_PROVIDER_URL}" \
    --client-id-list "sts.amazonaws.com" \
    --thumbprint-list "6938fd4d98bab03faadb97b34396831e3780aea1"
else
  echo "    already exists."
fi

TRUST_POLICY_FILE=$(mktemp)
cat > "${TRUST_POLICY_FILE}" <<EOF
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Federated": "arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${OIDC_PROVIDER_URL}" },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": { "${OIDC_PROVIDER_URL}:aud": "sts.amazonaws.com" },
      "StringLike":   { "${OIDC_PROVIDER_URL}:sub": "repo:${GITHUB_REPO}:*" }
    }
  }]
}
EOF

echo "==> Creating/updating IAM role ${ROLE_NAME}..."
if aws iam get-role --role-name "${ROLE_NAME}" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "${ROLE_NAME}" --policy-document "file://${TRUST_POLICY_FILE}"
else
  aws iam create-role --role-name "${ROLE_NAME}" --assume-role-policy-document "file://${TRUST_POLICY_FILE}"
fi
rm -f "${TRUST_POLICY_FILE}"

# Scope this down once things work; AdministratorAccess keeps first-run
# friction low while you're standing up VPC/EKS/IAM/DynamoDB/ECR resources
# that would otherwise need a long hand-assembled policy.
aws iam attach-role-policy --role-name "${ROLE_NAME}" \
  --policy-arn "arn:aws:iam::aws:policy/AdministratorAccess"

ROLE_ARN=$(aws iam get-role --role-name "${ROLE_NAME}" --query 'Role.Arn' --output text)

echo "==> Ensuring Terraform state bucket ${STATE_BUCKET}..."
if ! aws s3api head-bucket --bucket "${STATE_BUCKET}" 2>/dev/null; then
  if [ "${AWS_REGION}" = "us-east-1" ]; then
    aws s3api create-bucket --bucket "${STATE_BUCKET}" --region "${AWS_REGION}"
  else
    aws s3api create-bucket --bucket "${STATE_BUCKET}" --region "${AWS_REGION}" \
      --create-bucket-configuration "LocationConstraint=${AWS_REGION}"
  fi
  aws s3api put-bucket-versioning --bucket "${STATE_BUCKET}" --versioning-configuration Status=Enabled
  aws s3api put-bucket-encryption --bucket "${STATE_BUCKET}" --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  aws s3api put-public-access-block --bucket "${STATE_BUCKET}" --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
else
  echo "    already exists."
fi

echo "==> Ensuring Terraform lock table ${LOCK_TABLE}..."
if ! aws dynamodb describe-table --table-name "${LOCK_TABLE}" >/dev/null 2>&1; then
  aws dynamodb create-table --table-name "${LOCK_TABLE}" \
    --attribute-definitions AttributeName=LockID,AttributeType=S \
    --key-schema AttributeName=LockID,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST
else
  echo "    already exists."
fi

cat <<EOF

==> Done. Next steps:

1. Add a GitHub Actions secret on ${GITHUB_REPO}:
     AWS_ROLE_ARN = ${ROLE_ARN}

2. (Optional) Add a second secret for the Grafana admin password:
     GRAFANA_ADMIN_PASSWORD = <something-you-choose>
   If you skip this, prometheus-values.yaml's placeholder password is used.

3. Uncomment the S3 backend block in infra/terraform/versions.tf with:
     bucket         = "${STATE_BUCKET}"
     dynamodb_table = "${LOCK_TABLE}"
     region         = "${AWS_REGION}"

4. git push to main (or run the workflow manually from the Actions tab) -
   that's the deploy.
EOF
