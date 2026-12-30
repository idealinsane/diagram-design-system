import test from 'node:test';
import assert from 'node:assert/strict';
import {validateConfig} from '../src/config-validation.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const modes=['flow','hierarchy','sequence','topology','free','structure','timeline','memory'];
test('unknown top-level settings rejected for all modes',()=>{
 for(const mode of modes)assert.throws(()=>validateConfig(mode,{typo:true}),new RegExp('Unknown setting: '+mode+'\\.typo'));
});
test('known nested settings are strict and valid legacy sequence arrays remain accepted',()=>{
 const message={from:'A',to:'B',text:'request',role:'request'};
 assert.doesNotThrow(()=>validateConfig('sequence',[message]));
 assert.throws(()=>validateConfig('sequence',[{...message,colour:'red'}]),/Unknown setting/);
 assert.throws(()=>validateConfig('flow',{emphasis:{nodes:{A:'green'}}}),/Invalid emphasis/);
 assert.throws(()=>validateConfig('flow',{emphasis:{node:{A:'red'}}}),/Unknown setting/);
 assert.throws(()=>validateConfig('hierarchy',{phases:[{id:'p',names:'typo'}]}),/Unknown setting/);
 assert.throws(()=>validateConfig('memory',{abi:{fields:[{name:'a',offset:0,size:1}]}}),/Unknown setting/);
 assert.throws(()=>validateConfig('structure',{arrays:{A:{type:'int',value:[1]}}}),/Unknown setting/);
});
test('CLI rejects unknown flow emphasis IDs and disconnected standard main paths without outputs',()=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-invalid-'));
 try{
  const mmd=join(dir,'case.mmd'),cfg=join(dir,'case.json'),out=join(dir,'case.excalidraw');
  writeFileSync(mmd,'flowchart LR\nA["접수"]\nB["처리"]\nC["완료"]\nA --> B\nB --> C');
  for(const [config,expected] of [
   [{main:['A','B','C'],spacing:'compact',emphasis:{nodes:{MISSING:'blue'}}},/존재하는 노드/],
   [{main:['A','C','B'],spacing:'standard'},/Main path has no directed edge/],
   [{main:['A','B','C'],spacing:'compact',emphasis:{nodes:{A:'green'}}},/Invalid emphasis/]
  ]){
   writeFileSync(cfg,JSON.stringify(config));
   assert.throws(()=>execFileSync(process.execPath,[cli,'flow',mmd,cfg,out],{stdio:'pipe'}),e=>expected.test(String(e.stderr)));
   assert.equal(existsSync(out),false);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('CLI rejects invalid hierarchy main path and surplus phase keys',()=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-invalid-hierarchy-'));
 try{
  const mmd=join(dir,'case.mmd'),cfg=join(dir,'case.json'),out=join(dir,'case.excalidraw');
  writeFileSync(mmd,'flowchart LR\nA["접수"]\nB["처리"]\nC["대안"]\nD["완료"]\nA --> B\nA --> C\nB --> D\nC --> D');
  const base={phases:[{id:'p',name:'처리',nodes:['A','B','C','D']}],main_path:['A','B','D'],hierarchy:{p:['A','B','C','D']}};
  for(const [changes,expected] of [
   [{main_path:['A','B','C','D']},/Main path has no directed edge/],
   [{hierarchy:{...base.hierarchy,extra:['A']}},/Invalid phase IDs or hierarchy keys/]
  ]){
   writeFileSync(cfg,JSON.stringify({...base,...changes}));
   assert.throws(()=>execFileSync(process.execPath,[cli,'hierarchy',mmd,cfg,out],{stdio:'pipe'}),e=>expected.test(String(e.stderr)));
   assert.equal(existsSync(out),false);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});
