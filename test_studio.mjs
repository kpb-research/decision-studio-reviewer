import assert from 'node:assert/strict';
import test from 'node:test';
import {calculate, initial, parseInput, verdict} from './model.mjs';
import {snapshot, fromFile, fromLink} from './snapshot.mjs';
import {report} from './report.mjs';

const id='a'.repeat(32);
const changed=(i,value)=>initial.map((n,j)=>i===j?value:n);
test('original baseline',()=>{const r=calculate(initial);assert.equal(r.a.net,4800);assert.equal(r.b.net,7400);});
test('73 to 74 percent crosses value boundary',()=>{
  assert.equal(calculate(changed(8,73)).advantage,-40);
  assert.equal(calculate(changed(8,74)).advantage,80);
});
test('fresh review-time control ties then reverses',()=>{
  assert.equal(calculate(changed(7,85)).advantage,0);
  assert.equal(calculate(changed(7,86)).advantage,-40);
});
test('blank is not zero',()=>{assert.throws(()=>parseInput(7,''));assert.equal(parseInput(7,'0'),0);});
test('first saved link and JSON reproduce exact bytes',async()=>{
  const v=changed(8,73), s=await snapshot(id,2,v,initial);
  assert.equal((await fromLink('#'+s.fragment)).body,s.body);
  assert.equal((await fromFile(new Blob([s.body]))).body,s.body);
  assert.notEqual((await snapshot(id,1,initial,null)).sha256,s.sha256);
});
test('tampered arithmetic and link rejected',async()=>{
  const s=await snapshot(id,2,changed(8,73),initial);
  let bad=JSON.parse(s.body);bad.payload.result.advantage=999;
  await assert.rejects(fromFile(new Blob([JSON.stringify(bad)])));
  await assert.rejects(fromLink('#'+s.fragment.slice(0,-1)+(s.fragment.endsWith('0')?'1':'0')));
});
test('printable report pins revision, verdict and digest',async()=>{
  const s=await snapshot(id,2,changed(8,74),initial), html=report(s);
  assert.ok(html.includes('Revision 2'));
  assert.ok(html.includes(verdict(s.payload.result)));
  assert.ok(html.includes(s.sha256));
  assert.ok(!/<script\b/i.test(html));
  assert.ok(html.includes("default-src 'none'"));
});
