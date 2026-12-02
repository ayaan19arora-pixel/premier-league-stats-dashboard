// Builds dist-static/: the whole dashboard as a plain folder that opens from file://
// (double-click index.html) and also works on GitHub Pages under a sub-path.
// Run with `npm run build:static` (it builds the CSS first). Plain Node only.
//
// - Copies the 8 pages and only the js/, vendor/ and assets/ files they reference.
// - Bundles the JSON the UI uses into data/*.js files that fill window.DATA, because
//   fetch() of local files is blocked on file://. js/data.js (window.getJson) reads from it.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'dist-static');

const PAGES = ['index', 'standings', 'teams', 'players', 'matches', 'head-to-head', 'stats', 'seasons'];
// Pages that read per-match player files. Only these get the three heavy data scripts.
const PLAYER_MATCH_PAGES = ['players', 'matches', 'head-to-head'];

// Same mapping as scripts/serve.js (URL prefix -> folder in node_modules).
const VENDOR = {
  'vendor/apexcharts/': 'node_modules/apexcharts/dist/',
  'vendor/chartjs/': 'node_modules/chart.js/dist/',
  'vendor/motion/': 'node_modules/motion/dist/',
  'vendor/lucide/': 'node_modules/lucide/dist/umd/',
};

const files = []; // { path, bytes } for the summary
function write(rel, content) {
  const dest = join(out, rel);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, content);
  files.push({ path: rel, bytes: Buffer.byteLength(content) });
}
function copy(rel, from) {
  if (!existsSync(from)) throw new Error(`Missing file for ${rel}: ${from}`);
  const dest = join(out, rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(from, dest);
  files.push({ path: rel, bytes: statSync(dest).size });
}
function sourceFor(rel) {
  for (const [prefix, folder] of Object.entries(VENDOR)) {
    if (rel.startsWith(prefix)) return join(root, folder, rel.slice(prefix.length));
  }
  return join(root, rel);
}

if (!existsSync(join(root, 'dist/output.css'))) throw new Error('dist/output.css is missing. Run `npm run build` first.');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// ---- Which JSON files does the UI use? Scan the page scripts (not the gallery). ----
const usedJs = new Set();
const pageHtml = {};
const copied = new Set();
for (const page of PAGES) {
  let html = readFileSync(join(root, `${page}.html`), 'utf8');
  if (/(?:src|href)="\/(?!\/)/.test(html)) throw new Error(`${page}.html still has a root-absolute path`);
  for (const m of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
    const ref = m[1];
    if (/^([a-z]+:|\/\/)/i.test(ref) || ref.endsWith('.html')) continue;
    if (ref.startsWith('js/')) usedJs.add(ref);
    if (!copied.has(ref)) { copied.add(ref); copy(ref, sourceFor(ref)); }
  }
  pageHtml[page] = html;
}

const jsonKeys = new Set();
for (const js of usedJs) {
  const src = readFileSync(join(root, js), 'utf8');
  for (const m of src.matchAll(/data\/(?:clean|computed)\/[A-Za-z0-9_]+\.json/g)) jsonKeys.add(m[0]);
}
// player_matches_<season>.json is built from a template string in the scripts.
const matchFiles = readdirSync(join(root, 'data/clean')).filter((f) => /^player_matches_\d{4}\.json$/.test(f)).sort();
const heavy = new Map(); // season -> json path
for (const f of matchFiles) {
  jsonKeys.delete(`data/clean/${f}`);
  heavy.set(f.match(/\d{4}/)[0], `data/clean/${f}`);
}

const load = (key) => JSON.stringify(JSON.parse(readFileSync(join(root, key), 'utf8'))); // minified
const header = 'window.DATA=window.DATA||{};\n';

const core = [...jsonKeys].sort();
write('data/data.js', header + core.map((k) => `window.DATA[${JSON.stringify(k)}]=${load(k)};\n`).join(''));
const heavyTags = [];
for (const [season, key] of heavy) {
  const rel = `data/data-player-matches-${season}.js`;
  write(rel, header + `window.DATA[${JSON.stringify(key)}]=${load(key)};\n`);
  heavyTags.push(`<script src="${rel}" defer></script>`);
}

// ---- Pages: inject the data scripts before js/data.js (defer keeps document order) ----
for (const page of PAGES) {
  const tags = ['<script src="data/data.js" defer></script>'];
  if (PLAYER_MATCH_PAGES.includes(page)) tags.push(...heavyTags);
  const marker = '<script src="js/data.js" defer></script>';
  if (!pageHtml[page].includes(marker)) throw new Error(`${page}.html does not load js/data.js`);
  write(`${page}.html`, pageHtml[page].replace(marker, `${tags.join('\n  ')}\n  ${marker}`));
}

// ---- Summary ----
const kb = (n) => (n / 1024 >= 1024 ? `${(n / 1048576).toFixed(2)} MB` : `${(n / 1024).toFixed(0)} KB`);
const total = files.reduce((a, f) => a + f.bytes, 0);
console.log(`\ndist-static/: ${files.length} files, ${kb(total)}`);
for (const f of files.filter((x) => x.path.startsWith('data/'))) console.log(`  ${f.path.padEnd(36)} ${kb(f.bytes)}`);
console.log(`  core data: ${core.length} JSON files (${core.map((k) => k.split('/').pop().replace('.json', '')).join(', ')})`);
console.log('Open dist-static/index.html in a browser.');
