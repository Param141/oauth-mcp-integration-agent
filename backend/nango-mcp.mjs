// Minimal client for Nango's hosted MCP server (https://api.nango.dev/mcp).
//
// It speaks MCP JSON-RPC 2.0 over Nango's Streamable HTTP endpoint. Nango's MCP
// is stateless (it returns no session id), so every call is a self-contained
// POST carrying the connection + integration headers. Nango exposes each
// *enabled, deployed action* of the integration as an MCP tool, so adding a
// Nango action automatically grows the agent's toolset.
//
// Responses arrive either as a single JSON object or as an SSE stream of
// `data:` lines — `_parse` handles both.

const PROTOCOL_VERSION = '2025-06-18';

export class NangoMcpClient {
  constructor({ baseUrl, secretKey, providerConfigKey, connectionId }) {
    this.url = `${baseUrl.replace(/\/$/, '')}/mcp`;
    this.headers = {
      Authorization: `Bearer ${secretKey}`,
      'provider-config-key': providerConfigKey,
      'connection-id': connectionId,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    this._id = 0;
  }

  async _rpc(method, params) {
    const id = ++this._id;
    const res = await fetch(this.url, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ jsonrpc: '2.0', id, method, ...(params && { params }) }),
    });
    const text = await res.text();
    const message = this._parse(text, id);
    if (message?.error) {
      throw new Error(`Nango MCP ${method} error: ${message.error.message ?? JSON.stringify(message.error)}`);
    }
    if (!res.ok && !message) {
      throw new Error(`Nango MCP ${method} failed: HTTP ${res.status} ${text.slice(0, 300)}`);
    }
    return message?.result;
  }

  _parse(text, id) {
    const trimmed = text.trim();
    if (trimmed.startsWith('{')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return undefined;
      }
    }
    let match;
    for (const line of trimmed.split('\n')) {
      if (!line.startsWith('data:')) continue;
      try {
        const msg = JSON.parse(line.slice(5).trim());
        if (msg.id === id) return msg;
        match ??= msg;
      } catch {
        // ignore SSE comments / keep-alives
      }
    }
    return match;
  }

  async initialize() {
    return this._rpc('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'issuetriage-agent', version: '1.0.0' },
    });
  }

  async listTools() {
    const result = await this._rpc('tools/list');
    return result?.tools ?? [];
  }

  async callTool(name, args) {
    const result = await this._rpc('tools/call', { name, arguments: args ?? {} });
    return {
      isError: Boolean(result?.isError),
      // Join text content blocks; the action's JSON output comes back as text.
      text: Array.isArray(result?.content)
        ? result.content
            .map((block) => (block?.type === 'text' ? block.text : JSON.stringify(block)))
            .join('\n')
        : JSON.stringify(result ?? {}),
    };
  }
}
