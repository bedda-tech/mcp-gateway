#!/bin/bash

echo "Starting development environment..."

# Start only Redis and PostgreSQL in Docker
docker network create mcp-network 2>/dev/null || true

# Check if Redis is already running
if ! docker ps | grep -q mcp-redis; then
  echo "Starting Redis..."
  docker run -d \
    --name mcp-redis \
    --network mcp-network \
    -p 6379:6379 \
    redis:7-alpine \
    redis-server --requirepass redis-dev-password
else
  echo "Redis is already running"
fi

# Check if PostgreSQL is already running
if ! docker ps | grep -q mcp-postgres; then
  echo "Starting PostgreSQL..."
  docker run -d \
    --name mcp-postgres \
    --network mcp-network \
    -p 5432:5432 \
    -e POSTGRES_DB=mcp_gateway \
    -e POSTGRES_USER=postgres \
    -e POSTGRES_PASSWORD=postgres-dev-password \
    postgres:15-alpine
else
  echo "PostgreSQL is already running"
fi

# Wait for services
echo "Waiting for services to be ready..."
sleep 3

# Install npm dependencies if needed
if [ ! -d "node_modules" ]; then
  echo "Installing npm dependencies..."
  npm install
fi

# Set environment variables
export NODE_ENV=development
export PORT=3000
export HOST=0.0.0.0
export JWT_SECRET=dev-secret-change-in-production
export REDIS_HOST=localhost
export REDIS_PORT=6379
export REDIS_PASSWORD=redis-dev-password
export DATABASE_HOST=localhost
export DATABASE_PORT=5432
export DATABASE_NAME=mcp_gateway
export DATABASE_USER=postgres
export DATABASE_PASSWORD=postgres-dev-password
export LOG_LEVEL=debug

echo ""
echo "Environment ready!"
echo "Redis: localhost:6379"
echo "PostgreSQL: localhost:5432"
echo ""
echo "Now run: npm run dev"
echo "Or for production build: npm run build && npm start"
echo ""
echo "To stop services: ./stop-services.sh"