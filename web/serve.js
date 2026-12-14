#!/usr/bin/env node
// Servidor estático mínimo para la demo (sin dependencias).
// Sirve la raíz del proyecto para que la página pueda importar ../src/*.js.
// Uso: npm run demo   →   http://localhost:5173

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 5173;
const HOST = process.env.HOST || '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/' || pathname === '/web') {
    res.writeHead(302, { Location: '/web/' });
    return res.end();
  }
  const rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '');
  const file = join(ROOT, rel.endsWith('/') || rel === 'web' ? join(rel, 'index.html') : rel);
  // Solo se sirven archivos dentro del proyecto.
  if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
    res.writeHead(403);
    return res.end('Prohibido');
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('No encontrado');
  }
}).listen(PORT, HOST, () => {
  console.log(`ToNotes demo → http://localhost:${PORT}`);
});
