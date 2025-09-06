import { MCPServer, LoadBalancerType } from '../types';

export class LoadBalancer {
  private roundRobinIndex: Map<string, number> = new Map();
  private serverConnections: Map<string, number> = new Map();
  private serverWeights: Map<string, number> = new Map();

  addServer(server: MCPServer): void {
    this.serverConnections.set(server.id, 0);
    this.serverWeights.set(server.id, server.metadata?.weight || 1);
  }

  removeServer(serverId: string): void {
    this.serverConnections.delete(serverId);
    this.serverWeights.delete(serverId);
    this.roundRobinIndex.delete(serverId);
  }

  selectServer(servers: MCPServer[], strategy: LoadBalancerType): MCPServer | null {
    if (servers.length === 0) return null;

    switch (strategy) {
      case LoadBalancerType.ROUND_ROBIN:
        return this.roundRobin(servers);
      case LoadBalancerType.LEAST_CONNECTIONS:
        return this.leastConnections(servers);
      case LoadBalancerType.WEIGHTED:
        return this.weighted(servers);
      case LoadBalancerType.RANDOM:
        return this.random(servers);
      default:
        return this.roundRobin(servers);
    }
  }

  private roundRobin(servers: MCPServer[]): MCPServer {
    const key = servers.map(s => s.id).join(',');
    const currentIndex = this.roundRobinIndex.get(key) || 0;
    const server = servers[currentIndex];
    this.roundRobinIndex.set(key, (currentIndex + 1) % servers.length);
    return server;
  }

  private leastConnections(servers: MCPServer[]): MCPServer {
    let minConnections = Infinity;
    let selectedServer = servers[0];

    for (const server of servers) {
      const connections = this.serverConnections.get(server.id) || 0;
      if (connections < minConnections) {
        minConnections = connections;
        selectedServer = server;
      }
    }

    return selectedServer;
  }

  private weighted(servers: MCPServer[]): MCPServer {
    const weightedServers: MCPServer[] = [];

    for (const server of servers) {
      const weight = this.serverWeights.get(server.id) || 1;
      for (let i = 0; i < weight; i++) {
        weightedServers.push(server);
      }
    }

    return weightedServers[Math.floor(Math.random() * weightedServers.length)];
  }

  private random(servers: MCPServer[]): MCPServer {
    return servers[Math.floor(Math.random() * servers.length)];
  }

  incrementConnections(serverId: string): void {
    const current = this.serverConnections.get(serverId) || 0;
    this.serverConnections.set(serverId, current + 1);
  }

  decrementConnections(serverId: string): void {
    const current = this.serverConnections.get(serverId) || 0;
    this.serverConnections.set(serverId, Math.max(0, current - 1));
  }

  getConnectionCount(serverId: string): number {
    return this.serverConnections.get(serverId) || 0;
  }
}