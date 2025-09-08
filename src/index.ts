import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { config } from './config';
import { RedisService } from './services/redis.service';
import { AuthService } from './services/auth.service';
import { RouterService } from './services/router.service';
import { LoadBalancer } from './services/loadbalancer.service';
import { MCPClient } from './services/mcp-client.service';
import { MetricsService } from './services/metrics.service';
import { LLMService } from './services/llm.service';
import { AuthMiddleware } from './middleware/auth.middleware';
import { LLMApi } from './api/llm.api';
import { AdminApi } from './api/admin.api';
import winston from 'winston';

const logger = winston.createLogger({
  level: config.logging.level,
  format: winston.format.json(),
  transports: [
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

async function bootstrap() {
  const app = express();
  const server = createServer(app);

  // Initialize services
  const redisService = new RedisService();
  const authService = new AuthService(redisService);
  const metricsService = new MetricsService();
  const loadBalancer = new LoadBalancer();
  const mcpClient = new MCPClient();
  const llmService = new LLMService();
  const routerService = new RouterService(loadBalancer, mcpClient, metricsService, llmService);

  // Initialize middleware
  const authMiddleware = new AuthMiddleware(authService);

  // Global middleware
  app.use(helmet());
  app.use(cors(config.cors));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Rate limiting
  const limiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    message: 'Too many requests from this IP'
  });
  app.use('/api', limiter);

  // Health check endpoint
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  });

  // Metrics endpoint
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', 'text/plain');
    const metrics = await metricsService.getMetrics();
    res.send(metrics);
  });

  // API routes
  const llmApi = new LLMApi(authMiddleware, routerService, llmService);
  const adminApi = new AdminApi(authMiddleware, routerService, authService);

  app.use('/api', llmApi.getRouter());
  app.use('/api/admin', adminApi.getRouter());

  // Error handling middleware
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled error:', err);
    res.status(500).json({
      error: {
        message: 'Internal server error',
        type: 'internal_error'
      }
    });
  });

  // Start server
  server.listen(config.server.port, config.server.host, () => {
    logger.info(`MCP Gateway server running on ${config.server.host}:${config.server.port}`);
    logger.info(`Environment: ${config.server.env}`);
  });

  // Graceful shutdown
  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, shutting down gracefully');
    server.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });
  });
}

bootstrap().catch((error) => {
  logger.error('Failed to start server:', error);
  process.exit(1);
});