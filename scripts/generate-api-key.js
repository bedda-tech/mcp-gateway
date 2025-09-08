const { v4: uuidv4 } = require('uuid');

// Generate an API key
function generateApiKey() {
  return `mcp_${uuidv4().replace(/-/g, '')}`;
}

// Generate 5 API keys for testing
console.log('🔑 Generated API Keys for MCP Gateway:');
console.log('=====================================');

for (let i = 1; i <= 5; i++) {
  const key = generateApiKey();
  console.log(`${i}. ${key}`);
}

console.log('\n💡 Instructions:');
console.log('1. Copy any of the above API keys');
console.log('2. Go to http://localhost:3001'); 
console.log('3. Paste the API key in the login form');
console.log('4. Click "Connect" to access the chat interface');
console.log('\n📝 Note: These are development keys. In production, keys would be');
console.log('   stored in the database and managed via the admin panel.');