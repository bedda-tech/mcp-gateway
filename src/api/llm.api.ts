import { Router } from 'express';
import { AuthMiddleware, AuthRequest } from '../middleware/auth.middleware';
import { RouterService } from '../services/router.service';
import { LLMService } from '../services/llm.service';
import { z } from 'zod';

const LLMRequestSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string()
  })),
  model: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.number().positive().optional(),
  tools: z.array(z.object({
    name: z.string(),
    description: z.string(),
    parameters: z.any()
  })).optional(),
  stream: z.boolean().optional()
});

export class LLMApi {
  private router: Router;

  constructor(
    private authMiddleware: AuthMiddleware,
    private routerService: RouterService,
    private llmService?: LLMService
  ) {
    this.router = Router();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    // Chat completions endpoint (OpenAI compatible)
    this.router.post(
      '/v1/chat/completions',
      this.authMiddleware.authenticateApiKey,
      this.handleChatCompletion.bind(this)
    );

    // Tool execution endpoint
    this.router.post(
      '/v1/tools/execute',
      this.authMiddleware.authenticateApiKey,
      this.handleToolExecution.bind(this)
    );

    // List available tools
    this.router.get(
      '/v1/tools',
      this.authMiddleware.authenticateApiKey,
      this.handleListTools.bind(this)
    );

    // Model information
    this.router.get(
      '/v1/models',
      this.authMiddleware.authenticateApiKey,
      this.handleListModels.bind(this)
    );
  }

  private async handleChatCompletion(req: AuthRequest, res: any): Promise<void> {
    try {
      const body = LLMRequestSchema.parse(req.body);
      
      // Convert LLM request to MCP format
      const mcpRequest = {
        method: 'chat/completions',
        params: {
          messages: body.messages,
          model: body.model || 'mock-gpt-3.5',
          temperature: body.temperature,
          max_tokens: body.max_tokens,
          tools: body.tools
        },
        context: {
          userId: req.user?.userId,
          sessionId: req.headers['x-session-id'] as string
        }
      };

      if (body.stream) {
        // Set up SSE for streaming
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        });

        // Handle streaming response
        const response = await this.routerService.route(mcpRequest);
        
        // Stream chunks
        if (response.result?.chunks) {
          for (const chunk of response.result.chunks) {
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          }
        }
        
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        // Non-streaming response
        const response = await this.routerService.route(mcpRequest);
        
        // Format as OpenAI-compatible response
        const formattedResponse = response.result || {
          id: `chatcmpl-${Date.now()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: body.model || 'mcp-gateway',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: response.result?.content || 'No response'
            },
            finish_reason: 'stop'
          }],
          usage: {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: 0
          }
        };

        res.json(formattedResponse);
      }
    } catch (error: any) {
      res.status(400).json({
        error: {
          message: error.message,
          type: 'invalid_request_error',
          code: 'bad_request'
        }
      });
    }
  }

  private async handleToolExecution(req: AuthRequest, res: any): Promise<void> {
    try {
      const { tool, arguments: args } = req.body;

      const mcpRequest = {
        method: `tools.${tool}`,
        params: args,
        context: {
          userId: req.user?.userId,
          sessionId: req.headers['x-session-id'] as string
        }
      };

      const response = await this.routerService.route(mcpRequest, 'tools.*');

      res.json({
        tool,
        result: response.result,
        metadata: response.metadata
      });
    } catch (error: any) {
      res.status(400).json({
        error: {
          message: error.message,
          type: 'tool_execution_error'
        }
      });
    }
  }

  private async handleListTools(req: AuthRequest, res: any): Promise<void> {
    try {
      const mcpRequest = {
        method: 'tools.list',
        params: {},
        context: {
          userId: req.user?.userId
        }
      };

      const response = await this.routerService.route(mcpRequest, 'tools.*');

      res.json({
        tools: response.result?.tools || []
      });
    } catch (error: any) {
      res.status(500).json({
        error: {
          message: 'Failed to list tools',
          type: 'internal_error'
        }
      });
    }
  }

  private async handleListModels(_req: AuthRequest, res: any): Promise<void> {
    try {
      const servers = this.routerService.getServers();
      const serverModels = servers
        .filter(s => s.type === 'llm')
        .map(s => ({
          id: s.id,
          object: 'model',
          created: Math.floor(Date.now() / 1000),
          owned_by: 'mcp-gateway',
          capabilities: s.capabilities
        }));

      // Add LLM service models if available
      const llmModels = this.llmService 
        ? this.llmService.getAvailableModels().map((m: any) => ({
            id: m.id,
            object: 'model',
            created: Math.floor(Date.now() / 1000),
            owned_by: m.provider,
            capabilities: []
          }))
        : [];

      res.json({
        object: 'list',
        data: [...serverModels, ...llmModels]
      });
    } catch (error: any) {
      res.status(500).json({
        error: {
          message: 'Failed to list models',
          type: 'internal_error'
        }
      });
    }
  }

  getRouter(): Router {
    return this.router;
  }
}