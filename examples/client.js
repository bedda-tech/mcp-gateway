const axios = require('axios');
const WebSocket = require('ws');

class MCPGatewayClient {
  constructor(baseUrl, apiKey) {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.headers = {
      'x-api-key': apiKey,
      'Content-Type': 'application/json'
    };
  }

  // Chat completion (OpenAI compatible)
  async chatCompletion(messages, options = {}) {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/v1/chat/completions`,
        {
          messages,
          model: options.model || 'default',
          temperature: options.temperature || 0.7,
          max_tokens: options.max_tokens || 1000,
          stream: options.stream || false
        },
        { headers: this.headers }
      );

      return response.data;
    } catch (error) {
      console.error('Chat completion error:', error.response?.data || error.message);
      throw error;
    }
  }

  // Execute a specific tool
  async executeTool(toolName, args) {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/v1/tools/execute`,
        {
          tool: toolName,
          arguments: args
        },
        { headers: this.headers }
      );

      return response.data;
    } catch (error) {
      console.error('Tool execution error:', error.response?.data || error.message);
      throw error;
    }
  }

  // List available tools
  async listTools() {
    try {
      const response = await axios.get(
        `${this.baseUrl}/api/v1/tools`,
        { headers: this.headers }
      );

      return response.data.tools;
    } catch (error) {
      console.error('List tools error:', error.response?.data || error.message);
      throw error;
    }
  }

  // List available models
  async listModels() {
    try {
      const response = await axios.get(
        `${this.baseUrl}/api/v1/models`,
        { headers: this.headers }
      );

      return response.data.data;
    } catch (error) {
      console.error('List models error:', error.response?.data || error.message);
      throw error;
    }
  }

  // Stream chat completion using SSE
  async streamChatCompletion(messages, onChunk, options = {}) {
    const eventSource = new EventSource(
      `${this.baseUrl}/api/v1/chat/completions`,
      {
        headers: this.headers,
        method: 'POST',
        body: JSON.stringify({
          messages,
          model: options.model || 'default',
          temperature: options.temperature || 0.7,
          max_tokens: options.max_tokens || 1000,
          stream: true
        })
      }
    );

    return new Promise((resolve, reject) => {
      eventSource.onmessage = (event) => {
        if (event.data === '[DONE]') {
          eventSource.close();
          resolve();
        } else {
          try {
            const chunk = JSON.parse(event.data);
            onChunk(chunk);
          } catch (error) {
            console.error('Failed to parse chunk:', error);
          }
        }
      };

      eventSource.onerror = (error) => {
        eventSource.close();
        reject(error);
      };
    });
  }
}

// Admin client for gateway management
class MCPGatewayAdmin {
  constructor(baseUrl, token) {
    this.baseUrl = baseUrl;
    this.headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  }

  // Server management
  async listServers() {
    const response = await axios.get(
      `${this.baseUrl}/api/admin/servers`,
      { headers: this.headers }
    );
    return response.data.servers;
  }

  async addServer(server) {
    const response = await axios.post(
      `${this.baseUrl}/api/admin/servers`,
      server,
      { headers: this.headers }
    );
    return response.data.server;
  }

  async removeServer(serverId) {
    const response = await axios.delete(
      `${this.baseUrl}/api/admin/servers/${serverId}`,
      { headers: this.headers }
    );
    return response.data;
  }

  // Route management
  async listRoutes() {
    const response = await axios.get(
      `${this.baseUrl}/api/admin/routes`,
      { headers: this.headers }
    );
    return response.data.routes;
  }

  async addRoute(route) {
    const response = await axios.post(
      `${this.baseUrl}/api/admin/routes`,
      route,
      { headers: this.headers }
    );
    return response.data.route;
  }

  async removeRoute(routeId) {
    const response = await axios.delete(
      `${this.baseUrl}/api/admin/routes/${routeId}`,
      { headers: this.headers }
    );
    return response.data;
  }

  // User management
  async createUser(userData) {
    const response = await axios.post(
      `${this.baseUrl}/api/admin/users`,
      userData,
      { headers: this.headers }
    );
    return response.data;
  }

  async generateApiKey(userId) {
    const response = await axios.post(
      `${this.baseUrl}/api/admin/users/${userId}/api-key`,
      {},
      { headers: this.headers }
    );
    return response.data.apiKey;
  }
}

// Example usage
async function main() {
  // Initialize client
  const client = new MCPGatewayClient('http://localhost:3000', 'mcp_your_api_key_here');

  try {
    // List available models
    console.log('Available models:');
    const models = await client.listModels();
    console.log(models);

    // List available tools
    console.log('\nAvailable tools:');
    const tools = await client.listTools();
    console.log(tools);

    // Simple chat completion
    console.log('\nChat completion:');
    const response = await client.chatCompletion([
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: 'What is the capital of France?' }
    ]);
    console.log(response.choices[0].message.content);

    // Execute a tool
    console.log('\nTool execution:');
    const toolResult = await client.executeTool('calculator', {
      operation: 'add',
      a: 5,
      b: 3
    });
    console.log(toolResult);

    // Streaming example (commented out as it requires SSE support)
    /*
    console.log('\nStreaming chat:');
    await client.streamChatCompletion(
      [
        { role: 'user', content: 'Tell me a story about a robot.' }
      ],
      (chunk) => {
        process.stdout.write(chunk.choices[0].delta.content || '');
      }
    );
    */

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Admin example
async function adminExample() {
  const admin = new MCPGatewayAdmin('http://localhost:3000', 'your_jwt_token_here');

  try {
    // Add a new MCP server
    const server = await admin.addServer({
      name: 'LLM Server 1',
      url: 'ws://llm-server-1:8080',
      type: 'llm',
      capabilities: ['chat', 'completion'],
      healthEndpoint: '/health'
    });
    console.log('Added server:', server);

    // Create a route
    const route = await admin.addRoute({
      pattern: 'llm.*',
      servers: [server.id],
      loadBalancer: 'round_robin',
      timeout: 30000,
      retryPolicy: {
        maxRetries: 3,
        backoff: 'exponential',
        initialDelay: 1000,
        maxDelay: 10000
      }
    });
    console.log('Added route:', route);

    // List all servers
    const servers = await admin.listServers();
    console.log('All servers:', servers);

    // List all routes
    const routes = await admin.listRoutes();
    console.log('All routes:', routes);

  } catch (error) {
    console.error('Admin error:', error.message);
  }
}

module.exports = {
  MCPGatewayClient,
  MCPGatewayAdmin
};

// Run example if executed directly
if (require.main === module) {
  main().catch(console.error);
}