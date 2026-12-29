// No package install required. Use the shared skill and Claude manifest as sources.
import { readFileSync, writeFileSync } from 'node:fs';

const file = (name) => new URL(`../${name}`, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8');
const [version, ...rest] = process.argv.slice(2);
const check = version === '--check';
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const primary = '.claude-plugin/plugin.json';
const secondary = '.codex-plugin/plugin.json';
const market = '.claude-plugin/marketplace.json';
const entry = 'skills/draw/SKILL.md';
const claude = JSON.parse(read(primary));
const codex = JSON.parse(read(secondary));
const catalog = JSON.parse(read(market));
const next = check ? claude.version : version;
if (rest.length || !stable.test(next)) throw Error('Usage: node scripts/sync-plugins.mjs --check | X.Y.Z');
if (!check) {
  const parts = next.split('.');
  for (const { version: previous } of [claude, codex]) {
    if (!stable.test(previous)) throw Error(`Invalid current version: ${previous}`);
    const fields = previous.split('.');
    const changed = parts.findIndex((v, i) => v !== fields[i]);
    if (changed < 0 || BigInt(parts[changed]) < BigInt(fields[changed]))
      throw Error(`Version ${next} must be newer than ${previous}`);
  }
}
claude.version = next;
for (const key of ['name', 'version', 'description', 'author', 'repository', 'keywords']) codex[key] = claude[key];
codex.interface.displayName = claude.displayName;
codex.interface.longDescription = claude.description;
catalog.plugins[0].description = claude.description;
const description = (name) => {
  const line = read(name).split('\n---\n')[0].match(/^description: ".+"$/m)?.[0];
  if (!line) throw Error(`Missing skill description in ${name}`);
  return line;
};
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const generated = new Map([
  [primary, json(claude)], [secondary, json(codex)], [market, json(catalog)],
  [entry, read(entry).replace(description(entry), () => description('SKILL.md'))],
]);
for (const [name, content] of generated) {
  if (read(name) === content) continue;
  if (check) throw Error(`Plugin metadata out of sync: ${name}`);
  writeFileSync(file(name), content);
}
console.log(`${claude.name} ${next}: Claude Code + Codex ${check ? 'verified' : 'updated'}`);
