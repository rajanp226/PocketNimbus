// Builds sw.js, the service worker that lets PocketNimbus work with no connection.
// Run it after changing any file the site serves:  node scripts/build-sw.mjs
// The version is a hash of every listed file, so each change makes browsers fetch the new files once.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(dir + '/' + d.name) : [dir + '/' + d.name]));
const skip = /(\.md|\.txt|LICENSE[^/]*|\.map)$/i;
const all = ['index.html', 'manifest.webmanifest', ...walk('assets'), ...walk('tools'), ...walk('vendor'), ...walk('legal')].filter((f) => !skip.test(f)).sort();

// Cached on the first visit before anything else: the page itself, its styles and scripts, fonts,
// and the Word, Excel and PowerPoint tools with the libraries they use.
const OFFICE = ['tools/_office-kit.js', 'tools/word-editor.js', 'tools/excel-editor.js', 'tools/powerpoint-editor.js', 'tools/word-to-pdf.js', 'vendor/sheetjs/', 'vendor/fflate/'];
const isCore = (f) => f === 'index.html' || f === 'manifest.webmanifest' || f.startsWith('assets/') || f.startsWith('vendor/fonts/') || OFFICE.some((o) => f === o || (o.endsWith('/') && f.startsWith(o)));
// Stored only once someone uses them, then kept from version to version: the OCR languages other than English
// (about 9 MB together) and the OCR engine for older browsers without SIMD (the SIMD one is stored with the rest).
const isLazy = (f) => (f.startsWith('vendor/tesseract/lang/') && !f.startsWith('vendor/tesseract/lang/eng.')) || f.startsWith('vendor/tesseract/tesseract-core-lstm.') || f.startsWith('vendor/libredwg/');
const lazy = all.filter(isLazy);
const core = ['./', ...all.filter((f) => isCore(f) && !isLazy(f))], rest = all.filter((f) => !isCore(f) && !isLazy(f));

const hash = crypto.createHash('sha256');
for (const f of all) { hash.update(f); hash.update(fs.readFileSync(path.join(root, f))); }
hash.update(fs.readFileSync(path.join(root, 'scripts/sw-template.js')));
const version = hash.digest('hex').slice(0, 12);

const tmpl = fs.readFileSync(path.join(root, 'scripts/sw-template.js'), 'utf8');
const out = tmpl.replace('__VERSION__', version).replace('__CORE__', JSON.stringify(core)).replace('__REST__', JSON.stringify(rest)).replace('__LAZY__', JSON.stringify(lazy));
fs.writeFileSync(path.join(root, 'sw.js'), out);
const size = (list) => list.filter((f) => f !== './').reduce((a, f) => a + fs.statSync(path.join(root, f)).size, 0);
console.log('sw.js version', version + ':', core.length, 'files first (' + (size(core) / 1048576).toFixed(1) + ' MB),', rest.length, 'more in the background (' + (size(rest) / 1048576).toFixed(1) + ' MB),', lazy.length, 'only when used (' + (size(lazy) / 1048576).toFixed(1) + ' MB)');
