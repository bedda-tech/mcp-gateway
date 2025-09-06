import requests
import json
from typing import Dict, List, Any, Optional
import asyncio
import aiohttp
from dataclasses import dataclass

@dataclass
class ChatMessage:
    role: str
    content: str

class MCPGatewayClient:
    """Python client for MCP Gateway API"""
    
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url
        self.api_key = api_key
        self.headers = {
            'x-api-key': api_key,
            'Content-Type': 'application/json'
        }
    
    def chat_completion(
        self,
        messages: List[ChatMessage],
        model: str = 'default',
        temperature: float = 0.7,
        max_tokens: int = 1000,
        stream: bool = False
    ) -> Dict[str, Any]:
        """Send a chat completion request"""
        
        payload = {
            'messages': [{'role': m.role, 'content': m.content} for m in messages],
            'model': model,
            'temperature': temperature,
            'max_tokens': max_tokens,
            'stream': stream
        }
        
        response = requests.post(
            f'{self.base_url}/api/v1/chat/completions',
            headers=self.headers,
            json=payload
        )
        response.raise_for_status()
        return response.json()
    
    def execute_tool(self, tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        """Execute a specific tool"""
        
        payload = {
            'tool': tool_name,
            'arguments': arguments
        }
        
        response = requests.post(
            f'{self.base_url}/api/v1/tools/execute',
            headers=self.headers,
            json=payload
        )
        response.raise_for_status()
        return response.json()
    
    def list_tools(self) -> List[Dict[str, Any]]:
        """List available tools"""
        
        response = requests.get(
            f'{self.base_url}/api/v1/tools',
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()['tools']
    
    def list_models(self) -> List[Dict[str, Any]]:
        """List available models"""
        
        response = requests.get(
            f'{self.base_url}/api/v1/models',
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()['data']
    
    async def stream_chat_completion(
        self,
        messages: List[ChatMessage],
        on_chunk: callable,
        model: str = 'default',
        temperature: float = 0.7,
        max_tokens: int = 1000
    ):
        """Stream chat completion using SSE"""
        
        payload = {
            'messages': [{'role': m.role, 'content': m.content} for m in messages],
            'model': model,
            'temperature': temperature,
            'max_tokens': max_tokens,
            'stream': True
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f'{self.base_url}/api/v1/chat/completions',
                headers=self.headers,
                json=payload
            ) as response:
                async for line in response.content:
                    if line:
                        line = line.decode('utf-8').strip()
                        if line.startswith('data: '):
                            data = line[6:]
                            if data == '[DONE]':
                                break
                            try:
                                chunk = json.loads(data)
                                await on_chunk(chunk)
                            except json.JSONDecodeError:
                                pass

class MCPGatewayAdmin:
    """Admin client for MCP Gateway management"""
    
    def __init__(self, base_url: str, token: str):
        self.base_url = base_url
        self.headers = {
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        }
    
    # Server management
    def list_servers(self) -> List[Dict[str, Any]]:
        response = requests.get(
            f'{self.base_url}/api/admin/servers',
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()['servers']
    
    def add_server(self, server: Dict[str, Any]) -> Dict[str, Any]:
        response = requests.post(
            f'{self.base_url}/api/admin/servers',
            headers=self.headers,
            json=server
        )
        response.raise_for_status()
        return response.json()['server']
    
    def remove_server(self, server_id: str) -> Dict[str, Any]:
        response = requests.delete(
            f'{self.base_url}/api/admin/servers/{server_id}',
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    # Route management
    def list_routes(self) -> List[Dict[str, Any]]:
        response = requests.get(
            f'{self.base_url}/api/admin/routes',
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()['routes']
    
    def add_route(self, route: Dict[str, Any]) -> Dict[str, Any]:
        response = requests.post(
            f'{self.base_url}/api/admin/routes',
            headers=self.headers,
            json=route
        )
        response.raise_for_status()
        return response.json()['route']
    
    def remove_route(self, route_id: str) -> Dict[str, Any]:
        response = requests.delete(
            f'{self.base_url}/api/admin/routes/{route_id}',
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    # User management
    def create_user(self, user_data: Dict[str, Any]) -> Dict[str, Any]:
        response = requests.post(
            f'{self.base_url}/api/admin/users',
            headers=self.headers,
            json=user_data
        )
        response.raise_for_status()
        return response.json()
    
    def generate_api_key(self, user_id: str) -> str:
        response = requests.post(
            f'{self.base_url}/api/admin/users/{user_id}/api-key',
            headers=self.headers,
            json={}
        )
        response.raise_for_status()
        return response.json()['apiKey']


def main():
    """Example usage of the MCP Gateway client"""
    
    # Initialize client
    client = MCPGatewayClient('http://localhost:3000', 'mcp_your_api_key_here')
    
    try:
        # List available models
        print("Available models:")
        models = client.list_models()
        for model in models:
            print(f"  - {model['id']}: {model.get('capabilities', [])}")
        
        # List available tools
        print("\nAvailable tools:")
        tools = client.list_tools()
        for tool in tools:
            print(f"  - {tool}")
        
        # Simple chat completion
        print("\nChat completion:")
        messages = [
            ChatMessage(role='system', content='You are a helpful assistant.'),
            ChatMessage(role='user', content='What is the capital of France?')
        ]
        response = client.chat_completion(messages)
        print(response['choices'][0]['message']['content'])
        
        # Execute a tool
        print("\nTool execution:")
        result = client.execute_tool('calculator', {
            'operation': 'add',
            'a': 5,
            'b': 3
        })
        print(f"Result: {result}")
        
    except Exception as e:
        print(f"Error: {e}")


async def streaming_example():
    """Example of streaming chat completion"""
    
    client = MCPGatewayClient('http://localhost:3000', 'mcp_your_api_key_here')
    
    async def handle_chunk(chunk):
        if 'choices' in chunk and len(chunk['choices']) > 0:
            delta = chunk['choices'][0].get('delta', {})
            if 'content' in delta:
                print(delta['content'], end='', flush=True)
    
    messages = [
        ChatMessage(role='user', content='Tell me a story about a robot.')
    ]
    
    await client.stream_chat_completion(messages, handle_chunk)
    print()  # New line after streaming


def admin_example():
    """Example usage of the admin client"""
    
    admin = MCPGatewayAdmin('http://localhost:3000', 'your_jwt_token_here')
    
    try:
        # Add a new MCP server
        server = admin.add_server({
            'name': 'LLM Server 1',
            'url': 'ws://llm-server-1:8080',
            'type': 'llm',
            'capabilities': ['chat', 'completion'],
            'healthEndpoint': '/health'
        })
        print(f"Added server: {server}")
        
        # Create a route
        route = admin.add_route({
            'pattern': 'llm.*',
            'servers': [server['id']],
            'loadBalancer': 'round_robin',
            'timeout': 30000,
            'retryPolicy': {
                'maxRetries': 3,
                'backoff': 'exponential',
                'initialDelay': 1000,
                'maxDelay': 10000
            }
        })
        print(f"Added route: {route}")
        
        # List all servers
        servers = admin.list_servers()
        print(f"All servers: {servers}")
        
        # List all routes
        routes = admin.list_routes()
        print(f"All routes: {routes}")
        
    except Exception as e:
        print(f"Admin error: {e}")


if __name__ == '__main__':
    # Run synchronous example
    main()
    
    # Run async streaming example
    # asyncio.run(streaming_example())
    
    # Run admin example
    # admin_example()