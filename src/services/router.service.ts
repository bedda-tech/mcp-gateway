import { MCPServer, RouteConfig, MCPRequest, MCPResponse } from '../types';
import { LoadBalancer } from './loadbalancer.service';
import { MCPClient } from './mcp-client.service';
import { MetricsService } from './metrics.service';
import { LLMService } from './llm.service';

export class RouterService {
  private routes: Map<string, RouteConfig> = new Map();
  private servers: Map<string, MCPServer> = new Map();
  private loadBalancer: LoadBalancer;
  private mcpClient: MCPClient;
  private metricsService: MetricsService;

  constructor(
    loadBalancer: LoadBalancer,
    mcpClient: MCPClient,
    metricsService: MetricsService,
    private llmService?: LLMService
  ) {
    this.loadBalancer = loadBalancer;
    this.mcpClient = mcpClient;
    this.metricsService = metricsService;
  }

  addRoute(route: RouteConfig): void {
    this.routes.set(route.id, route);
  }

  removeRoute(routeId: string): void {
    this.routes.delete(routeId);
  }

  addServer(server: MCPServer): void {
    this.servers.set(server.id, server);
    this.loadBalancer.addServer(server);
  }

  removeServer(serverId: string): void {
    this.servers.delete(serverId);
    this.loadBalancer.removeServer(serverId);
  }

  async route(request: MCPRequest, pattern?: string): Promise<MCPResponse> {
    const startTime = Date.now();

    try {
      // For chat requests, always go through LLM first
      if (this.llmService && this.isLLMRequest(request)) {
        return await this.handleLLMWithTools(request, startTime);
      }

      // For non-LLM requests (direct tool calls), use traditional routing
      const route = this.findRoute(pattern || request.method);
      if (!route) {
        throw new Error(`No route found for pattern: ${pattern || request.method}`);
      }

      const availableServers = route.servers
        .map(id => this.servers.get(id))
        .filter(server => server && server.status === 'online') as MCPServer[];

      if (availableServers.length === 0) {
        throw new Error('No available servers for this route');
      }

      const server = this.loadBalancer.selectServer(
        availableServers,
        route.loadBalancer
      );

      if (!server) {
        throw new Error('Failed to select server');
      }

      const response = await this.executeRequest(
        server,
        request,
        route
      );

      const latency = Date.now() - startTime;
      this.metricsService.recordRequest(server.id, latency, true);

      return {
        ...response,
        metadata: {
          serverId: server.id,
          latency,
          timestamp: new Date()
        }
      };
    } catch (error) {
      const latency = Date.now() - startTime;
      this.metricsService.recordRequest('unknown', latency, false);
      
      throw error;
    }
  }

  private findRoute(pattern: string): RouteConfig | undefined {
    for (const route of this.routes.values()) {
      if (this.matchPattern(pattern, route.pattern)) {
        return route;
      }
    }
    return undefined;
  }

  private matchPattern(input: string, pattern: string): boolean {
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(input);
  }

  private async executeRequest(
    server: MCPServer,
    request: MCPRequest,
    route: RouteConfig
  ): Promise<MCPResponse> {
    const timeout = route.timeout || 30000;
    const retryPolicy = route.retryPolicy || {
      maxRetries: 3,
      backoff: 'exponential',
      initialDelay: 1000,
      maxDelay: 10000
    };

    let lastError: Error | undefined;
    let delay = retryPolicy.initialDelay;

    for (let attempt = 0; attempt <= retryPolicy.maxRetries; attempt++) {
      try {
        const response = await this.mcpClient.sendRequest(
          server,
          request,
          timeout
        );
        return response;
      } catch (error) {
        lastError = error as Error;
        
        if (attempt < retryPolicy.maxRetries) {
          await this.sleep(delay);
          
          if (retryPolicy.backoff === 'exponential') {
            delay = Math.min(delay * 2, retryPolicy.maxDelay);
          } else {
            delay = Math.min(delay + retryPolicy.initialDelay, retryPolicy.maxDelay);
          }
        }
      }
    }

    throw lastError || new Error('Request failed after retries');
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private isLLMRequest(request: MCPRequest): boolean {
    // Check if the request is for chat completions or similar LLM operations
    return request.method === 'chat/completions' || 
           request.method === 'completions' ||
           (request.params && 
            (request.params.messages || 
             request.params.model || 
             request.params.prompt));
  }

  private async handleLLMWithTools(request: MCPRequest, startTime: number): Promise<MCPResponse> {
    if (!this.llmService) {
      throw new Error('LLM service not available');
    }

    try {
      // Extract LLM parameters from the request
      const model = request.params?.model || 'mock-gpt-3.5';
      const messages = request.params?.messages || [{ role: 'user', content: request.params?.prompt || 'Hello' }];
      
      // Get available MCP tools and add them to the LLM options
      const availableTools = this.getAvailableMCPTools();
      const options = {
        temperature: request.params?.temperature,
        max_tokens: request.params?.max_tokens,
        tools: availableTools.length > 0 ? availableTools : undefined,
        ...request.params
      };

      // Call LLM with tools available
      let llmResponse = await this.llmService.chatCompletion(model, messages, options);
      
      // Check if LLM wants to call tools
      if (llmResponse.choices?.[0]?.message?.tool_calls) {
        const toolCallResults = await this.executeMCPToolCalls(llmResponse.choices[0].message.tool_calls);
        
        // Add tool results to messages and get final response
        const messagesWithToolResults = [
          ...messages,
          llmResponse.choices[0].message,
          ...toolCallResults
        ];
        
        llmResponse = await this.llmService.chatCompletion(model, messagesWithToolResults, {
          ...options,
          tools: undefined // Don't offer tools again for the final response
        });
      }

      const latency = Date.now() - startTime;
      this.metricsService.recordRequest('llm-with-tools', latency, true);

      return {
        id: llmResponse.id,
        jsonrpc: '2.0',
        result: llmResponse,
        metadata: {
          serverId: 'llm-with-tools',
          latency,
          timestamp: new Date()
        }
      };
    } catch (error) {
      const latency = Date.now() - startTime;
      this.metricsService.recordRequest('llm-with-tools', latency, false);
      throw error;
    }
  }

  getRoutes(): RouteConfig[] {
    return Array.from(this.routes.values());
  }

  getServers(): MCPServer[] {
    return Array.from(this.servers.values());
  }

  private getAvailableMCPTools(): any[] {
    const tools: any[] = [];
    
    // Get all online servers and their capabilities
    for (const server of this.servers.values()) {
      if (server.status === 'online' && server.capabilities) {
        for (const capability of server.capabilities) {
          tools.push({
            type: 'function',
            function: {
              name: `${server.id}_${capability}`,
              description: `Use ${capability} capability from ${server.id} server`,
              parameters: {
                type: 'object',
                properties: {
                  input: {
                    type: 'string',
                    description: 'Input for the tool'
                  }
                },
                required: ['input']
              }
            }
          });
        }
      }
    }
    
    return tools;
  }

  private async executeMCPToolCalls(toolCalls: any[]): Promise<any[]> {
    const results = [];
    
    for (const toolCall of toolCalls) {
      try {
        const [serverId, capability] = toolCall.function.name.split('_', 2);
        const server = this.servers.get(serverId);
        
        if (!server || server.status !== 'online') {
          results.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: `Error: Server ${serverId} is not available`
          });
          continue;
        }

        const mcpRequest = {
          method: capability,
          params: JSON.parse(toolCall.function.arguments)
        };

        const response = await this.mcpClient.sendRequest(server, mcpRequest, 30000);
        
        results.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(response.result || response)
        });
      } catch (error: any) {
        results.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: `Error: ${error.message}`
        });
      }
    }
    
    return results;
  }
}