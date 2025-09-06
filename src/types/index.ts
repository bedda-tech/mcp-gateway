import { z } from 'zod';

export interface User {
  id: string;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  apiKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
  SERVICE = 'service'
}

export interface MCPServer {
  id: string;
  name: string;
  url: string;
  type: string;
  capabilities: string[];
  healthEndpoint?: string;
  status: ServerStatus;
  lastHealthCheck?: Date;
  metadata?: Record<string, any>;
}

export enum ServerStatus {
  ONLINE = 'online',
  OFFLINE = 'offline',
  DEGRADED = 'degraded',
  UNKNOWN = 'unknown'
}

export interface RouteConfig {
  id: string;
  pattern: string;
  servers: string[];
  loadBalancer: LoadBalancerType;
  retryPolicy?: RetryPolicy;
  timeout?: number;
  rateLimit?: RateLimitConfig;
}

export enum LoadBalancerType {
  ROUND_ROBIN = 'round_robin',
  LEAST_CONNECTIONS = 'least_connections',
  WEIGHTED = 'weighted',
  RANDOM = 'random'
}

export interface RetryPolicy {
  maxRetries: number;
  backoff: 'exponential' | 'linear';
  initialDelay: number;
  maxDelay: number;
}

export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message?: string;
}

export const MCPRequestSchema = z.object({
  method: z.string(),
  params: z.any().optional(),
  context: z.object({
    userId: z.string().optional(),
    sessionId: z.string().optional(),
    metadata: z.record(z.any()).optional()
  }).optional()
});

export type MCPRequest = z.infer<typeof MCPRequestSchema>;

export interface MCPResponse {
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
  metadata?: {
    serverId: string;
    latency: number;
    timestamp: Date;
  };
}

export interface AuthToken {
  userId: string;
  role: UserRole;
  exp: number;
  iat: number;
}

export interface Session {
  id: string;
  userId: string;
  token: string;
  expiresAt: Date;
  createdAt: Date;
  metadata?: Record<string, any>;
}