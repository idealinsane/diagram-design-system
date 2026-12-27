import {readFile, writeFile} from 'node:fs/promises';
import {resolve, basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {build} from 'esbuild';

const entries={
 flow:['flow.js','renderFlow'],sequence:['sequence-renderer.js','renderSequence'],hierarchy:['hierarchy.js','renderHierarchy'],
 structure:['structure.js','renderStructure'],timeline:['timeline.js','renderTimeline'],memory:['memory.js','renderMemory']
};
async function main(){
 const [mode,input,configuration,output,flag,svgPath,...extra]=process.argv.slice(2);
 if(!Object.hasOwn(entries,mode??'')||!input||!configuration||!output||extra.length||
    (flag&&flag!=='--svg')||Boolean(flag)!==Boolean(svgPath)||!output.endsWith('.excalidraw')||
    (svgPath&&!svgPath.endsWith('.svg')))throw Error('Usage: node cli.mjs <'+Object.keys(entries).join('|')+'> <input.mmd> <config.json> <output.excalidraw> [--svg <output.svg>]');
 const filenames=[input,configuration,output,...(svgPath?[svgPath]:[])].map(x=>resolve(x));
 if(new Set(filenames).size!==filenames.length)throw Error('Input and output paths must be different.');
 const [source,config]=await Promise.all([readFile(input,'utf8'),readFile(configuration,'utf8').then(JSON.parse)]);
 if(mode==='flow'&&(!Array.isArray(config.main)||!config.main.every(k=>typeof k==='string'&&/^\w+$/.test(k))))throw Error('Config main must contain node IDs.');
 if(mode==='hierarchy'&&(!Array.isArray(config.phases)||!Array.isArray(config.main_path)||!config.hierarchy))throw Error('Config requires phases, main_path, and hierarchy.');
 const [entry,fn]=entries[mode], srcDir=fileURLToPath(new URL('./src/',import.meta.url));
 const bundle=await build({stdin:{contents:`import {${fn}} from "./${entry}"; window.convertMermaid=${fn};`,resolveDir:srcDir},bundle:true,
   write:false,format:'iife',loader:{'.woff2':'dataurl','.woff':'dataurl','.ttf':'dataurl','.css':'empty'},define:{'process.env.NODE_ENV':'"production"'}});
 const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 const executablePath=process.env.CHROME_PATH||(existsSync(macChrome)?macChrome:undefined);
 const browser=await chromium.launch({executablePath,headless:true});
 try{
  const page=await browser.newPage();
  await page.route(/^https?:\/\//,r=>r.abort());
  await page.setContent('<!doctype html><meta charset=utf-8><main><div id=c></div><div id=diagram></div><div id=grouped></div></main>');
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const result=await page.evaluate(async({source,config})=>window.convertMermaid(source,config),{source,config});
  await writeFile(output,result.scene,{flag:'wx'});
  if(svgPath)await writeFile(svgPath,result.svg,{flag:'wx'});
  console.log('Created '+basename(output)+(svgPath?' and '+basename(svgPath):''));
 }finally{await browser.close();}
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
