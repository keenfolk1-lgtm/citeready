#!/usr/bin/env node
/**
 * CiteReady MCP Server — zero-dependency Node ESM stdio server (JSON-RPC 2.0).
 *
 * Transport: newline-delimited JSON-RPC 2.0 over stdin/stdout.
 * Environment:
 *   CITEREADY_API_BASE  (default: https://citeready.keenfolk1.workers.dev)
 *   CITEREADY_API_KEY   (optional Pro/Agency Bearer API key)
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_API_BASE = 'https://citeready.keenfolk1.workers.dev';
export const PROTOCOL_VERSION = '2024-11-05';

export const TOOLS = [
  {
    name: 'citeready_scan',
    description:
      'Scan a public website for AI Search (GEO) and llms.txt readiness across 5 pillars and 7 AI crawlers. Returns score, grade, bot permissions, issues, and report URL.',
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Public URL or domain to scan (e.g. "https://example.com").',
        },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'citeready_generate_llms_txt',
    description:
      'Generate spec-compliant llms.txt, AI-friendly robots.txt snippet, and Organization/WebSite JSON-LD derived from a live public website.',
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Public URL or domain to analyze (e.g. "https://example.com").',
        },
        includeFull: {
          type: 'boolean',
          description: 'Include llms-full.txt markdown digest when available.',
        },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'citeready_get_report',
    description:
      'Fetch the latest stored CiteReady AI Search readiness report for a domain without triggering a fresh crawl.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          description: 'Domain name (e.g. "example.com").',
        },
      },
      required: ['domain'],
      additionalProperties: false,
    },
  },
];

function normalizeBase(raw) {
  return String(raw || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
}

function normalizeUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) throw new Error('Parameter "url" is required');
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
}

function normalizeDomain(raw) {
  const val = String(raw || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .toLowerCase();
  if (!val) throw new Error('Parameter "domain" is required');
  return val;
}

function buildHeaders(apiKey, hasBody = false) {
  const headers = { accept: 'application/json' };
  if (hasBody) headers['content-type'] = 'application/json';
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  return headers;
}

async function fetchJson(url, options, fetchImpl) {
  const res = await fetchImpl(url, options);
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
  }
  return json;
}

export function createMcpHandler({
  apiBase = process.env.CITEREADY_API_BASE || DEFAULT_API_BASE,
  apiKey = process.env.CITEREADY_API_KEY || '',
  fetchImpl = fetch,
} = {}) {
  const base = normalizeBase(apiBase);

  async function callTool(name, args = {}) {
    if (name === 'citeready_scan') {
      const targetUrl = normalizeUrl(args.url);
      const data = await fetchJson(
        `${base}/api/v1/scan`,
        {
          method: 'POST',
          headers: buildHeaders(apiKey, true),
          body: JSON.stringify({ url: targetUrl }),
        },
        fetchImpl
      );
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }

    if (name === 'citeready_generate_llms_txt') {
      const targetUrl = normalizeUrl(args.url);
      const data = await fetchJson(
        `${base}/api/v1/scan`,
        {
          method: 'POST',
          headers: buildHeaders(apiKey, true),
          body: JSON.stringify({ url: targetUrl }),
        },
        fetchImpl
      );
      const scan = data.scan || data.report || data;
      const gen = scan.generated || data.generated || {};
      const output = {
        domain: scan.domain || normalizeDomain(targetUrl),
        score: scan.score,
        grade: scan.grade,
        reportUrl:
          scan.reportUrl ||
          data.reportUrl ||
          `${base}/r/${encodeURIComponent(scan.domain || normalizeDomain(targetUrl))}`,
        llmsTxt: gen.llmsTxt || '',
        robotsTxtSnippet: gen.robotsTxtSnippet || gen.robotsTxt || '',
        jsonLd: gen.jsonLd || null,
      };
      if (args.includeFull) {
        output.llmsFullTxt = gen.llmsFullTxt || '';
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
      };
    }

    if (name === 'citeready_get_report') {
      const domain = normalizeDomain(args.domain);
      const data = await fetchJson(
        `${base}/api/v1/report/${encodeURIComponent(domain)}`,
        {
          method: 'GET',
          headers: buildHeaders(apiKey, false),
        },
        fetchImpl
      );
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    }

    const err = new Error(`Unknown tool: ${name}`);
    err.code = -32602;
    throw err;
  }

  return async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id: msg?.id ?? null,
        error: { code: -32600, message: 'Invalid Request' },
      };
    }

    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
    const { id, method, params } = msg;

    // Notifications require no response
    if (!hasId || method === 'notifications/initialized' || String(method || '').startsWith('notifications/')) {
      return null;
    }

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: {
              name: 'citeready-mcp',
              version: '1.0.0',
            },
          },
        };
      }

      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
      }

      if (method === 'tools/list') {
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: TOOLS },
        };
      }

      if (method === 'tools/call') {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        if (!toolName || typeof toolName !== 'string') {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Missing tool name' },
          };
        }
        try {
          const result = await callTool(toolName, toolArgs);
          return { jsonrpc: '2.0', id, result };
        } catch (err) {
          if (err && err.code === -32602) {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32602, message: err.message },
            };
          }
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: `Error calling ${toolName}: ${err instanceof Error ? err.message : String(err)}`,
                },
              ],
            },
          };
        }
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : 'Internal error',
        },
      };
    }
  };
}

export function startStdioServer(options = {}) {
  const handleMessage = createMcpHandler(options);
  let buffer = '';

  function send(obj) {
    process.stdout.write(`${JSON.stringify(obj)}\n`);
  }

  // Process messages sequentially to preserve deterministic stdout ordering
  let queue = Promise.resolve();

  function enqueueLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    queue = queue.then(async () => {
      let msg;
      try {
        msg = JSON.parse(trimmed);
      } catch {
        send({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' },
        });
        return;
      }
      const response = await handleMessage(msg);
      if (response !== null) {
        send(response);
      }
    });
  }

  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let newlineIndex;
    while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newlineIndex);
      buffer = buffer.slice(newlineIndex + 1);
      enqueueLine(line);
    }
  });
  process.stdin.on('end', () => {
    if (buffer.trim()) {
      enqueueLine(buffer);
      buffer = '';
    }
  });
}

const isEntrypoint = (() => {
  if (!process.argv[1]) return false;
  const current = path.resolve(fileURLToPath(import.meta.url));
  const invoked = path.resolve(process.argv[1]);
  return process.platform === 'win32'
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
})();

if (isEntrypoint) {
  startStdioServer();
}
