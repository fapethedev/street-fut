import type { Middleware } from 'xmcp';
import {
  extractApiKeyFromHeaders,
  runWithMcpContext,
  verifyApiKeyWithApi,
} from './lib/mcp-auth';

const middleware: Middleware = async (req, res, next) => {
  if (req.path === '/health' && req.method === 'GET') {
    res.status(200).json({ status: 'ok', service: 'street-fut-mcp' });
    return;
  }

  const apiKey = extractApiKeyFromHeaders(req.headers);
  if (!apiKey) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing Better Auth API key (x-api-key or Authorization Bearer).',
    });
    return;
  }

  try {
    const context = await verifyApiKeyWithApi(apiKey);
    if (!context) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid, expired, or revoked API key.',
      });
      return;
    }

    runWithMcpContext(context, () => {
      next();
    });
  } catch {
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Unable to validate API key against Street-Fut API.',
    });
  }
};

export default middleware;
