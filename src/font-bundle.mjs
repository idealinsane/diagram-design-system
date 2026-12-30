// Font assets are pinned by package-lock.json. Use the same glyph coverage
// before layout and in the exported SVG; don't depend on installed OS fonts.
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const root=fileURLToPath(new URL('../',import.meta.url));
const printable=Array.from({length:95},(_,i)=>String.fromCodePoint(i+32)).join('');
// Labels introduced by the renderer, not present in Mermaid or JSON.
const generated='전체 흐름 분기 · 대안 조건 · 또는 · 패딩 동시';
const ranges=value=>value.split(',').map(raw=>{
 const m=raw.trim().match(/^U\+([0-9a-f]{1,6})(?:-([0-9a-f]{1,6}))?$/i);
 if(!m)throw Error('Unsupported font unicode range: '+raw);
 return [parseInt(m[1],16),parseInt(m[2]??m[1],16)];
});
const includes=(face,cp)=>face.ranges.some(([a,b])=>a<=cp&&cp<=b);

async function sourceFonts(spec){
 const cssPath=require.resolve(spec);
 const css=await readFile(cssPath,'utf8');
 return [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(([,rule])=>{
  const file=rule.match(/src:\s*url\(([^)]+\.woff2)\)/)?.[1];
  const chars=rule.match(/unicode-range:\s*([^;]+);/)?.[1];
  if(!file||!chars)throw Error('Missing font data in '+spec);
  return {file:resolve(dirname(cssPath),file),ranges:ranges(chars)};
 });
}
const comicPath=resolve(root,'node_modules/@excalidraw/excalidraw/dist/prod/fonts/ComicShanns');
const comicFonts=[
 ['279a7b317d12eb88de06167bd672b4b4','U+20-7e,U+a1-a6,U+a8,U+ab-ac,U+af-b1,U+b4,U+b8,U+bb-bc,U+bf-cf,U+d1-d7,U+d9-de,U+e0-ef,U+f1-f7,U+f9-ff,U+131,U+152-153,U+2c6,U+2da,U+2dc,U+2013-2014,U+2018-201a,U+201c-201d,U+2020-2022,U+2026,U+2039-203a,U+2044,U+20ac,U+2191,U+2193,U+2212'],
 ['fcb0fc02dcbee4c9846b3e2508668039','U+100-10f,U+112-125,U+128-130,U+134-137,U+139-13c,U+141-148,U+14c-151,U+154-161,U+164-165,U+168-17f,U+1bf,U+1f7,U+218-21b,U+237,U+1e80-1e85,U+1ef2-1ef3,U+a75b'],
 ['dc6a8806fa96795d7b3be5026f989a17','U+2c7,U+2d8-2d9,U+2db,U+2dd,U+315,U+2190,U+2192,U+2200,U+2203-2204,U+2264-2265,U+f6c3'],
 ['6e066e8de2ac57ea9283adb9c24d7f0c','U+3bb'],
].map(([id,chars])=>({file:resolve(comicPath,'ComicShanns-Regular-'+id+'.woff2'),ranges:ranges(chars)}));

export async function buildFontBundle(source,config,mode){
 const [nunito,korean]=await Promise.all([sourceFonts('@fontsource/nunito/500.css'),sourceFonts('@fontsource/noto-sans-kr/400.css')]);
 const characters=[...new Set(Array.from(printable+generated+source+JSON.stringify(config),c=>c.codePointAt(0)))].filter(cp=>cp>=32).sort((a,b)=>a-b);
 const families={'Nunito':[...nunito,...korean]};
 if(['structure','timeline','memory'].includes(mode))families['Comic Shanns']=[...comicFonts,...nunito,...korean];
 const result={};
 const cache=new Map();
 for(const [family,faces] of Object.entries(families)){
  const chosen=new Map(),coverage=[];
  for(const cp of characters){
   const face=faces.find(f=>includes(f,cp));
   if(!face)continue; // An actual visible unsupported glyph is rejected on export.
   if(!chosen.has(face.file))chosen.set(face.file,[]);
   chosen.get(face.file).push(cp);coverage.push(cp);
  }
  const rules=[];
  for(const [file,cps] of chosen){
   if(!cache.has(file))cache.set(file,(await readFile(file)).toString('base64'));
   const range=cps.map(cp=>'U+'+cp.toString(16)).join(',');
   rules.push('@font-face{font-family:"'+family+'";font-style:normal;font-weight:400;font-display:block;src:url(data:font/woff2;base64,'+cache.get(file)+') format("woff2");unicode-range:'+range+';}');
  }
  if(!rules.length)throw Error('No local font assets for '+family);
  result[family]={css:rules.join('\n'),coverage};
 }
 return result;
}
