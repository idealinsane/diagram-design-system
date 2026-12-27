import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
function render(source,config){
 const dir=mkdtempSync(join(tmpdir(),'dds-sequence-'));
 const path=ext=>join(dir,'diagram.'+ext);
 try{
  writeFileSync(path('mmd'),source);
  writeFileSync(path('json'),JSON.stringify(config));
  execFileSync(process.execPath,[cli,'sequence',path('mmd'),path('json'),path('excalidraw'),'--svg',path('svg')]);
  const {elements}=JSON.parse(readFileSync(path('excalidraw'),'utf8'));
  return {elements,svg:readFileSync(path('svg'),'utf8')};
 }finally{rmSync(dir,{recursive:true,force:true});}
}

test('both directions across one, two and three gaps keep labels between lifelines',()=>{
 const ids=['A','B','C','D'];
 const messages=ids.slice(1).flatMap(to=>[
  {from:'A',to,text:'to '+to,role:'request'},
  {from:to,to:'A',text:'from '+to,role:'response'}
 ]);
 const source=['sequenceDiagram',...ids.map(id=>`participant ${id} as ${id}`),
  ...messages.map(m=>`${m.from}${m.role==='request'?'->>':'-->>'}${m.to}: ${m.text}`)].join('\n');
 const {elements,svg}=render(source,messages);
 const lines=elements.filter(e=>e.id.startsWith('lifeline-')).map(e=>e.x);
 assert.equal(lines.length,4);
 for(const [i,m] of messages.entries()){
  const label=elements.find(e=>e.containerId==='message-'+i);
  assert.equal(label.text,m.text);
  assert.ok(svg.includes(m.text));
  for(const x of lines)assert.ok(x<label.x-8||x>label.x+label.width+8);
 }
});
