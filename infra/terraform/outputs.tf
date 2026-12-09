output "cluster_name" {
  value = module.eks.cluster_name
}

output "cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "backend_irsa_role_arn" {
  description = "Paste into k8s/backend-deployment.yaml's ServiceAccount annotation (the GitHub Actions deploy step does this for you via envsubst)."
  value       = aws_iam_role.backend.arn
}

output "users_table_name" {
  value = aws_dynamodb_table.users.name
}

output "email_locks_table_name" {
  value = aws_dynamodb_table.email_locks.name
}

output "ecr_frontend_repository_url" {
  value = aws_ecr_repository.frontend.repository_url
}

output "ecr_backend_repository_url" {
  value = aws_ecr_repository.backend.repository_url
}

output "configure_kubectl" {
  value = "aws eks update-kubeconfig --region ${var.aws_region} --name ${module.eks.cluster_name}"
}
