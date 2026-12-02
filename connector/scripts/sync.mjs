// Copies the runtime, templates and reference docs from the skill into connector/content.
// Run after changing anything in skills/xeneratorh: `npm run sync`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skill = path.join(here, '..', '..', 'skills', 'xeneratorh');
const content = path.join(here, '..', 'content');

const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  console.log('copied', path.relative(path.join(here, '..', '..'), from));
};
copy(path.join(skill, 'assets', 'xen.js'), path.join(content, 'xen.js'));
for (const f of fs.readdirSync(path.join(skill, 'assets', 'templates'))) {
  copy(path.join(skill, 'assets', 'templates', f), path.join(content, 'templates', f));
}
for (const f of ['runtime-api.md', 'design.md', 'recipes.md']) {
  copy(path.join(skill, 'references', f), path.join(content, f));
}
