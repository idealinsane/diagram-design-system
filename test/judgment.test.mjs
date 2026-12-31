import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const example=fileURLToPath(new URL('../examples/judgment.json',import.meta.url));

test('judgment renders evidence-to-answer path and a rejected alternative',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-judgment-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const out=join(dir,'diagram.excalidraw'),svg=join(dir,'diagram.svg');
 execFileSync(process.execPath,[cli,'judgment',example,out,'--svg',svg]);
 const elements=JSON.parse(readFileSync(out,'utf8')).elements;
 const texts=elements.filter(e=>e.type==='text').map(e=>e.text);
 for(const label of ['확인된 기록','결합한 정보','대표 답','기각 · 다른 설명'])assert.ok(texts.includes(label),label);
 assert.equal(elements.find(e=>e.id==='answer').strokeColor,'#1864ab');
 assert.equal(elements.filter(e=>e.type==='arrow').length,3);
 assert.doesNotMatch(readFileSync(svg,'utf8'),/<script|onload=/i);
});

test('judgment rejects a model whose final step is not answer',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-judgment-invalid-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const bad=JSON.parse(readFileSync(example,'utf8'));
 bad.steps.at(-1).role='inference';
 const input=join(dir,'bad.json'),out=join(dir,'bad.excalidraw');
 writeFileSync(input,JSON.stringify(bad));
 const r=spawnSync(process.execPath,[cli,'judgment',input,out],{encoding:'utf8'});
 assert.notEqual(r.status,0);
 assert.match(r.stderr,/마지막 step이 대표 답/);
});
