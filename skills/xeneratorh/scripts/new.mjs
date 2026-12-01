#!/usr/bin/env node
/**
 * Start a new Xeneratorh video project from a template.
 *
 *   node new.mjs <template> <folder>
 *   node new.mjs reel my-reel          -> my-reel/index.html + my-reel/xen.js
 *   node new.mjs --list                -> show templates
 *
 * Templates: reel (9:16), explainer (16:9), logo (1:1, transparent-ready), chart (16:9 data), blank
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(here, '..', 'assets');
const tplDir = path.join(assets, 'templates');
const templates = fs.readdirSync(tplDir).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));

const [tpl, dest] = process.argv.slice(2);
if (!tpl || tpl === '--list' || !dest) {
  console.log('Usage: node new.mjs <template> <folder>\nTemplates: ' + templates.join(', '));
  process.exit(tpl === '--list' ? 0 : 1);
}
if (!templates.includes(tpl)) {
  console.error(`Unknown template "${tpl}". Available: ${templates.join(', ')}`);
  process.exit(1);
}
const out = path.resolve(dest);
fs.mkdirSync(out, { recursive: true });
const target = path.join(out, 'index.html');
if (fs.existsSync(target)) {
  console.error(`${target} already exists — pick another folder or edit it directly.`);
  process.exit(1);
}
fs.copyFileSync(path.join(tplDir, tpl + '.html'), target);
fs.copyFileSync(path.join(assets, 'xen.js'), path.join(out, 'xen.js'));
console.log(`Created ${target}\nCopied  ${path.join(out, 'xen.js')}\nPreview: open index.html in a browser.  Render: node "${path.join(here, 'render.mjs')}" "${target}"`);
