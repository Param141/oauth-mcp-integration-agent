import { createServer } from 'node:http';
import { URL } from 'node:url';
import crypto from 'node:crypto';
import { NangoMcpClient } from './nango-mcp.mjs';
import { runAgent } from './agent.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const NANGO_BASE_URL = (process.env.NANGO_BASE_URL ?? process.env.NANGO_HOSTPORT ?? 'https://api.nango.dev').replace(/\/$/, '');
const NANGO_SECRET_KEY = process.env.NANGO_SECRET_KEY ?? process.env.NANGO_SECRET_KEY_DEV ?? process.env.NANGO_SECRET_KEY_PROD ?? '';
const PROVIDER_CONFIG_KEY = process.env.NANGO_PROVIDER_CONFIG_KEY ?? 'github-app-oauth';
const SYNC_NAME = process.env.NANGO_SYNC_NAME ?? 'fetch-issues-and-pull-requests';
const STATIC_CONNECTION_ID = process.env.NANGO_CONNECTION_ID?.trim();
const NANGO_WEBHOOK_SIGNING_KEY = (process.env.NANGO_WEBHOOK_SIGNING_KEY ?? '').trim();
const ANTHROPIC_API_KEY = (process.env.ANTHROPIC_API_KEY ?? '').trim();

// Open Server-Sent Events streams to connected browsers. The Nango webhook
// handler broadcasts sync-completion events to these so the UI reloads live.
const sseClients = new Set();
let warnedNoSigningKey = false;

const connectionTags = {
  end_user_id: process.env.NANGO_END_USER_ID ?? 'local-demo-user',
  end_user_email: process.env.NANGO_END_USER_EMAIL ?? 'demo@example.com',
  end_user_display_name: process.env.NANGO_END_USER_DISPLAY_NAME ?? 'Local Demo User',
  organization_id: process.env.NANGO_ORGANIZATION_ID ?? 'local-demo-org',
};

const server = createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        configured: Boolean(NANGO_SECRET_KEY),
        agent: Boolean(ANTHROPIC_API_KEY),
        providerConfigKey: PROVIDER_CONFIG_KEY,
        syncName: SYNC_NAME,
        connectionId: STATIC_CONNECTION_ID || null,
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/connection') {
      const connectionId = await resolveConnectionId();
      sendJson(res, 200, { connectionId, providerConfigKey: PROVIDER_CONFIG_KEY });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/connect/session') {
      requireNangoSecret();

      const session = await nangoRequest('/connect/sessions', {
        method: 'POST',
        body: {
          tags: connectionTags,
          allowed_integrations: [PROVIDER_CONFIG_KEY],
        },
      });

      sendJson(res, 201, {
        sessionToken: session.data?.token,
        connectLink: session.data?.connect_link,
        expiresAt: session.data?.expires_at,
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/repos') {
      const connectionId = await resolveConnectionId();
      const repositories = await listRecords(connectionId, 'GithubRepository');

      sendJson(res, 200, {
        repositories: repositories
          .filter((record) => !isDeletedRecord(record))
          .sort((a, b) => String(a.full_name).localeCompare(String(b.full_name))),
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/issues') {
      const connectionId = await resolveConnectionId();
      const repoId = url.searchParams.get('repoId');
      const [issues, pullRequests] = await Promise.all([
        listRecords(connectionId, 'GithubIssue'),
        listRecords(connectionId, 'GithubPullRequest'),
      ]);

      sendJson(res, 200, {
        issues: filterByRepository(issues, repoId),
        pullRequests: filterByRepository(pullRequests, repoId),
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/refresh') {
      const connectionId = await resolveConnectionId();

      await nangoRequest('/sync/trigger', {
        method: 'POST',
        body: {
          provider_config_key: PROVIDER_CONFIG_KEY,
          connection_id: connectionId,
          syncs: [SYNC_NAME],
        },
      });

      sendJson(res, 202, { ok: true });
      return;
    }

    // NLP agent: a Claude tool-use loop whose tools are the Nango MCP tools
    // (the deployed actions). Streams text + tool activity back as SSE.
    if (req.method === 'POST' && url.pathname === '/api/agent') {
      if (!ANTHROPIC_API_KEY) {
        sendJson(res, 503, {
          error: 'agent_unconfigured',
          message: 'Set ANTHROPIC_API_KEY in backend/.env to enable the AI agent.',
        });
        return;
      }

      const raw = await readRawBody(req);
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }

      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0) {
        sendJson(res, 400, { error: 'bad_request', message: 'messages[] is required.' });
        return;
      }

      // Resolve the connection before streaming so a missing connection returns
      // a clean JSON error instead of a half-open event stream.
      const connectionId = await resolveConnectionId();

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      const send = (event) => {
        try {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        } catch {
          // client gone; abort handles cleanup
        }
      };

      const controller = new AbortController();
      req.on('close', () => controller.abort());

      try {
        const mcp = new NangoMcpClient({
          baseUrl: NANGO_BASE_URL,
          secretKey: NANGO_SECRET_KEY,
          providerConfigKey: PROVIDER_CONFIG_KEY,
          connectionId,
        });

        await runAgent({
          apiKey: ANTHROPIC_API_KEY,
          mcp,
          messages,
          context: body.context,
          onEvent: send,
          signal: controller.signal,
        });
      } catch (error) {
        send({ type: 'error', message: error?.message ?? 'Agent run failed.' });
      } finally {
        res.end();
      }
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/events') {
      startEventStream(req, res);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/nango/webhook') {
      const raw = await readRawBody(req);

      if (!verifyNangoSignature(raw, req.headers)) {
        console.warn('Rejected Nango webhook: invalid signature');
        sendJson(res, 401, { error: 'invalid_signature' });
        return;
      }

      let payload = {};
      try {
        payload = raw ? JSON.parse(raw) : {};
      } catch {
        payload = {};
      }

      console.info('Received Nango webhook', {
        type: payload?.type,
        operation: payload?.operation,
        connectionId: payload?.connectionId,
        providerConfigKey: payload?.providerConfigKey,
        syncName: payload?.syncName,
        model: payload?.model,
        success: payload?.success,
        results: payload?.responseResults,
      });

      // A sync run finished (Nango sends one webhook per model, even for empty
      // syncs). Tell connected browsers so they reload the freshly synced data.
      if (payload?.type === 'sync' && payload?.syncName === SYNC_NAME) {
        broadcastEvent('sync', {
          syncName: payload.syncName,
          model: payload.model,
          connectionId: payload.connectionId,
          providerConfigKey: payload.providerConfigKey,
          success: payload.success !== false,
          results: payload.responseResults ?? null,
        });
      } else if (payload?.type === 'auth' && payload?.operation === 'creation') {
        broadcastEvent('auth', {
          connectionId: payload.connectionId,
          providerConfigKey: payload.providerConfigKey,
        });
      }

      // Ack fast: Nango retries non-2xx responses and times out at 20s.
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: 'not_found' });
  } catch (error) {
    const status = typeof error.status === 'number' ? error.status : 500;
    sendJson(res, status, {
      error: status === 500 ? 'server_error' : 'request_failed',
      message: error.message ?? 'Unexpected error',
    });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.info(`IssueTriage backend listening on http://localhost:${PORT}`);
});

async function resolveConnectionId() {
  requireNangoSecret();

  if (STATIC_CONNECTION_ID) {
    return STATIC_CONNECTION_ID;
  }

  const params = new URLSearchParams({ limit: '50' });
  for (const [key, value] of Object.entries(connectionTags)) {
    if (value) {
      params.set(`tags[${key}]`, value);
    }
  }

  const data = await nangoRequest(`/connections?${params.toString()}`);
  const connections = Array.isArray(data.connections) ? data.connections : [];
  const matching = connections
    .filter((connection) => connection.provider_config_key === PROVIDER_CONFIG_KEY)
    .sort((a, b) => String(b.created ?? '').localeCompare(String(a.created ?? '')))[0];

  if (!matching?.connection_id) {
    const error = new Error('No Nango connection found for this local demo user yet.');
    error.status = 404;
    throw error;
  }

  return matching.connection_id;
}

async function listRecords(connectionId, model) {
  const records = [];
  let cursor;

  do {
    const params = new URLSearchParams({
      model,
      limit: '100',
    });

    if (cursor) {
      params.set('cursor', cursor);
    }

    const data = await nangoRequest(`/records?${params.toString()}`, {
      headers: {
        'Provider-Config-Key': PROVIDER_CONFIG_KEY,
        'Connection-Id': connectionId,
      },
    });

    if (Array.isArray(data.records)) {
      records.push(...data.records);
    }

    cursor = data.next_cursor || null;
  } while (cursor);

  return records;
}

function filterByRepository(records, repoId) {
  return records.filter((record) => {
    if (isDeletedRecord(record)) {
      return false;
    }

    if (!repoId) {
      return true;
    }

    return record.repository_full_name === repoId || record.repository_id === repoId;
  });
}

function isDeletedRecord(record) {
  const metadata = record?._nango_metadata;
  return metadata?.deleted_at || metadata?.last_action === 'DELETED';
}

async function nangoRequest(path, options = {}) {
  requireNangoSecret();

  const response = await fetch(`${NANGO_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${NANGO_SECRET_KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const payload = await readResponse(response);

  if (!response.ok) {
    const message = payload?.error?.message ?? payload?.message ?? `Nango request failed with ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return payload;
}

async function readResponse(response) {
  const text = await response.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function requireNangoSecret() {
  if (!NANGO_SECRET_KEY) {
    const error = new Error('Set NANGO_SECRET_KEY before using the live Nango API.');
    error.status = 503;
    throw error;
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// --- Server-Sent Events + Nango webhooks -----------------------------------

function startEventStream(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  res.write('retry: 3000\n\n');
  res.write(': connected\n\n');

  sseClients.add(res);

  // Keep the connection alive through idle proxy timeouts.
  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      // cleaned up on close
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}

function broadcastEvent(event, data) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// Verify the X-Nango-Hmac-Sha256 header (HMAC-SHA256 of the raw body with the
// environment's webhook signing key). When no signing key is configured we warn
// once and accept — convenient for local dev, but set the key for production.
function verifyNangoSignature(rawBody, headers) {
  if (!NANGO_WEBHOOK_SIGNING_KEY) {
    if (!warnedNoSigningKey) {
      warnedNoSigningKey = true;
      console.warn(
        '⚠️  NANGO_WEBHOOK_SIGNING_KEY is not set — webhook signatures are NOT verified. ' +
          'Copy it from Environment Settings > Webhooks > Signing key for production.',
      );
    }
    return true;
  }

  const provided = headers['x-nango-hmac-sha256'];
  if (typeof provided !== 'string' || provided.length === 0) {
    return false;
  }

  const expected = crypto.createHmac('sha256', NANGO_WEBHOOK_SIGNING_KEY).update(rawBody).digest('hex');
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
