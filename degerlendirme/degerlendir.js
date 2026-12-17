import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {application} from '../sunucu.js';
import {departments,prioritize,validReport} from '../basvuru-kurallari.js';
import {bands,band,matrix,table,ratio} from './metrik.js';
const dir=dirname(fileURLToPath(import.meta.url));
const read=f=>JSON.parse(readFileSync(join(dir,f),'utf8'));
const save=(f,x)=>writeFileSync(join(dir,f),JSON.stringify(x,null,2)+'\n');
const data=read('veri-seti-30.json');
const mode=process.argv[2]||'yerel';
const live=['canli','deneme'].includes(mode);
if(!['yerel','canli','deneme','rapor'].includes(mode)) throw Error('Mod: yerel, deneme, canli veya rapor');
if(data.length!==30||new Set(data.map(r=>r.id)).size!==30||!data.every(validReport)||
 Object.keys(departments).some(c=>data.filter(r=>r.category===c).length!==5))throw Error('Veri setini kontrol edin.');
const env=process.env;
const geminiKey=env.GEMINI_API_KEY?.trim(), key=env.OPENAI_API_KEY?.trim();
const model=geminiKey?(env.GEMINI_MODEL||'gemini-2.5-flash'):(env.OPENAI_MODEL||'gpt-4o-mini');
if(live && (Boolean(key)===Boolean(geminiKey)||Boolean(geminiKey)!==model.startsWith('gemini')||key?.startsWith('AIza')))
  throw Error('Tek sağlayıcının anahtarını ve uyumlu modeli .env içinde ayarlayın.');
const options=geminiKey?{geminiKey,model}:{key,model};
const sample=data.find(r=>r.description.startsWith('Acik rogar'))||data[0];
async function submit(config){
  const tmp=mkdtempSync(join(tmpdir(),'kent-'));
  const database=join(tmp,'test.db');
  try{
    const server=application({database,password:randomUUID(),...config});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try{
      const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/reports',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sample)});
      if(res.status!==201) throw Error('Başvuru HTTP '+res.status);
      const {code}=await res.json();
      const db=new DatabaseSync(database,{readOnly:true});
      try{
        const p=db.prepare('SELECT source, model, score, reason FROM reports WHERE code=?').get(code);
        if(!p?.reason||!p.model)throw Error('Kanıt eksik');
        return {time:new Date().toISOString(),http:201,code,...p,band:band(p.score)};
      }finally{db.close()}
    }finally{await new Promise(resolve=>server.close(resolve))}
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
function report(rows){
  const a=read('hakem1.json'),b=read('hakem2.json');
  const u=existsSync(join(dir,'uzlasma.json'))?read('uzlasma.json'):{};
  const missing={};
  for(const r of rows){
    const id=r.id;
    if(![a[id],b[id]].every(x=>bands.includes(x)))throw Error('Hakem etiketi eksik veya hatalı: '+id);
    r.truth=a[id]===b[id]?a[id]:u[id];
    if(!bands.includes(r.truth))missing[id]='';
  }
  if(Object.keys(missing).length){
    save('uyusmazliklar.json',missing);
    throw Error('Uyuşmazlıkları birlikte kararlaştırıp uzlasma.json içine yazın: '+Object.keys(missing).join(', '));
  }
  const paired=rows.filter(r=>r.llm?.source==='LLM');
  const high=rows.filter(r=>r.truth==='Yüksek');
  const lines=['# KentBildir · WP3','',
    'Satırlar hakem uzlaşısını, sütunlar tahmini gösterir. Hücreler adet / satır toplamı ve satır yüzdesidir.',
    'İlk hakem uyumu = '+ratio(rows.filter(r=>a[r.id]===b[r.id]).length,30),
    'LLM kapsamı = '+ratio(paired.length,30)+'. Yerel kurala dönüş sayısı = '+rows.filter(r=>r.llm?.source==='Yerel kural').length+'.',
    'Gerçek yükseklerde LLM kapsamı = '+ratio(high.filter(r=>r.llm?.source==='LLM').length,high.length),'',
    table('Yerel kural',matrix(rows,'local'))];
  if(paired.length){
    if(paired.length<30)lines.push('Kısmi sonuç. Aşağıdaki iki tablo yalnızca aynı geçerli örnekleri içerir.',table('Yerel kural · ortak örnekler',matrix(paired,'local')));
    lines.push(table('LLM · '+paired[0].llm.model,matrix(paired,'llm')));
  }else lines.push('Geçerli LLM tahmini olmadığı için LLM metrikleri hesaplanmadı.');
  save('sonuclar/etiketli.json',rows);
  writeFileSync(join(dir,'sonuclar/rapor.md'),lines.join('\n'));
  console.log(lines.join('\n'));
}
const out='sonuclar/tahminler.json';
if(mode==='rapor'){
  const rows=read(out);
  if(rows.length!==30||!rows.every((r,i)=>r.id===data[i].id&&JSON.stringify(data[i])===JSON.stringify(r.input)&&r.local.source==='Yerel kural'))throw Error('Tam ve güncel tahminler gerekli');
  report(rows);
}else{
  mkdirSync(join(dir,'sonuclar'),{recursive:true});
  const proof={input:sample,offline:await submit({})};
  if(proof.offline.source!=='Yerel kural')throw Error('Yerel kaynak doğrulanamadı');
  if(live)proof.online=await submit(options);
  save('sonuclar/wp1-'+mode+'.json',proof);
  console.log(proof);
  if(live&&proof.online.source!=='LLM')throw Error('Canlı deneme yerel kurala döndü. Kanıt kaydedildi, toplu istek yapılmadı.');
  if(mode!=='deneme'){
    const rows=[];
    for(const input of data){
      const local=await prioritize(input);
      const row={id:input.id,input,local,time:new Date().toISOString()};
      if(live){
        await new Promise(done=>setTimeout(done,Number(env.WP3_DELAY_MS||2000)));
        row.requestedModel=model;
        row.llm=await prioritize(input,geminiKey||key,model);
      }
      rows.push(row);
      save(live?'sonuclar/canli.json':'sonuclar/yerel.json',rows);
      console.log(row.id,local.score,row.llm?.source||'');
    }
    save(out,rows);
    if(existsSync(join(dir,'hakem1.json'))&&existsSync(join(dir,'hakem2.json')))report(rows);
  }
}
