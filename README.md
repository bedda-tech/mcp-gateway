# MCP Gateway Server

A production-ready Model Context Protocol (MCP) gateway and router with authentication, load balancing, and Terraform deployment configuration.

## Features

- **Gateway & Router**: Intelligent request routing to multiple MCP servers
- **Authentication & Authorization**: JWT-based auth with API key support
- **Load Balancing**: Multiple strategies (round-robin, least connections, weighted, random)
- **High Availability**: Redis-backed sessions, automatic failover
- **OpenAI Compatible API**: Drop-in replacement for OpenAI API endpoints
- **Monitoring**: Prometheus metrics and Grafana dashboards
- **Infrastructure as Code**: Complete Terraform configuration for AWS deployment
- **Docker Support**: Full containerization with docker-compose

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌────────────┐
│   Clients   │────▶│  MCP Gateway │────▶│ MCP Servers│
└─────────────┘     └──────────────┘     └────────────┘
                            │
                    ┌───────┴────────┐
                    │                │
                ┌───▼───┐      ┌────▼────┐
                │ Redis │      │Postgres │
                └───────┘      └─────────┘
```

## Quick Start

### Local Development

1. Clone the repository:
```bash
cd mcp-gateway
```

2. Install dependencies:
```bash
npm install
```

3. Start services with Docker Compose:
```bash
docker-compose up -d
```

4. Create environment configuration:
```bash
cp .env.example .env
# Adjust environment variables as needed
```

5. Run the gateway:
```bash
npm run dev
```

The gateway will be available at `http://localhost:3000`

### API Endpoints

#### LLM Interface (OpenAI Compatible)

- `POST /api/v1/chat/completions` - Chat completion
- `POST /api/v1/tools/execute` - Execute tools
- `GET /api/v1/tools` - List available tools
- `GET /api/v1/models` - List available models

#### Admin Interface

- `GET /api/admin/servers` - List servers
- `POST /api/admin/servers` - Add server
- `DELETE /api/admin/servers/:id` - Remove server
- `GET /api/admin/routes` - List routes
- `POST /api/admin/routes` - Add route
- `DELETE /api/admin/routes/:id` - Remove route
- `POST /api/admin/users` - Create user
- `POST /api/admin/users/:id/api-key` - Generate API key

#### Monitoring

- `GET /health` - Health check
- `GET /metrics` - Prometheus metrics

## Authentication

### API Key Authentication

Include the API key in the request header:
```bash
curl -H "x-api-key: mcp_your_api_key_here" http://localhost:3000/api/v1/models
```

### JWT Authentication

For admin endpoints, use Bearer token:
```bash
curl -H "Authorization: Bearer your_jwt_token" http://localhost:3000/api/admin/servers
```

## Client Examples

### JavaScript/Node.js

```javascript
const { MCPGatewayClient } = require('./examples/client');

const client = new MCPGatewayClient('http://localhost:3000', 'mcp_your_api_key');

// Chat completion
const response = await client.chatCompletion([
  { role: 'user', content: 'Hello!' }
]);
```

### Python

```python
from examples.python_client import MCPGatewayClient, ChatMessage

client = MCPGatewayClient('http://localhost:3000', 'mcp_your_api_key')

# Chat completion
messages = [ChatMessage(role='user', content='Hello!')]
response = client.chat_completion(messages)
```

## Deployment

### AWS with Terraform

1. Configure AWS credentials:
```bash
aws configure
```

2. Initialize Terraform:
```bash
cd terraform
terraform init
```

3. Create terraform.tfvars:
```hcl
aws_region     = "us-east-1"
environment    = "production"
jwt_secret     = "your-secret-here"
admin_email    = "admin@example.com"
domain_name    = "mcp-gateway.example.com"
```

4. Deploy:
```bash
terraform plan
terraform apply
```

### Docker

Build and run with Docker:
```bash
docker build -t mcp-gateway .
docker run -p 3000:3000 -p 9090:9090 mcp-gateway
```

## Configuration

Environment variables:

- `PORT` - Server port (default: 3000)
- `JWT_SECRET` - Secret for JWT signing
- `REDIS_HOST` - Redis host
- `REDIS_PORT` - Redis port
- `REDIS_PASSWORD` - Redis password
- `DATABASE_HOST` - PostgreSQL host
- `DATABASE_PORT` - PostgreSQL port
- `DATABASE_NAME` - Database name
- `DATABASE_USER` - Database user
- `DATABASE_PASSWORD` - Database password
- `LOG_LEVEL` - Logging level (debug, info, warn, error)
- `NODE_ENV` - Environment (development, production)

## Load Balancing Strategies

- **Round Robin**: Distributes requests evenly across servers
- **Least Connections**: Routes to server with fewest active connections
- **Weighted**: Distributes based on server weights
- **Random**: Randomly selects a server

## Monitoring

Access monitoring dashboards:
- Prometheus: `http://localhost:9091`
- Grafana: `http://localhost:3001` (admin/admin)

## Development

Run tests:
```bash
npm test
```

Lint code:
```bash
npm run lint
```

Type check:
```bash
npm run typecheck
```

## Security

- JWT-based authentication for admin APIs
- API key authentication for client access
- Rate limiting on all endpoints
- CORS configuration
- Helmet.js for security headers
- Encrypted Redis connections
- TLS support for production

## License

MIT