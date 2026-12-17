export const bands=['Rutin','Orta','Yüksek'];
export function band(score){
  if(!Number.isInteger(score)||score<0||score>100) throw Error('Geçersiz puan');
  return score<40?bands[0]:score<70?bands[1]:bands[2];
}
export function ratio(n,d){
  return n+'/'+d+' ('+(d?'%'+(100*n/d).toFixed(2).replace('.',','):'tanımsız')+')';
}
export function matrix(rows,method){
  const m=bands.map(()=>[0,0,0]);
  for(const row of rows){
    const p=row[method];
    if(p?.source!==(method==='llm'?'LLM':'Yerel kural')) continue;
    m[bands.indexOf(row.truth)][bands.indexOf(band(p.score))]++;
  }
  return m;
}
const sum=a=>a.reduce((x,y)=>x+y,0);
export function table(title,m){
  const lines=['## '+title+' (n = '+sum(m.flat())+')','',
    '| Gerçek / Tahmin | Rutin | Orta | Yüksek |','|---|---:|---:|---:|'];
  m.forEach((row,i)=>lines.push('| '+bands[i]+' | '+row.map(n=>ratio(n,sum(row))).join(' | ')+' |'));
  lines.push('','- High recall = '+ratio(m[2][2],sum(m[2])),
    '- High precision = '+ratio(m[2][2],sum(m.map(r=>r[2]))),'');
  return lines.join('\n');
}
