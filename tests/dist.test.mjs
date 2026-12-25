import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  parseArgs,
  csvEscape,
  parseDomainsFile,
  sanitizeFilename,
  runScan,
  runGenerate,
  runOutreach,
  buildOutreachBriefEn,
  buildOutreachBriefRu,
} from '../cli/citeready.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(ROOT, 'cli', 'citeready.mjs');
const MCP_PATH = path.join(ROOT, 'mcp', 'server.mjs');
const ACTION_PATH = path.join(ROOT, 'action.yml');

function makeMockReport(domain, score = 84, grade = 'B') {
  return {
    domain,
    url: `https://${domain}`,
    score,
    grade,
    reportUrl: `https://citeready.test/r/${domain}`,
    breakdown: {
      aiCrawlers: { score: 22, max: 25 },
      llmsManifest: { score: 20, max: 25 },
      structuredData: { score: 17, max: 20 },
      contentCitability: { score: 12, max: 15 },
      technicalHygiene: { score: 13, max: 15 },
    },
    bots: {
      GPTBot: 'allowed',
      'OAI-SearchBot': 'allowed',
      ClaudeBot: 'allowed',
      PerplexityBot: 'allowed',
      'Google-Extended': 'unspecified',
      'Applebot-Extended': 'allowed',
      CCBot: 'blocked',
    },
    checks: {
      https: true,
      hasRobotsTxt: true,
      hasLlmsTxt: true,
      hasLlmsFullTxt: false,
      hasCanonical: true,
      hasOpenGraph: true,
      jsonLdTypes: ['Organization', 'WebSite'],
    },
    issues: [
      {
        severity: 'high',
        code: 'MISSING_LLMS_FULL',
        title: 'Missing llms-full.txt',
        impact: 'AI assistants lack an expanded markdown digest.',
        fix: 'Publish /llms-full.txt at site root.',
      },
      {
        severity: 'low',
        code: 'CCBOT_BLOCKED',
        title: 'CCBot is blocked',
        impact: 'Common Crawl training corpus cannot index pages.',
        fix: 'Allow CCBot if desired in robots.txt.',
      },
    ],
    generated: {
      llmsTxt: `# ${domain}\n\n> AI summary for ${domain}\n\n## Docs\n- [Home](https://${domain}/): Main page\n`,
      llmsFullTxt: `# ${domain} Full Digest\n\nDetailed documentation for ${domain}.\n`,
      robotsTxtSnippet: `User-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'Organization', name: domain, url: `https://${domain}` },
          { '@type': 'WebSite', name: domain, url: `https://${domain}` },
        ],
      },
    },
  };
}

async function startMockServer() {
  const requests = [];
  const scoresByDomain = new Map([
    ['good.example', { score: 88, grade: 'B+' }],
    ['weak.example', { score: 42, grade: 'F' }],
  ]);

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      requests.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: bodyStr,
      });

      res.setHeader('content-type', 'application/json');

      if (req.method === 'POST' && req.url === '/api/v1/scan') {
        const body = JSON.parse(bodyStr || '{}');
        const target = String(body.url || 'https://example.com');
        const domain = new URL(target).hostname.toLowerCase();
        const preset = scoresByDomain.get(domain) || { score: 84, grade: 'B' };
        res.writeHead(200);
        res.end(JSON.stringify(makeMockReport(domain, preset.score, preset.grade)));
        return;
      }

      if (req.method === 'GET' && req.url?.startsWith('/api/v1/report/')) {
        const domain = decodeURIComponent(req.url.slice('/api/v1/report/'.length));
        const preset = scoresByDomain.get(domain) || { score: 84, grade: 'B' };
        res.writeHead(200);
        res.end(JSON.stringify(makeMockReport(domain, preset.score, preset.grade)));
        return;
      }

      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Not found' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function runCliProcess(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI_PATH, ...args], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d.toString('utf8')));
    child.stderr.on('data', (d) => (stderr += d.toString('utf8')));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

test('CLI helpers: parseArgs, csvEscape, parseDomainsFile, sanitizeFilename', () => {
  const parsed = parseArgs(['scan', 'https://example.com', '--json', '--min-score', '75', '--key=cr_live_abc']);
  assert.equal(parsed.command, 'scan');
  assert.deepEqual(parsed.args, ['https://example.com']);
  assert.equal(parsed.flags.json, true);
  assert.equal(parsed.flags['min-score'], '75');
  assert.equal(parsed.flags.key, 'cr_live_abc');

  assert.equal(csvEscape('hello, "world"'), '"hello, ""world"""');
  assert.equal(csvEscape('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvEscape(84), '84');

  const domains = parseDomainsFile('# comment\n\nhttps://Example.com/docs\nexample.com\nfoo.org\n');
  assert.deepEqual(domains, ['example.com', 'foo.org']);

  assert.equal(sanitizeFilename('../../etc/passwd'), 'site');
  assert.equal(sanitizeFilename('https://My-Site.example/path'), 'my-site.example');
});

test('CLI scan: table output, --json, Bearer key, and --min-score exit codes', async () => {
  const mock = await startMockServer();
  try {
    // Pass table scan
    const passRes = await runCliProcess([
      'scan',
      'https://good.example',
      '--api',
      mock.baseUrl,
      '--key',
      'cr_live_testkey',
      '--min-score',
      '80',
    ]);
    assert.equal(passRes.code, 0, passRes.stderr);
    assert.match(passRes.stdout, /good\.example/);
    assert.match(passRes.stdout, /88\/100/);
    assert.match(passRes.stdout, /AI Crawlers/);
    assert.equal(mock.requests[0].headers.authorization, 'Bearer cr_live_testkey');

    // JSON output
    const jsonRes = await runCliProcess([
      'scan',
      'https://good.example',
      '--api',
      mock.baseUrl,
      '--json',
    ]);
    assert.equal(jsonRes.code, 0, jsonRes.stderr);
    const data = JSON.parse(jsonRes.stdout);
    assert.equal(data.score, 88);
    assert.equal(data.grade, 'B+');

    // Fail min-score gate
    const failRes = await runCliProcess([
      'scan',
      'https://weak.example',
      '--api',
      mock.baseUrl,
      '--min-score',
      '70',
    ]);
    assert.equal(failRes.code, 1);
    assert.match(failRes.stdout, /42\/100/);

    // Direct helper test
    const lines = [];
    const direct = await runScan({
      url: 'weak.example',
      apiBase: mock.baseUrl,
      minScore: 50,
      stdout: (s) => lines.push(s),
    });
    assert.equal(direct.exitCode, 1);
    assert.equal(direct.payload.score, 42);
  } finally {
    await mock.close();
  }
});

test('CLI generate: writes llms.txt, robots.ai.txt, and valid schema.jsonld.json', async () => {
  const mock = await startMockServer();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'citeready-gen-'));
  try {
    const out = [];
    const res = await runGenerate({
      url: 'https://good.example',
      apiBase: mock.baseUrl,
      outDir: tmpDir,
      stdout: (s) => out.push(s),
    });
    assert.equal(res.files.length, 3);

    const llmsTxt = await fs.readFile(path.join(tmpDir, 'llms.txt'), 'utf8');
    const robotsTxt = await fs.readFile(path.join(tmpDir, 'robots.ai.txt'), 'utf8');
    const jsonLd = await fs.readFile(path.join(tmpDir, 'schema.jsonld.json'), 'utf8');

    assert.match(llmsTxt, /^# good\.example/);
    assert.match(robotsTxt, /User-agent: GPTBot/);
    const parsedLd = JSON.parse(jsonLd);
    assert.equal(parsedLd['@context'], 'https://schema.org');
    assert.equal(parsedLd['@graph'].length, 2);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
    await mock.close();
  }
});

test('CLI outreach: skips comments, writes summary.csv and EN/RU briefs with opt-out', async () => {
  const mock = await startMockServer();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'citeready-outreach-'));
  try {
    const domainsFile = path.join(tmpDir, 'domains.txt');
    const outDir = path.join(tmpDir, 'out');
    await fs.writeFile(domainsFile, '# Flagship list\n\ngood.example\nweak.example\n# done\n', 'utf8');

    const res = await runOutreach({
      domainsFile,
      apiBase: mock.baseUrl,
      outDir,
      delayMs: 0,
      stdout: () => {},
    });
    assert.equal(res.results.length, 2);

    const csv = await fs.readFile(res.csvPath, 'utf8');
    assert.match(csv, /domain,score,grade,top_issue,report_url,status,error/);
    assert.match(csv, /good\.example,88,B\+,/);
    assert.match(csv, /weak\.example,42,F,/);

    const enBrief = await fs.readFile(path.join(res.briefsDir, 'weak.example.en.md'), 'utf8');
    const ruBrief = await fs.readFile(path.join(res.briefsDir, 'weak.example.ru.md'), 'utf8');

    assert.match(enBrief, /https:\/\/citeready\.test\/r\/weak\.example/);
    assert.match(enBrief, /CAN-SPAM & GDPR/);
    assert.match(enBrief, /unsubscribe/i);

    assert.match(ruBrief, /https:\/\/citeready\.test\/r\/weak\.example/);
    assert.match(ruBrief, /CAN-SPAM \/ GDPR/);
    assert.match(ruBrief, /отписаться/i);

    // Quick sanity check on exported builders
    assert.match(buildOutreachBriefEn(makeMockReport('a.test', 90, 'A')), /a\.test/);
    assert.match(buildOutreachBriefRu(makeMockReport('a.test', 90, 'A')), /a\.test/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
    await mock.close();
  }
});

test('action.yml has required inputs, outputs, Step Summary, and safe env bindings', async () => {
  const yml = await fs.readFile(ACTION_PATH, 'utf8');

  assert.match(yml, /using:\s*'composite'/);
  assert.match(yml, /url:\s*\n[\s\S]*?required:\s*true/);
  assert.match(yml, /min-score:/);
  assert.match(yml, /default:\s*'70'/);
  assert.match(yml, /api-key:/);
  assert.match(yml, /api-base:/);
  assert.match(yml, /https:\/\/citeready\.keenfolk1\.workers\.dev/);

  assert.match(yml, /score:/);
  assert.match(yml, /grade:/);
  assert.match(yml, /report-url:/);

  assert.match(yml, /cli\/citeready\.mjs/);
  assert.match(yml, /GITHUB_STEP_SUMMARY/);
  assert.match(yml, /GITHUB_OUTPUT/);

  // Ensure no direct ${{ inputs.* }} interpolation inside the shell run block
  const runBlock = yml.slice(yml.indexOf('run: |'));
  assert.equal(/\$\{\{\s*inputs\./.test(runBlock), false, 'run block must read inputs via env vars');
});

test('MCP server stdio JSON-RPC 2.0 roundtrip (initialize, tools/list, tools/call, errors)', async () => {
  const mock = await startMockServer();
  const child = spawn(process.execPath, [MCP_PATH], {
    env: {
      ...process.env,
      CITEREADY_API_BASE: mock.baseUrl,
      CITEREADY_API_KEY: 'cr_live_mcp_key',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const responses = [];
  let pending = '';
  const waiters = new Map();

  child.stdout.on('data', (chunk) => {
    pending += chunk.toString('utf8');
    let idx;
    while ((idx = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, idx).trim();
      pending = pending.slice(idx + 1);
      if (!line) continue;
      const parsed = JSON.parse(line);
      responses.push(parsed);
      const key = parsed.id === null ? '__null__' : parsed.id;
      const resolve = waiters.get(key);
      if (resolve) {
        waiters.delete(key);
        resolve(parsed);
      }
    }
  });

  function send(obj) {
    child.stdin.write(`${JSON.stringify(obj)}\n`);
  }

  function request(obj) {
    return new Promise((resolve, reject) => {
      const key = obj.id === null ? '__null__' : obj.id;
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for id=${key}`)), 5000);
      waiters.set(key, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      send(obj);
    });
  }

  try {
    // 1. initialize
    const initRes = await request({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
    });
    assert.equal(initRes.result.serverInfo.name, 'citeready-mcp');
    assert.ok(initRes.result.capabilities.tools);

    // 2. notification (must produce no response)
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });

    // 3. ping
    const pingRes = await request({ jsonrpc: '2.0', id: 2, method: 'ping' });
    assert.deepEqual(pingRes.result, {});

    // 4. tools/list
    const listRes = await request({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    const names = listRes.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      'citeready_generate_llms_txt',
      'citeready_get_report',
      'citeready_scan',
    ]);

    // 5. tools/call: citeready_scan
    const scanRes = await request({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'citeready_scan', arguments: { url: 'https://good.example' } },
    });
    const scanData = JSON.parse(scanRes.result.content[0].text);
    assert.equal(scanData.score, 88);
    assert.equal(scanData.grade, 'B+');

    // 6. tools/call: citeready_generate_llms_txt
    const genRes = await request({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'citeready_generate_llms_txt', arguments: { url: 'good.example', includeFull: true } },
    });
    const genData = JSON.parse(genRes.result.content[0].text);
    assert.match(genData.llmsTxt, /^# good\.example/);
    assert.match(genData.llmsFullTxt, /Full Digest/);
    assert.match(genData.robotsTxtSnippet, /GPTBot/);
    assert.ok(genData.jsonLd);

    // 7. tools/call: citeready_get_report
    const reportRes = await request({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'citeready_get_report', arguments: { domain: 'weak.example' } },
    });
    const reportData = JSON.parse(reportRes.result.content[0].text);
    assert.equal(reportData.score, 42);
    assert.equal(mock.requests.some((r) => r.headers.authorization === 'Bearer cr_live_mcp_key'), true);

    // 8. Unknown method -> -32601
    const unknownRes = await request({ jsonrpc: '2.0', id: 7, method: 'does/not/exist' });
    assert.equal(unknownRes.error.code, -32601);

    // 9. Malformed JSON -> -32700
    const parseErrPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout waiting for parse error')), 5000);
      waiters.set('__null__', (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
    });
    child.stdin.write('{not valid json\n');
    const parseErr = await parseErrPromise;
    assert.equal(parseErr.error.code, -32700);

    // Confirm no stray response was emitted for notifications/initialized
    assert.equal(responses.length, 8);
  } finally {
    child.stdin.end();
    await new Promise((resolve) => child.once('close', resolve));
    await mock.close();
  }
});
