import { MCPServer, RouteConfig, MCPRequest, MCPResponse } from '../types';
import { LoadBalancer } from './loadbalancer.service';
import { MCPClient } from './mcp-client.service';
import { MetricsService } from './metrics.service';

export class RouterService {
  private routes: Map<string, RouteConfig> = new Map();
  private servers: Map<string, MCPServer> = new Map();
  private loadBalancer: LoadBalancer;
  private mcpClient: MCPClient;
  private metricsService: MetricsService;

  constructor(
    loadBalancer: LoadBalancer,
    mcpClient: MCPClient,
    metricsService: MetricsService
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

  getRoutes(): RouteConfig[] {
    return Array.from(this.routes.values());
  }

  getServers(): MCPServer[] {
    return Array.from(this.servers.values());
  }
}