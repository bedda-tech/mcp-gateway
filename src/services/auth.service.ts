import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { User, UserRole, AuthToken, Session } from '../types';
import { config } from '../config';
import { RedisService } from './redis.service';

export class AuthService {
  private redisService: RedisService;

  constructor(redisService: RedisService) {
    this.redisService = redisService;
  }

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, config.auth.bcryptRounds);
  }

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  generateToken(user: User): string {
    const payload: AuthToken = {
      userId: user.id,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60),
      iat: Math.floor(Date.now() / 1000)
    };

    return jwt.sign(payload, config.auth.jwtSecret);
  }

  verifyToken(token: string): AuthToken {
    try {
      return jwt.verify(token, config.auth.jwtSecret) as AuthToken;
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  generateApiKey(): string {
    return `mcp_${uuidv4().replace(/-/g, '')}`;
  }

  async createSession(user: User): Promise<Session> {
    const token = this.generateToken(user);
    const session: Session = {
      id: uuidv4(),
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: new Date()
    };

    await this.redisService.set(
      `session:${session.id}`,
      JSON.stringify(session),
      86400
    );

    return session;
  }

  async validateSession(sessionId: string): Promise<Session | null> {
    const sessionData = await this.redisService.get(`session:${sessionId}`);
    if (!sessionData) return null;

    const session = JSON.parse(sessionData) as Session;
    if (new Date(session.expiresAt) < new Date()) {
      await this.redisService.del(`session:${sessionId}`);
      return null;
    }

    return session;
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.redisService.del(`session:${sessionId}`);
  }

  hasPermission(role: UserRole, requiredRole: UserRole): boolean {
    const roleHierarchy = {
      [UserRole.ADMIN]: 3,
      [UserRole.SERVICE]: 2,
      [UserRole.USER]: 1
    };

    return roleHierarchy[role] >= roleHierarchy[requiredRole];
  }
}