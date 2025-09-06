module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 19.0"

  cluster_name    = "${var.project_name}-${var.environment}"
  cluster_version = var.kubernetes_version

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  cluster_endpoint_public_access = true

  eks_managed_node_groups = {
    main = {
      desired_size = var.desired_node_count
      min_size     = var.min_node_count
      max_size     = var.max_node_count

      instance_types = var.node_instance_types
      
      capacity_type = "ON_DEMAND"

      update_config = {
        max_unavailable_percentage = 33
      }

      labels = {
        Environment = var.environment
        Application = var.project_name
      }

      tags = var.tags
    }
  }

  cluster_addons = {
    coredns = {
      most_recent = true
    }
    kube-proxy = {
      most_recent = true
    }
    vpc-cni = {
      most_recent = true
    }
    aws-ebs-csi-driver = {
      most_recent = true
    }
  }

  tags = var.tags
}

resource "kubernetes_namespace" "mcp_gateway" {
  metadata {
    name = var.project_name
  }
  
  depends_on = [module.eks]
}

resource "kubernetes_secret" "mcp_gateway_secrets" {
  metadata {
    name      = "${var.project_name}-secrets"
    namespace = kubernetes_namespace.mcp_gateway.metadata[0].name
  }

  data = {
    jwt-secret     = var.jwt_secret
    redis-password = random_password.redis_password.result
    db-password    = random_password.db_password.result
  }

  depends_on = [kubernetes_namespace.mcp_gateway]
}

resource "kubernetes_config_map" "mcp_gateway_config" {
  metadata {
    name      = "${var.project_name}-config"
    namespace = kubernetes_namespace.mcp_gateway.metadata[0].name
  }

  data = {
    REDIS_HOST     = aws_elasticache_replication_group.redis.primary_endpoint_address
    DATABASE_HOST  = module.rds.db_instance_address
    DATABASE_NAME  = module.rds.db_instance_name
    NODE_ENV       = var.environment
    LOG_LEVEL      = "info"
  }

  depends_on = [kubernetes_namespace.mcp_gateway]
}