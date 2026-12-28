import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { attachGame } from './game.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const MOUNTS = [
  ['/shared/', path.join(root, 'shared')],
  ['/vendor/three/', path.join(root, 'node_modules', 'three', 'build')],
  ['/', path.join(root, 'public')],
];

const server = http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/health') return res.end('ok');
    const [prefix, dir] = MOUNTS.find(([p]) => url.startsWith(p));
    const file = path.join(dir, url.slice(prefix.length) || 'index.html');
    if (!file.startsWith(dir + path.sep)) throw new Error('fora da pasta');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
});

const io = new Server(server, { maxHttpBufferSize: 1e4 });
attachGame(io);
server.listen(PORT, () => console.log(`LIGHT ARENA AR rodando em http://localhost:${PORT}`));
