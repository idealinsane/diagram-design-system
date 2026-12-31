import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { buildFontBundle } from './src/font-bundle.mjs';
import { validateConfig } from './src/config-validation.mjs';
import { rasterize } from './src/raster.mjs';
import { judgmentStatusLabels } from './src/judgment-labels.mjs';

const entries={
 free:['free.js','renderFree'],judgment:['judgment.js','renderJudgment'],topology:['topology.js','renderTopology'],
 flow:['flow.js','renderFlow'],sequence:['sequence-renderer.js','renderSequence'],hierarchy:['hierarchy.js','renderHierarchy'],
 structure:['structure.js','renderStructure'],timeline:['timeline.js','renderTimeline'],memory:['memory.js','renderMemory']
};
async function main() {
  const argv = process.argv.slice(2), mode = argv[0], judgment = mode === 'judgment';
  const [input, configuration, output, ...args] = judgment ? [argv[1], null, argv[2], ...argv.slice(3)] : argv.slice(1);
  const usage = () => {
    throw Error(
      'Usage: node cli.mjs <' +
        Object.keys(entries).join('|') +
        '> <input> [config.json] <output.excalidraw> [--svg <output.svg>] [--png <output.png>] [--layers <new-directory>]\n' +
        'judgment uses: node cli.mjs judgment <model.json> <output.excalidraw> [--svg <output.svg>] [--png <output.png>]'
    );
  };
  if (
    !Object.hasOwn(entries, mode ?? '') ||
    !input ||
    (!judgment && !configuration) ||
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
  const filenames = [input, configuration, ...targets].filter(Boolean).map((x) => resolve(x));
  if (new Set(filenames).size !== filenames.length) throw Error('Input and output paths must be different.');
  for (const path of targets) {
    if (existsSync(path)) throw Error('Refusing to overwrite ' + path);
    if (!(await stat(dirname(resolve(path)))).isDirectory())
      throw Error('Expected an existing output parent: ' + path);
  }
  const [source, config] = await Promise.all([
    readFile(input, 'utf8'),
    configuration ? readFile(configuration, 'utf8').then(JSON.parse) : Promise.resolve(null),
  ]);
  if(mode!=='judgment')validateConfig(mode,config);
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
  const labelText = mode === 'judgment' ? Object.values(judgmentStatusLabels).join(' · ') : '';
  const fonts = await buildFontBundle(source + labelText, config, mode);
  const [entry, fn] = entries[mode],
    srcDir = fileURLToPath(new URL('./src/', import.meta.url));
  const bundle = await build({
    stdin: {
      contents: `import {${fn}} from "./${entry}"; window.convertMermaid=${fn};`,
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
    await page.addStyleTag({content:Object.values(fonts).map(f=>f.css).join('\n')});
    await page.evaluate(async()=>{await Promise.all([...document.fonts].map(f=>f.load()));await document.fonts.ready;});
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(
      async ({ source, config, separate, fonts }) => {
        const embed = (source) => {
          const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
          const svg = doc.documentElement;
          if(svg.localName!=='svg')throw Error('Invalid SVG for font embedding');
          const used=new Set();
          for(const text of svg.querySelectorAll('text')){
            const name=text.getAttribute('font-family')?.split(',')[0].trim();
            const font=fonts[name];
            if(!font)throw Error('Unsupported SVG font: '+name);
            const known=new Set(font.coverage);
            for(const char of text.textContent){
              const cp=char.codePointAt(0);
              if(cp>=32&&!known.has(cp))throw Error('Unsupported font glyph U+'+cp.toString(16).toUpperCase()+': '+char);
            }
            text.setAttribute('font-family',name);
            used.add(name);
          }
          if(used.size){
            const style=doc.createElementNS('http://www.w3.org/2000/svg','style');
            style.setAttribute('data-dds-fonts','embedded');
            style.textContent=[...used].map(name=>fonts[name].css).join('\n');
            svg.prepend(style);
          }
          return new XMLSerializer().serializeToString(svg);
        };
        const result = await window.convertMermaid(source, config, { separate });
        const scene=result.scene, svg=embed(result.svg);
        const layers=Object.fromEntries(Object.entries(result.layers??{}).map(([k,v])=>[k,embed(v)]));
        return { scene, svg, layers };
      },
      { source, config, separate: Boolean(layerDir), fonts }
    );
    const images = {};
    if (pngPath) {
      images.combined = await rasterize(browser,result.svg);
      for (const [name,svg] of Object.entries(result.layers)) images[name] = await rasterize(browser,svg);
    }
    // Do not create any output until the complete render has succeeded.
    const save = (path, bytes) => writeFile(path, bytes, { flag: 'wx' });
    if (layerDir) {
      await mkdir(layerDir);
      for (const [name, svg] of Object.entries(result.layers)) {
        await save(resolve(layerDir, name + '.svg'), svg);
        if (pngPath) await save(resolve(layerDir, name + '.png'), images[name]);
      }
    }
    await save(output, result.scene);
    if (svgPath) await save(svgPath, result.svg);
    if (pngPath) await save(pngPath, images.combined);
    console.log('Created ' + targets.map((p) => basename(p)).join(', '));
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
