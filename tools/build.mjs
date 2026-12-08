// Production build: copies the public files to dist/ and strips development-only code
// (autoplay bot, test API) marked with /*@dev*/ ... /*@enddev*/.
// Run: node tools/build.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const FILES = [
  'index.html', 'manifest.webmanifest', '_headers',
  'css/style.css',
  'js/i18n.js', 'js/music.js', 'js/audio.js', 'js/background.js', 'js/game.js',
  'assets/asas-logo.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png', 'assets/apple-touch-icon.png'
];
const DEV_BLOCK = /\/\*@dev\*\/[\s\S]*?\/\*@enddev\*\//g;
const FORBIDDEN = [/botPlay/, /__pulse/, /\bsimulate\b/, /params\.has\('bot'\)/, /autostart/, /@dev/];

await fs.rm(dist, { recursive: true, force: true });
let total = 0;
for (const f of FILES) {
  const src = path.join(root, f), dst = path.join(dist, f);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  if (f.endsWith('.js')) {
    let code = await fs.readFile(src, 'utf8');
    const blocks = (code.match(DEV_BLOCK) || []).length;
    code = code.replace(DEV_BLOCK, '');
    for (const re of FORBIDDEN) if (re.test(code)) throw new Error(`${f}: development code survived the build (${re})`);
    await fs.writeFile(dst, code);
    console.log(`${f}  (${blocks} dev block${blocks === 1 ? '' : 's'} removed)`);
  } else {
    await fs.copyFile(src, dst);
  }
  total += (await fs.stat(dst)).size;
}
console.log(`dist ready: ${FILES.length} files, ${(total / 1024).toFixed(1)} KiB`);
