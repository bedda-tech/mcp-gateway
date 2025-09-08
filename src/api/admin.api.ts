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

    // User-specific server management (no admin required)
    this.router.get(
      '/my/servers',
      this.authMiddleware.authenticateApiKey,
      this.handleListMyServers.bind(this)
    );

    this.router.post(
      '/my/servers',
      this.authMiddleware.authenticateApiKey,
      this.handleAddMyServer.bind(this)
    );

    this.router.delete(
      '/my/servers/:id',
      this.authMiddleware.authenticateApiKey,
      this.handleRemoveMyServer.bind(this)
    );
  }

  private async handleListServers(_req: AuthRequest, res: any): Promise<void> {
    const servers = this.routerService.getServers();
    res.json({ servers });
  }

  private async handleAddServer(req: AuthRequest, res: any): Promise<void> {
    try {
      // Handle both URL-based and command-based server configurations
      const server: MCPServer = {
        id: uuidv4(),
        name: req.body.name,
        url: req.body.url || `local://${req.body.command}`,
        type: req.body.type || 'general',
        capabilities: req.body.capabilities || [],
        healthEndpoint: req.body.healthEndpoint,
        status: 'unknown' as any,
        metadata: {
          ...req.body.metadata,
          // Store command-based configuration if provided
          command: req.body.command,
          args: req.body.args,
          env: req.body.env,
          workingDirectory: req.body.workingDirectory,
          description: req.body.description,
          authentication: req.body.authentication,
          // Store user info for user-specific servers
          userId: req.user?.userId,
          addedAt: new Date().toISOString()
        }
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

  // User-specific server management methods
  private async handleListMyServers(req: AuthRequest, res: any): Promise<void> {
    try {
      const allServers = this.routerService.getServers();
      // Filter servers to only show user's servers (or global ones without userId)
      const myServers = allServers.filter(server => 
        !server.metadata?.userId || server.metadata.userId === req.user?.userId
      );
      res.json({ servers: myServers });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  private async handleAddMyServer(req: AuthRequest, res: any): Promise<void> {
    try {
      // Force userId to be the authenticated user's ID
      const server: MCPServer = {
        id: uuidv4(),
        name: req.body.name,
        url: req.body.url || `local://${req.body.command}`,
        type: req.body.type || 'general',
        capabilities: req.body.capabilities || [],
        healthEndpoint: req.body.healthEndpoint,
        status: 'unknown' as any,
        metadata: {
          ...req.body.metadata,
          // Store command-based configuration if provided
          command: req.body.command,
          args: req.body.args,
          env: req.body.env,
          workingDirectory: req.body.workingDirectory,
          description: req.body.description,
          authentication: req.body.authentication,
          // Force user info for user-specific servers
          userId: req.user?.userId,
          addedAt: new Date().toISOString(),
          userManaged: true
        }
      };

      this.routerService.addServer(server);
      res.json({ server });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  private async handleRemoveMyServer(req: AuthRequest, res: any): Promise<void> {
    try {
      const serverId = req.params.id;
      const allServers = this.routerService.getServers();
      const server = allServers.find(s => s.id === serverId);
      
      // Check if server exists and belongs to the user
      if (!server) {
        return res.status(404).json({ error: 'Server not found' });
      }
      
      if (server.metadata?.userId && server.metadata.userId !== req.user?.userId) {
        return res.status(403).json({ error: 'You can only remove your own servers' });
      }
      
      this.routerService.removeServer(serverId);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  getRouter(): Router {
    return this.router;
  }
}