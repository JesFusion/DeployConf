# IRSA (IAM Roles for Service Accounts): the backend Pod's ServiceAccount
# (k8s/backend-deployment.yaml) is annotated with this role's ARN. EKS's
# OIDC provider lets the pod exchange its Kubernetes identity for short-lived
# AWS credentials scoped to exactly this policy - no static AWS access keys
# anywhere in the cluster.

data "aws_iam_policy_document" "backend_assume_role" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    effect  = "Allow"

    principals {
      type        = "Federated"
      identifiers = [module.eks.oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "${replace(module.eks.oidc_provider, "https://", "")}:sub"
      values   = ["system:serviceaccount:deployconf:deployconf-backend"]
    }

    condition {
      test     = "StringEquals"
      variable = "${replace(module.eks.oidc_provider, "https://", "")}:aud"
      values   = ["sts.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "backend" {
  name               = "${local.name}-backend"
  assume_role_policy = data.aws_iam_policy_document.backend_assume_role.json
  tags               = local.tags
}

data "aws_iam_policy_document" "backend_dynamodb" {
  statement {
    sid    = "DeployConfUserTableAccess"
    effect = "Allow"
    actions = [
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:DeleteItem",
      "dynamodb:Scan",
      "dynamodb:DescribeTable",
    ]
    resources = [
      aws_dynamodb_table.users.arn,
      aws_dynamodb_table.email_locks.arn,
    ]
  }
  statement {
    sid       = "DeployConfTransactions"
    effect    = "Allow"
    actions   = ["dynamodb:TransactWriteItems"]
    resources = [aws_dynamodb_table.users.arn, aws_dynamodb_table.email_locks.arn]
  }
}

resource "aws_iam_policy" "backend_dynamodb" {
  name   = "${local.name}-backend-dynamodb"
  policy = data.aws_iam_policy_document.backend_dynamodb.json
}

resource "aws_iam_role_policy_attachment" "backend_dynamodb" {
  role       = aws_iam_role.backend.name
  policy_arn = aws_iam_policy.backend_dynamodb.arn
}
