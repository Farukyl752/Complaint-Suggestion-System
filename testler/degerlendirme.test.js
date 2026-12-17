import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {band,matrix,table,ratio} from '../degerlendirme/metrik.js';
import {validReport,departments,prioritize} from '../basvuru-kurallari.js';
const data=JSON.parse(readFileSync(new URL('../degerlendirme/veri-seti-30.json',import.meta.url)));
test('WP3: benzersiz 30 geçerli kayıt ve dengeli kategoriler',()=>{
  assert.equal(data.length,30);
  assert.equal(new Set(data.map(r=>r.id)).size,30);
  assert.ok(data.every(validReport));
  for(const c of Object.keys(departments))assert.equal(data.filter(r=>r.category===c).length,5);
});
test('WP3: sınıf sınırları',()=>{
  assert.deepEqual([0,39,40,69,70,100].map(band),['Rutin','Rutin','Orta','Orta','Yüksek','Yüksek']);
  for(const n of [-1,101,1.5])assert.throws(()=>band(n));
});
test('WP3: fallback dışlama ve farklı precision / recall paydaları',()=>{
  const rows=['Yüksek','Rutin','Orta','Yüksek'].map((truth,i)=>({truth,llm:{source:i===3?'Yerel kural':'LLM',score:85}}));
  const m=matrix(rows,'llm');
  assert.deepEqual(m,[[0,0,1],[0,0,1],[0,0,1]]);
  assert.ok(table('test',m).includes('recall = 1/1 (%100,00)'));
  assert.ok(table('test',m).includes('precision = 1/3 (%33,33)'));
  assert.ok(ratio(0,0).includes('tanımsız'));
});
test('WP1: anahtarsız ve hata yanıtlı istekler yerel kurala döner',async()=>{
  const local=await prioritize(data[0]);
  assert.equal(local.source,'Yerel kural');
  assert.deepEqual(await prioritize(data[0],'test','gpt-4o-mini',async()=>new Response('',{status:503})),local);
});
