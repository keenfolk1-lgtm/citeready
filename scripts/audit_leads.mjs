#!/usr/bin/env node
/**
 * Seed / verify the public CiteReady directory using flagship public websites.
 *
 * Usage:
 *   node scripts/audit_leads.mjs
 *   CITEREADY_API_BASE=https://citeready.keenfolk1.workers.dev node scripts/audit_leads.mjs
 */

import { callScanApi, DEFAULT_API_BASE } from '../cli/citeready.mjs';

export const FLAGSHIP_DOMAINS = [
  'cloudflare.com',
  'stripe.com',
  'github.com',
  'vercel.com',
  'linear.app',
  'anthropic.com',
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const apiBase = process.env.CITEREADY_API_BASE || DEFAULT_API_BASE;
  const apiKey = process.env.CITEREADY_API_KEY || '';
  const custom = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
  const domains = custom.length > 0 ? custom : FLAGSHIP_DOMAINS;

  console.log(`Seeding/auditing ${domains.length} flagship domains via ${apiBase}\n`);
  console.log(`${'Domain'.padEnd(22)} ${'Score'.padEnd(8)} ${'Grade'.padEnd(6)} Report`);
  console.log('-'.repeat(84));

  let ok = 0;
  for (let i = 0; i < domains.length; i += 1) {
    const domain = domains[i];
    if (i > 0) await sleep(1200);
    try {
      const res = await callScanApi({ url: `https://${domain}`, apiBase, apiKey });
      ok += 1;
      console.log(
        `${res.domain.padEnd(22)} ${`${res.score}/100`.padEnd(8)} ${res.grade.padEnd(6)} ${res.reportUrl}`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.log(`${domain.padEnd(22)} ${'ERR'.padEnd(8)} ${'-'.padEnd(6)} ${message}`);
    }
  }

  console.log(`\nCompleted: ${ok}/${domains.length} scanned successfully.`);
  if (ok === 0) process.exitCode = 1;
}

main();
