import WebSocket from 'ws';
import { MCPServer, MCPRequest, MCPResponse } from '../types';
import { v4 as uuidv4 } from 'uuid';

export class MCPClient {
  private connections: Map<string, WebSocket> = new Map();
  private pendingRequests: Map<string, {
    resolve: (response: MCPResponse) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }> = new Map();

  async connect(server: MCPServer): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(server.url);

      ws.on('open', () => {
        this.connections.set(server.id, ws);
        this.setupMessageHandler(server.id, ws);
        resolve();
      });

      ws.on('error', (error) => {
        reject(error);
      });

      ws.on('close', () => {
        this.connections.delete(server.id);
      });
    });
  }

  disconnect(serverId: string): void {
    const ws = this.connections.get(serverId);
    if (ws) {
      ws.close();
      this.connections.delete(serverId);
    }
  }

  async sendRequest(
    server: MCPServer,
    request: MCPRequest,
    timeout: number = 30000
  ): Promise<MCPResponse> {
    const ws = this.connections.get(server.id);
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      await this.connect(server);
    }

    const requestId = uuidv4();
    const message = {
      jsonrpc: '2.0',
      id: requestId,
      method: request.method,
      params: request.params
    };

    return new Promise((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`Request timeout after ${timeout}ms`));
      }, timeout);

      this.pendingRequests.set(requestId, {
        resolve,
        reject,
        timeout: timeoutHandle
      });

      const connection = this.connections.get(server.id);
      if (!connection) {
        clearTimeout(timeoutHandle);
        this.pendingRequests.delete(requestId);
        reject(new Error('No connection to server'));
        return;
      }

      connection.send(JSON.stringify(message), (error) => {
        if (error) {
          clearTimeout(timeoutHandle);
          this.pendingRequests.delete(requestId);
          reject(error);
        }
      });
    });
  }

  private setupMessageHandler(_serverId: string, ws: WebSocket): void {
    ws.on('message', (data) => {
      try {
        const response = JSON.parse(data.toString());
        
        if (response.id && this.pendingRequests.has(response.id)) {
          const pending = this.pendingRequests.get(response.id)!;
          clearTimeout(pending.timeout);
          this.pendingRequests.delete(response.id);

          if (response.error) {
            pending.resolve({
              error: response.error
            });
          } else {
            pending.resolve({
              result: response.result
            });
          }
        }
      } catch (error) {
        console.error('Failed to parse MCP response:', error);
      }
    });
  }

  isConnected(serverId: string): boolean {
    const ws = this.connections.get(serverId);
    return ws !== undefined && ws.readyState === WebSocket.OPEN;
  }

  getConnectionStatus(): Map<string, boolean> {
    const status = new Map<string, boolean>();
    for (const [serverId, ws] of this.connections) {
      status.set(serverId, ws.readyState === WebSocket.OPEN);
    }
    return status;
  }
}