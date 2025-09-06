import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../types';
import { config } from '../config';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: UserRole;
  };
}

export class AuthMiddleware {
  constructor(private authService: AuthService) {}

  authenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const token = this.extractToken(req);
      
      if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const decoded = this.authService.verifyToken(token);
      req.user = {
        userId: decoded.userId,
        role: decoded.role
      };

      next();
    } catch (error) {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };

  authenticateApiKey = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const apiKey = req.headers[config.auth.apiKeyHeader] as string;
      
      if (!apiKey) {
        this.authenticate(req, res, next);
        return;
      }

      // In production, validate API key against database
      // For now, we'll accept any key starting with 'mcp_'
      if (!apiKey.startsWith('mcp_')) {
        res.status(401).json({ error: 'Invalid API key' });
        return;
      }

      req.user = {
        userId: 'api-user',
        role: UserRole.SERVICE
      };

      next();
    } catch (error) {
      res.status(401).json({ error: 'Authentication failed' });
    }
  };

  authorize = (requiredRole: UserRole) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      if (!this.authService.hasPermission(req.user.role, requiredRole)) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
      }

      next();
    };
  };

  private extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    return null;
  }
}