import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from '@wordpress/block-serialization-default-parser';
import { documents } from './fixtures.js';

export function references(content) {
  const stack = parse(content);
  const found = new Set();
  while (stack.length) {
    const block = stack.pop();
    if (block.blockName === 'core/block' && Number.isSafeInteger(block.attrs.ref) && block.attrs.ref > 0) {
      found.add(block.attrs.ref);
    }
    for (const child of block.innerBlocks) stack.push(child);
  }
  return [...found].sort((a, b) => a - b);
}

const files = new Map([
  ['/', ['../demo/index.html', 'text/html']],
  ['/assets/fonts/dm-sans.woff2', ['../pattern-ledger/assets/fonts/dm-sans.woff2', 'font/woff2']],
  ['/assets/fonts/instrument-serif.woff2', ['../pattern-ledger/assets/fonts/instrument-serif.woff2', 'font/woff2']],
  ['/assets/main.js', ['../pattern-ledger/assets/main.js', 'text/javascript']],
  ['/assets/scan.js', ['../pattern-ledger/assets/scan.js', 'text/javascript']],
  ['/assets/graph.js', ['../pattern-ledger/assets/graph.js', 'text/javascript']],
  ['/assets/style.css', ['../pattern-ledger/assets/style.css', 'text/css']]
]);

export function createServer() {
  const cache = new Map();
  return http.createServer(async (req, res) => {
    if (!URL.canParse(req.url, 'http://localhost')) {
      res.writeHead(400).end('Invalid request URL.');
      return;
    }
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' }).end('Read-only endpoint.');
      return;
    }
    if (url.pathname === '/api/documents') {
      const cursor = url.searchParams.get('after') ?? '0';
      if (!/^\d{1,12}$/.test(cursor)) {
        res.writeHead(400).end('Invalid cursor.');
        return;
      }
      const remaining = documents.filter((row) => row.id > Number(cursor));
      let reused = 0;
      const rows = remaining.slice(0, 5).map(({ content, ...row }) => {
        if (cache.has(content)) reused++;
        else cache.set(content, references(content));
        return { ...row, refs: cache.get(content) };
      });
      const next = remaining.length > rows.length ? rows.at(-1).id : null;
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ rows, next, skipped: 0, reused }));
      return;
    }
    const file = files.get(url.pathname);
    if (!file) {
      res.writeHead(404).end('Page not found.');
      return;
    }
    try {
      const body = await readFile(new URL(file[0], import.meta.url));
      res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' }).end(body);
    } catch {
      res.writeHead(500).end('The demo installation is incomplete.');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4311);
  createServer().listen(port, '127.0.0.1', () => console.log(`Pattern Usage: http://127.0.0.1:${port}`));
}
