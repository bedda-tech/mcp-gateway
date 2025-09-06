import { Router } from 'express';
import { AuthMiddleware, AuthRequest } from '../middleware/auth.middleware';
import { RouterService } from '../services/router.service';
import { AuthService } from '../services/auth.service';
import { UserRole, MCPServer, RouteConfig, LoadBalancerType } from '../types';
import { v4 as uuidv4 } from 'uuid';

export class AdminApi {
  private router: Router;

  constructor(
    private authMiddleware: AuthMiddleware,
    private routerService: RouterService,
    private authService: AuthService
  ) {
    this.router = Router();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    // Server management
    this.router.get(
      '/servers',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleListServers.bind(this)
    );

    this.router.post(
      '/servers',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleAddServer.bind(this)
    );

    this.router.delete(
      '/servers/:id',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleRemoveServer.bind(this)
    );

    // Route management
    this.router.get(
      '/routes',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleListRoutes.bind(this)
    );

    this.router.post(
      '/routes',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleAddRoute.bind(this)
    );

    this.router.delete(
      '/routes/:id',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleRemoveRoute.bind(this)
    );

    // User management
    this.router.post(
      '/users',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleCreateUser.bind(this)
    );

    this.router.post(
      '/users/:userId/api-key',
      this.authMiddleware.authenticate,
      this.authMiddleware.authorize(UserRole.ADMIN),
      this.handleGenerateApiKey.bind(this)
    );
  }

  private async handleListServers(_req: AuthRequest, res: any): Promise<void> {
    const servers = this.routerService.getServers();
    res.json({ servers });
  }

  private async handleAddServer(req: AuthRequest, res: any): Promise<void> {
    try {
      const server: MCPServer = {
        id: uuidv4(),
        name: req.body.name,
        url: req.body.url,
        type: req.body.type || 'general',
        capabilities: req.body.capabilities || [],
        healthEndpoint: req.body.healthEndpoint,
        status: 'unknown' as any,
        metadata: req.body.metadata
      };

      this.routerService.addServer(server);
      res.json({ server });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async handleRemoveServer(req: AuthRequest, res: any): Promise<void> {
    try {
      this.routerService.removeServer(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async handleListRoutes(_req: AuthRequest, res: any): Promise<void> {
    const routes = this.routerService.getRoutes();
    res.json({ routes });
  }

  private async handleAddRoute(req: AuthRequest, res: any): Promise<void> {
    try {
      const route: RouteConfig = {
        id: uuidv4(),
        pattern: req.body.pattern,
        servers: req.body.servers,
        loadBalancer: req.body.loadBalancer || LoadBalancerType.ROUND_ROBIN,
        retryPolicy: req.body.retryPolicy,
        timeout: req.body.timeout,
        rateLimit: req.body.rateLimit
      };

      this.routerService.addRoute(route);
      res.json({ route });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async handleRemoveRoute(req: AuthRequest, res: any): Promise<void> {
    try {
      this.routerService.removeRoute(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async handleCreateUser(req: AuthRequest, res: any): Promise<void> {
    try {
      const hashedPassword = await this.authService.hashPassword(req.body.password);
      
      const user = {
        id: uuidv4(),
        username: req.body.username,
        email: req.body.email,
        password: hashedPassword,
        role: req.body.role || UserRole.USER,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // In production, save to database
      const session = await this.authService.createSession(user);
      
      res.json({
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        },
        token: session.token
      });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async handleGenerateApiKey(_req: AuthRequest, res: any): Promise<void> {
    try {
      const apiKey = this.authService.generateApiKey();
      
      // In production, save API key to database associated with user
      res.json({ apiKey });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  getRouter(): Router {
    return this.router;
  }
}