import type { XmcpConfig } from 'xmcp';

const port = Number.parseInt(process.env.MCP_PORT ?? '4200', 10);

const config: XmcpConfig = {
  http: {
    port: Number.isFinite(port) && port > 0 ? port : 4200,
    host: '0.0.0.0',
    endpoint: '/mcp',
    ...(process.env.VERCEL === '1' ? { maxSubscriptions: 0 } : {}),
  },
  stdio: true,
  paths: {
    tools: './src/tools',
    prompts: false,
    resources: false,
    skills: false,
    events: false,
  },
  template: {
    name: 'street-fut-mcp',
    description:
      'Street-Fut multilingual tournament analytics, broadcast briefing, and organizer automation MCP server.',
  },
  typescript: {
    skipTypeCheck: false,
  },
};

export default config;
