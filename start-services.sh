#!/bin/bash

# Create network
docker network create mcp-network 2>/dev/null || true

# Start Redis
echo "Starting Redis..."
docker run -d \
  --name mcp-redis \
  --network mcp-network \
  -p 6379:6379 \
  redis:7-alpine \
  redis-server --requirepass redis-dev-password

# Start PostgreSQL
echo "Starting PostgreSQL..."
docker run -d \
  --name mcp-postgres \
  --network mcp-network \
  -p 5432:5432 \
  -e POSTGRES_DB=mcp_gateway \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres-dev-password \
  postgres:15-alpine

# Wait for services to be ready
echo "Waiting for services to start..."
sleep 5

# Build and start the MCP Gateway
echo "Building MCP Gateway..."
docker build -t mcp-gateway .

echo "Starting MCP Gateway..."
docker run -d \
  --name mcp-gateway \
  --network mcp-network \
  -p 3000:3000 \
  -p 9090:9090 \
  -e NODE_ENV=development \
  -e PORT=3000 \
  -e HOST=0.0.0.0 \
  -e JWT_SECRET=dev-secret-change-in-production \
  -e REDIS_HOST=mcp-redis \
  -e REDIS_PORT=6379 \
  -e REDIS_PASSWORD=redis-dev-password \
  -e DATABASE_HOST=mcp-postgres \
  -e DATABASE_PORT=5432 \
  -e DATABASE_NAME=mcp_gateway \
  -e DATABASE_USER=postgres \
  -e DATABASE_PASSWORD=postgres-dev-password \
  -e LOG_LEVEL=debug \
  mcp-gateway

echo "All services started!"
echo "MCP Gateway: http://localhost:3000"
echo "Metrics: http://localhost:9090"
echo ""
echo "To stop all services, run: ./stop-services.sh"
echo "To view logs, run: docker logs mcp-gateway"