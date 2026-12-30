import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { build } from 'esbuild';

const entries={
 free:['free.js','renderFree'],topology:['topology.js','renderTopology'],
 flow:['flow.js','renderFlow'],sequence:['sequence-renderer.js','renderSequence'],hierarchy:['hierarchy.js','renderHierarchy'],
 structure:['structure.js','renderStructure'],timeline:['timeline.js','renderTimeline'],memory:['memory.js','renderMemory']
};
async function main() {
  const [mode, input, configuration, output, ...args] = process.argv.slice(2);
  const usage = () => {
    throw Error(
      'Usage: node cli.mjs <' +
        Object.keys(entries).join('|') +
        '> <input.mmd> <config.json> <output.excalidraw> [--svg <output.svg>] [--png <output.png>] [--layers <new-directory>]'
    );
  };
  if (
    !Object.hasOwn(entries, mode ?? '') ||
    !input ||
    !configuration ||
    !output?.endsWith('.excalidraw') ||
    args.length % 2
  )
    usage();
  const flags = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i],
      value = args[i + 1];
    if (!['--svg', '--png', '--layers'].includes(key) || flags.has(key) || !value || value.startsWith('--'))
      usage();
    flags.set(key, value);
  }
  const svgPath = flags.get('--svg'),
    pngPath = flags.get('--png'),
    layerDir = flags.get('--layers');
  if (
    (svgPath && !svgPath.endsWith('.svg')) ||
    (pngPath && !pngPath.endsWith('.png')) ||
    (layerDir && (mode !== 'topology' || !svgPath))
  )
    usage();
  const targets = [output, svgPath, pngPath, layerDir].filter(Boolean);
  const filenames = [input, configuration, ...targets].map((x) => resolve(x));
  if (new Set(filenames).size !== filenames.length) throw Error('Input and output paths must be different.');
  for (const path of targets) {
    if (existsSync(path)) throw Error('Refusing to overwrite ' + path);
    if (!(await stat(dirname(resolve(path)))).isDirectory())
      throw Error('Expected an existing output parent: ' + path);
  }
  const [source, config] = await Promise.all([
    readFile(input, 'utf8'),
    readFile(configuration, 'utf8').then(JSON.parse),
  ]);
  if (
    mode === 'flow' &&
    (!Array.isArray(config.main) || !config.main.every((k) => typeof k === 'string' && /^\w+$/.test(k)))
  )
    throw Error('Config main must contain node IDs.');
  if (
    mode === 'hierarchy' &&
    (!Array.isArray(config.phases) || !Array.isArray(config.main_path) || !config.hierarchy)
  )
    throw Error('Config requires phases, main_path, and hierarchy.');
  const [entry, fn] = entries[mode],
    srcDir = fileURLToPath(new URL('./src/', import.meta.url));
  const bundle = await build({
    stdin: {
      contents: `import {${fn}} from "./${entry}"; import {rasterize} from './raster.mjs'; window.convertMermaid=${fn};window.rasterize=rasterize;`,
      resolveDir: srcDir,
    },
    bundle: true,
    write: false,
    format: 'iife',
    loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl', '.css': 'empty' },
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const executablePath = process.env.CHROME_PATH || (existsSync(macChrome) ? macChrome : undefined);
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    await page.route(/^https?:\/\//, (r) => r.abort());
    await page.setContent(
      '<!doctype html><meta charset=utf-8><main><div id=c></div><div id=diagram></div><div id=grouped></div></main>'
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(
      async ({ source, config, separate, png }) => {
        const { scene, svg, layers = {} } = await window.convertMermaid(source, config, { separate });
        const images = {};
        if (png) {
          images.combined = await window.rasterize(svg);
          for (const [name, text] of Object.entries(layers)) images[name] = await window.rasterize(text);
        }
        return { scene, svg, layers, images };
      },
      { source, config, separate: Boolean(layerDir), png: Boolean(pngPath) }
    );
    // Do not create any output until the complete render has succeeded.
    const save = (path, bytes) => writeFile(path, bytes, { flag: 'wx' });
    if (layerDir) {
      await mkdir(layerDir);
      for (const [name, svg] of Object.entries(result.layers)) {
        await save(resolve(layerDir, name + '.svg'), svg);
        if (pngPath) await save(resolve(layerDir, name + '.png'), Buffer.from(result.images[name], 'base64'));
      }
    }
    await save(output, result.scene);
    if (svgPath) await save(svgPath, result.svg);
    if (pngPath) await save(pngPath, Buffer.from(result.images.combined, 'base64'));
    console.log('Created ' + targets.map((p) => basename(p)).join(', '));
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
