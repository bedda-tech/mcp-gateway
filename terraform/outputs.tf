output "cluster_endpoint" {
  description = "EKS cluster endpoint"
  value       = module.eks.cluster_endpoint
}

output "cluster_name" {
  description = "EKS cluster name"
  value       = module.eks.cluster_name
}

output "load_balancer_hostname" {
  description = "Load balancer hostname for MCP Gateway"
  value       = kubernetes_service.mcp_gateway.status[0].load_balancer[0].ingress[0].hostname
}

output "ecr_repository_url" {
  description = "ECR repository URL"
  value       = aws_ecr_repository.mcp_gateway.repository_url
}

output "redis_endpoint" {
  description = "Redis primary endpoint"
  value       = aws_elasticache_replication_group.redis.primary_endpoint_address
  sensitive   = true
}

output "database_endpoint" {
  description = "RDS database endpoint"
  value       = module.rds.db_instance_address
  sensitive   = true
}

output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}

output "private_subnet_ids" {
  description = "Private subnet IDs"
  value       = module.vpc.private_subnets
}

output "public_subnet_ids" {
  description = "Public subnet IDs"
  value       = module.vpc.public_subnets
}