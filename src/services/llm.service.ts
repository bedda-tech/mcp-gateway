import { config } from '../config';

export interface LLMProvider {
  id: string;
  name: string;
  type: 'openai' | 'anthropic' | 'local' | 'mock';
  apiKey?: string;
  baseUrl?: string;
  models: string[];
}

export class LLMService {
  private providers: Map<string, LLMProvider> = new Map();

  constructor() {
    // Initialize built-in providers
    this.initializeBuiltInProviders();
  }

  private initializeBuiltInProviders() {
    // Mock provider for testing
    this.providers.set('mock', {
      id: 'mock',
      name: 'Mock Provider',
      type: 'mock',
      models: ['mock-gpt-3.5', 'mock-gpt-4', 'mock-claude-3']
    });

    // OpenAI provider (if API key is configured)
    if (process.env.OPENAI_API_KEY) {
      this.providers.set('openai', {
        id: 'openai',
        name: 'OpenAI',
        type: 'openai',
        apiKey: process.env.OPENAI_API_KEY,
        baseUrl: 'https://api.openai.com/v1',
        models: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo']
      });
    }

    // Anthropic provider (if API key is configured)
    if (process.env.ANTHROPIC_API_KEY) {
      this.providers.set('anthropic', {
        id: 'anthropic',
        name: 'Anthropic',
        type: 'anthropic',
        apiKey: process.env.ANTHROPIC_API_KEY,
        baseUrl: 'https://api.anthropic.com/v1',
        models: ['claude-3-haiku', 'claude-3-sonnet', 'claude-3-opus']
      });
    }
  }

  async chatCompletion(
    model: string,
    messages: Array<{ role: string; content: string }>,
    options: any = {}
  ): Promise<any> {
    const provider = this.getProviderForModel(model);
    
    if (!provider) {
      throw new Error(`No provider found for model: ${model}`);
    }

    switch (provider.type) {
      case 'mock':
        return this.mockChatCompletion(model, messages, options);
      case 'openai':
        return this.openaiChatCompletion(provider, model, messages, options);
      case 'anthropic':
        return this.anthropicChatCompletion(provider, model, messages, options);
      default:
        throw new Error(`Unsupported provider type: ${provider.type}`);
    }
  }

  private getProviderForModel(model: string): LLMProvider | null {
    for (const provider of this.providers.values()) {
      if (provider.models.includes(model)) {
        return provider;
      }
    }
    return null;
  }

  private async mockChatCompletion(
    model: string,
    messages: Array<{ role: string; content: string }>,
    options: any
  ): Promise<any> {
    const lastMessage = messages[messages.length - 1]?.content || '';
    
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));

    const responses = [
      `Hello! I'm ${model}, a mock language model. You asked: "${lastMessage}". This is a simulated response to demonstrate the MCP Gateway working with direct LLM providers.`,
      
      `I see you're testing the MCP Gateway! Your message "${lastMessage}" was processed by ${model}. This system allows you to chat directly with LLMs even without MCP servers configured.`,
      
      `Great question! As ${model}, I can help you understand that this MCP Gateway provides a unified interface to multiple LLM providers. Your input: "${lastMessage}" shows the system is working correctly.`,
      
      `Hi there! ${model} here. I notice you said "${lastMessage}". The MCP Gateway is successfully routing your request directly to me instead of requiring MCP server configurations.`
    ];

    const randomResponse = responses[Math.floor(Math.random() * responses.length)];

    return {
      id: `chatcmpl-${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: randomResponse
        },
        finish_reason: 'stop'
      }],
      usage: {
        prompt_tokens: messages.reduce((acc, msg) => acc + msg.content.length / 4, 0),
        completion_tokens: randomResponse.length / 4,
        total_tokens: (messages.reduce((acc, msg) => acc + msg.content.length / 4, 0)) + (randomResponse.length / 4)
      }
    };
  }

  private async openaiChatCompletion(
    provider: LLMProvider,
    model: string,
    messages: Array<{ role: string; content: string }>,
    options: any
  ): Promise<any> {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${provider.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature || 0.7,
        max_tokens: options.max_tokens || 1000,
        ...options
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    return response.json();
  }

  private async anthropicChatCompletion(
    provider: LLMProvider,
    model: string,
    messages: Array<{ role: string; content: string }>,
    options: any
  ): Promise<any> {
    // Convert messages to Anthropic format
    const systemMessages = messages.filter(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');

    const response = await fetch(`${provider.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${provider.apiKey}`,
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model,
        max_tokens: options.max_tokens || 1000,
        system: systemMessages.map(m => m.content).join('\n'),
        messages: conversationMessages,
        temperature: options.temperature || 0.7,
        ...options
      })
    });

    if (!response.ok) {
      throw new Error(`Anthropic API error: ${response.status}`);
    }

    const data = await response.json();
    
    // Convert to OpenAI-compatible format
    return {
      id: `chatcmpl-${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: data.content[0]?.text || ''
        },
        finish_reason: 'stop'
      }],
      usage: {
        prompt_tokens: data.usage?.input_tokens || 0,
        completion_tokens: data.usage?.output_tokens || 0,
        total_tokens: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0)
      }
    };
  }

  getAvailableModels(): Array<{ id: string; name: string; provider: string }> {
    const models: Array<{ id: string; name: string; provider: string }> = [];
    
    for (const provider of this.providers.values()) {
      for (const modelId of provider.models) {
        models.push({
          id: modelId,
          name: modelId,
          provider: provider.name
        });
      }
    }
    
    return models;
  }

  getProvider(providerId: string): LLMProvider | undefined {
    return this.providers.get(providerId);
  }

  addProvider(provider: LLMProvider): void {
    this.providers.set(provider.id, provider);
  }

  removeProvider(providerId: string): boolean {
    return this.providers.delete(providerId);
  }
}