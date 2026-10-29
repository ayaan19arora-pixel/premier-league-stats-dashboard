// Small local web server for the dashboard.
// It only serves the files the page needs, so .env, data/raw and scripts stay private.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 3000;

// URL prefix -> folder on disk. Anything not listed here gets a 404.
const folders = {
  '/dist/': 'dist',
  '/js/': 'js',
  '/assets/': 'assets',
  '/data/clean/': 'data/clean',
  '/data/computed/': 'data/computed',
  '/vendor/apexcharts/': 'node_modules/apexcharts/dist',
  '/vendor/chartjs/': 'node_modules/chart.js/dist',
  '/vendor/motion/': 'node_modules/motion/dist',
  '/vendor/lucide/': 'node_modules/lucide/dist/umd',
};

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function resolvePath(urlPath) {
  if (urlPath === '/') return 'index.html';
  // Pages are .html files at the top level, e.g. /teams.html
  if (/^\/[\w-]+\.html$/.test(urlPath)) return urlPath.slice(1);
  for (const [prefix, folder] of Object.entries(folders)) {
    if (urlPath.startsWith(prefix)) {
      const rest = normalize(urlPath.slice(prefix.length));
      if (rest.startsWith('..') || rest.includes(`..${sep}`)) return null;
      return join(folder, rest);
    }
  }
  return null;
}

createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = resolvePath(urlPath);
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(join(root, file));
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => {
  console.log(`Dashboard running at http://localhost:${port}`);
});
