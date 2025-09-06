import { register, Counter, Histogram, Gauge } from 'prom-client';

export class MetricsService {
  private requestCounter: Counter<string>;
  private requestDuration: Histogram<string>;
  private activeConnections: Gauge<string>;
  private serverHealth: Gauge<string>;

  constructor() {
    this.requestCounter = new Counter({
      name: 'mcp_gateway_requests_total',
      help: 'Total number of requests processed',
      labelNames: ['server', 'method', 'status']
    });

    this.requestDuration = new Histogram({
      name: 'mcp_gateway_request_duration_ms',
      help: 'Request duration in milliseconds',
      labelNames: ['server', 'method'],
      buckets: [10, 50, 100, 500, 1000, 5000, 10000]
    });

    this.activeConnections = new Gauge({
      name: 'mcp_gateway_active_connections',
      help: 'Number of active connections',
      labelNames: ['server']
    });

    this.serverHealth = new Gauge({
      name: 'mcp_gateway_server_health',
      help: 'Server health status (1=healthy, 0=unhealthy)',
      labelNames: ['server', 'name']
    });

    register.registerMetric(this.requestCounter);
    register.registerMetric(this.requestDuration);
    register.registerMetric(this.activeConnections);
    register.registerMetric(this.serverHealth);
  }

  recordRequest(server: string, duration: number, success: boolean, method?: string): void {
    const status = success ? 'success' : 'failure';
    this.requestCounter.inc({ server, method: method || 'unknown', status });
    this.requestDuration.observe({ server, method: method || 'unknown' }, duration);
  }

  updateActiveConnections(server: string, count: number): void {
    this.activeConnections.set({ server }, count);
  }

  updateServerHealth(server: string, name: string, healthy: boolean): void {
    this.serverHealth.set({ server, name }, healthy ? 1 : 0);
  }

  async getMetrics(): Promise<string> {
    return register.metrics();
  }

  reset(): void {
    register.clear();
  }
}