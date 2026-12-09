terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.31"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.14"
    }
  }

  # Remote state so GitHub Actions and your own laptop share one source of
  # truth instead of racing local .tfstate files. Create this bucket + table
  # once (see README "First-time AWS bootstrap"), then uncomment:
  #
  # backend "s3" {
  #   bucket         = "deployconf-tfstate-<your-account-id>"
  #   key            = "deployconf/terraform.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "deployconf-tfstate-lock"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.aws_region
}

# These two providers talk to the EKS cluster this same configuration
# creates, which is why they're configured from its own outputs rather than
# a kubeconfig file - `terraform apply` can create the cluster and then
# configure Helm releases into it in one pass.
provider "kubernetes" {
  host                   = module.eks.cluster_endpoint
  cluster_ca_certificate = base64decode(module.eks.cluster_certificate_authority_data)
  exec {
    api_version = "client.authentication.k8s.io/v1beta1"
    command     = "aws"
    args        = ["eks", "get-token", "--cluster-name", module.eks.cluster_name, "--region", var.aws_region]
  }
}

provider "helm" {
  kubernetes {
    host                   = module.eks.cluster_endpoint
    cluster_ca_certificate = base64decode(module.eks.cluster_certificate_authority_data)
    exec {
      api_version = "client.authentication.k8s.io/v1beta1"
      command     = "aws"
      args        = ["eks", "get-token", "--cluster-name", module.eks.cluster_name, "--region", var.aws_region]
    }
  }
}
