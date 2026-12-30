import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {buildFontBundle} from '../src/font-bundle.mjs';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const fixture='flowchart TB\nA["Review 신청"]\nB["결과 확인"]\nA -->|승인| B';
const config={spacing:'compact',positions:{A:[0,0],B:[0,1]}};

test('font bundle pins the actual Korean and Latin glyphs and keeps font families separate',async()=>{
 const first=await buildFontBundle(fixture,config,'structure');
 const second=await buildFontBundle(fixture,config,'structure');
 assert.deepEqual(first,second);
 for(const family of ['Nunito','Comic Shanns']){
  assert.match(first[family].css,/data:font\/woff2;base64,/);
  assert.ok(first[family].coverage.includes('신'.codePointAt(0)));
  assert.ok(first[family].coverage.includes('R'.codePointAt(0)));
  assert.ok(!first[family].coverage.includes(0x1f642));
 }
});

test('embedded font SVG rasterizes identically in a fresh offline page',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-pinned-fonts-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=n=>join(dir,n);
 writeFileSync(p('input.mmd'),fixture);
 writeFileSync(p('config.json'),JSON.stringify(config));
 execFileSync(process.execPath,[cli,'free',p('input.mmd'),p('config.json'),p('output.excalidraw'),'--svg',p('output.svg'),'--png',p('output.png')],{stdio:'pipe'});
 const svg=readFileSync(p('output.svg'),'utf8');
 const scene=JSON.parse(readFileSync(p('output.excalidraw'),'utf8'));
 assert.match(svg,/data-dds-fonts="embedded"/);
 assert.match(svg,/data:font\/woff2;base64,/);
 assert.match(svg,/font-family="Nunito"/);
 const labels=scene.elements.filter(e=>e.type==='text').sort((a,b)=>a.text.localeCompare(b.text));
 assert.deepEqual(labels.map(x=>x.text).sort(),['Review 신청','결과 확인','승인'].sort());
 assert.ok(labels.every(x=>x.fontFamily===6));
 // Report comparable geometry for the same real asset on Mac and Linux.
 console.log('DDS_FONT_METRICS '+JSON.stringify(labels.map(e=>({text:e.text,x:e.x,y:e.y,width:e.width,height:e.height,fontSize:e.fontSize}))));
 const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(existsSync(macChrome)?macChrome:undefined)});
 t.after(()=>browser.close());
 const root=svg.match(/^<svg\b[^>]*>/)[0];
 const size={width:Math.round(Number(root.match(/\bwidth="([0-9.]+)"/)[1])),height:Math.round(Number(root.match(/\bheight="([0-9.]+)"/)[1]))};
 const page=await browser.newPage({deviceScaleFactor:3,viewport:size});
 // Independently load the SVG document from its exact bytes, with no external requests.
 const url='https://offline.example/diagram.svg';
 await page.route('**/*',route=>route.request().url()===url
   ?route.fulfill({contentType:'image/svg+xml',body:svg}):route.abort());
 await page.goto(url);
 await page.evaluate(async()=>{
  await document.fonts.ready;
  const fonts=[...document.fonts];
  if(!fonts.length)throw Error('No SVG font faces loaded');
  await Promise.all(fonts.map(face=>face.load()));

 });
 const png=await page.screenshot({omitBackground:true,scale:'device'});
 const sha=b=>createHash('sha256').update(b).digest('hex');
 assert.equal(sha(png),sha(readFileSync(p('output.png'))));
});

test('data structure export embeds both the monospaced and Korean title fonts',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-pinned-mono-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=n=>join(dir,n);
 writeFileSync(p('input.mmd'),'classDiagram\nclass Job {\nuint32_t id\n}');
 writeFileSync(p('config.json'),JSON.stringify({title:'구조 확인'}));
 execFileSync(process.execPath,[cli,'structure',p('input.mmd'),p('config.json'),p('output.excalidraw'),'--svg',p('output.svg'),'--png',p('output.png')],{stdio:'pipe'});
 const svg=readFileSync(p('output.svg'),'utf8');
 assert.match(svg,/font-family="Comic Shanns"/);
 assert.match(svg,/font-family="Nunito"/);
 assert.match(svg,/@font-face\{font-family:"Comic Shanns"/);
 assert.match(svg,/@font-face\{font-family:"Nunito"/);
 const es=JSON.parse(readFileSync(p('output.excalidraw'),'utf8')).elements;
 assert.ok(es.some(e=>e.type==='text'&&e.text==='uint32_t id'&&e.fontFamily===8));
 assert.ok(es.some(e=>e.type==='text'&&e.text==='구조 확인'&&e.fontFamily===6));
});
