import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifests = ['.claude-plugin/plugin.json', '.codex-plugin/plugin.json'];
const catalogs = ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json'];
const entry = 'skills/draw/SKILL.md';
const script = 'scripts/sync-plugins.mjs';
const read = (name, dir = root) => readFileSync(join(dir, name), 'utf8');
const json = (name, dir) => JSON.parse(read(name, dir));
const sync = (dir, arg) => execFileSync(process.execPath, [join(dir, script), arg], { stdio: 'pipe' });

test('both private marketplaces install the same root with one identity and version', () => {
  sync(root, '--check');
  const [claude, codex] = manifests.map((name) => json(name));
  const [a, b] = catalogs.map((name) => json(name));
  assert.equal(claude.name, json('package.json').name);
  assert.equal(codex.skills, './skills/');
  assert.equal(claude.skills, undefined); // Default skills/ discovery, not a second scan of SKILL.md.
  for (const market of [a, b]) {
    assert.equal(market.name, 'idealinsane-diagrams');
    assert.equal(market.plugins.length, 1);
    assert.equal(market.plugins[0].name, claude.name);
    assert.equal(market.plugins[0].version, undefined);
  }
  assert.equal(a.plugins[0].source, '.');
  assert.deepEqual(b.plugins[0].source, { source: 'local', path: './' });
  assert.equal(b.plugins[0].policy.installation, 'AVAILABLE');
});

test('draw resolves one shared skill, design reference and converter inside the plugin', () => {
  assert.deepEqual(readdirSync(join(root, 'skills')), ['draw']);
  assert.match(read(entry), /^name: "draw"$/m);
  for (const name of ['SKILL.md', 'references/design-rules.md', 'cli.mjs']) {
    assert(read(entry).includes(`](../../${name})`));
    assert(lstatSync(join(root, name)).isFile());
  }
});

test('a release updates both manifests and the trigger, rejects version reuse and detects drift', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dds-plugins-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of [...manifests, ...catalogs, script, entry, 'SKILL.md'])
    cpSync(join(root, name), join(dir, name));
  const [major, minor, patch] = json(manifests[0]).version.split('.');
  const next = `${major}.${minor}.${BigInt(patch) + 1n}`;
  const previous = json(manifests[0]).version;
  for (const arg of [previous, '0.0.0', 'v1', '01.2.3']) assert.throws(() => sync(dir, arg));
  writeFileSync(join(dir, 'SKILL.md'), read('SKILL.md', dir).replace(/^description: .+$/m, 'description: "Updated trigger"'));
  assert.throws(() => sync(dir, '--check'));
  sync(dir, next);
  assert.match(read(entry, dir), /^description: "Updated trigger"$/m);
  for (const name of manifests) assert.equal(json(name, dir).version, next);
  sync(dir, '--check');
  cpSync(join(root, manifests[1]), join(dir, manifests[1]));
  assert.throws(() => sync(dir, '--check'));
});
