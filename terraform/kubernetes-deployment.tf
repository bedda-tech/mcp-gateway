resource "kubernetes_deployment" "mcp_gateway" {
  metadata {
    name      = var.project_name
    namespace = kubernetes_namespace.mcp_gateway.metadata[0].name
    labels = {
      app = var.project_name
    }
  }

  spec {
    replicas = 3

    selector {
      match_labels = {
        app = var.project_name
      }
    }

    template {
      metadata {
        labels = {
          app = var.project_name
        }
      }

      spec {
        container {
          name  = var.project_name
          image = "${aws_ecr_repository.mcp_gateway.repository_url}:latest"

          port {
            container_port = 3000
            name           = "http"
          }

          port {
            container_port = 9090
            name           = "metrics"
          }

          env {
            name  = "NODE_ENV"
            value = var.environment
          }

          env {
            name = "JWT_SECRET"
            value_from {
              secret_key_ref {
                name = kubernetes_secret.mcp_gateway_secrets.metadata[0].name
                key  = "jwt-secret"
              }
            }
          }

          env {
            name = "REDIS_PASSWORD"
            value_from {
              secret_key_ref {
                name = kubernetes_secret.mcp_gateway_secrets.metadata[0].name
                key  = "redis-password"
              }
            }
          }

          env {
            name = "DATABASE_PASSWORD"
            value_from {
              secret_key_ref {
                name = kubernetes_secret.mcp_gateway_secrets.metadata[0].name
                key  = "db-password"
              }
            }
          }

          env_from {
            config_map_ref {
              name = kubernetes_config_map.mcp_gateway_config.metadata[0].name
            }
          }

          resources {
            requests = {
              cpu    = "100m"
              memory = "256Mi"
            }
            limits = {
              cpu    = "500m"
              memory = "512Mi"
            }
          }

          liveness_probe {
            http_get {
              path = "/health"
              port = 3000
            }
            initial_delay_seconds = 30
            period_seconds        = 10
          }

          readiness_probe {
            http_get {
              path = "/health"
              port = 3000
            }
            initial_delay_seconds = 5
            period_seconds        = 5
          }
        }
      }
    }
  }

  depends_on = [
    kubernetes_namespace.mcp_gateway,
    kubernetes_secret.mcp_gateway_secrets,
    kubernetes_config_map.mcp_gateway_config
  ]
}

resource "kubernetes_service" "mcp_gateway" {
  metadata {
    name      = var.project_name
    namespace = kubernetes_namespace.mcp_gateway.metadata[0].name
    annotations = {
      "service.beta.kubernetes.io/aws-load-balancer-type" = "nlb"
    }
  }

  spec {
    type = "LoadBalancer"

    selector = {
      app = var.project_name
    }

    port {
      name        = "http"
      port        = 80
      target_port = 3000
    }

    port {
      name        = "metrics"
      port        = 9090
      target_port = 9090
    }
  }

  depends_on = [kubernetes_deployment.mcp_gateway]
}

resource "kubernetes_horizontal_pod_autoscaler_v2" "mcp_gateway" {
  metadata {
    name      = var.project_name
    namespace = kubernetes_namespace.mcp_gateway.metadata[0].name
  }

  spec {
    scale_target_ref {
      api_version = "apps/v1"
      kind        = "Deployment"
      name        = kubernetes_deployment.mcp_gateway.metadata[0].name
    }

    min_replicas = 2
    max_replicas = 10

    metric {
      type = "Resource"
      resource {
        name = "cpu"
        target {
          type                = "Utilization"
          average_utilization = 70
        }
      }
    }

    metric {
      type = "Resource"
      resource {
        name = "memory"
        target {
          type                = "Utilization"
          average_utilization = 80
        }
      }
    }
  }

  depends_on = [kubernetes_deployment.mcp_gateway]
}