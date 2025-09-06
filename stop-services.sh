#!/bin/bash

echo "Stopping all MCP Gateway services..."

# Stop and remove containers
docker stop mcp-gateway 2>/dev/null && docker rm mcp-gateway 2>/dev/null
docker stop mcp-redis 2>/dev/null && docker rm mcp-redis 2>/dev/null
docker stop mcp-postgres 2>/dev/null && docker rm mcp-postgres 2>/dev/null

# Remove network
docker network rm mcp-network 2>/dev/null

echo "All services stopped and removed."