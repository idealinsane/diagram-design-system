import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (name) => readFileSync(join(root, name), 'utf8');
const index = 'references/design-rules.md';
// Preserve the documented rule composition for every supported mode.
const modes = {
  flow: [1, 2, 3, 8], hierarchy: [1, 2, 3], sequence: [3, 4],
  topology: [1, 3, 4, 8], structure: [5, 6], timeline: [6, 7, 8],
  judgment: [1, 2, 3, 8], free: [1, 3, 8], memory: [5, 6, 7],
};

test('rule index selects one mode document and all required feature documents', () => {
  const text = read(index);
  const rows = [...text.matchAll(/^\|[^|]+\| \[(\w+)\]\(modes\/(\w+)\.md\) \|([^|]+)\|$/gm)];
  assert.deepEqual(rows.map((row) => row[1]).sort(), Object.keys(modes).sort());
  assert.deepEqual(readdirSync(join(root, 'references/modes')).sort(), Object.keys(modes).map((mode) => mode + '.md').sort());
  assert.match(read('references/common.md'), /^# L1 /);
  assert(!/^### (F[1-8]|flow|hierarchy|sequence|topology|structure|timeline|memory|free)\b/m.test(text));
  const features = new Map();
  for (const [, mode, path, refs] of rows) {
    assert.equal(mode, path);
    assert.match(read('references/modes/' + mode + '.md'), new RegExp('^# ' + mode + '\\n'));
    const links = [...refs.matchAll(/\[F([1-8])\]\((features\/[\w-]+\.md)\)/g)];
    assert.deepEqual(links.map((link) => Number(link[1])), modes[mode]);
    for (const [, id, file] of links) {
      assert.match(read('references/' + file), new RegExp('^# F' + id + ' '));
      if (features.has(id)) assert.equal(features.get(id), file);
      features.set(id, file);
    }
  }
  assert.equal(features.size, 8);
  assert.deepEqual(readdirSync(join(root, 'references/features')).sort(), [...features.values()].map((file) => file.split('/').pop()).sort());
});

test('README, skill entry points and rule documents have valid relative links', () => {
  const docs = [
    'README.md', 'SKILL.md', 'skills/draw/SKILL.md', index, 'references/common.md',
    ...['features', 'modes'].flatMap((dir) => readdirSync(join(root, 'references', dir)).map((file) => 'references/' + dir + '/' + file)),
  ];
  const slug = (heading) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-');
  for (const name of docs) {
    const prose = read(name).replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '');
    for (const [, link] of prose.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^[a-z]+:\/\//i.test(link)) continue;
      const [path, anchor] = link.split('#');
      const target = path ? resolve(root, dirname(name), path) : join(root, name);
      assert(existsSync(target), name + ' -> ' + link);
      if (anchor) {
        const headings = [...readFileSync(target, 'utf8').matchAll(/^#{1,6} (.+)$/gm)].map((heading) => slug(heading[1]));
        assert(headings.includes(decodeURIComponent(anchor)), name + ' -> ' + link);
      }
    }
  }
});
