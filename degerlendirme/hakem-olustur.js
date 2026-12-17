import {readFileSync,writeFileSync} from 'node:fs';
const data=readFileSync(new URL('./veri-seti-30.json',import.meta.url),'utf8');
writeFileSync(new URL('./hakem.html',import.meta.url),`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>KentBildir | Bağımsız değerlendirme</title>
<style>body{max-width:740px;margin:auto;padding:20px;background:#eff4f6;color:#163046;font:17px/1.5 system-ui}article,header{background:white;padding:18px;margin:12px 0;border-radius:12px}header{position:sticky;top:0;border-bottom:3px solid teal}button,select{font:inherit;padding:7px;border-radius:7px}button{background:#00675f;color:white}small{color:#345b72}</style>
<h1>KentBildir · Öncelik değerlendirmesi</h1>
<p>Her kaydı diğer hakemle konuşmadan değerlendir. Fiziksel risk, etkilenen kişi sayısı ve zaman baskısını dikkate al. Rutin (0–39) bekleyebilir. Orta (40–69) hizmeti aksatır ve yakın zamanda müdahale gerektirir. Yüksek (70–100) acil müdahale gerektirir. Giderilmiş tehlikelerle devam eden riskleri ayır.</p>
<header><strong id="say"></strong> <button id="indir">JSON indir</button> <small>Çıkmadan önce indir. Eksik dosya taslaktır.</small></header>
<main></main><script>
const rows=${data.replaceAll('<','\\u003c')};
const labels={};
function update(){say.textContent=Object.values(labels).filter(Boolean).length+' / 30'}
for(const r of rows){
 const a=document.createElement('article');
 const title=document.createElement('small');title.textContent=[r.id,r.kind,r.category].join(' · ');
 const p=document.createElement('p');p.textContent=r.description;
 const s=document.createElement('select');s.add(new Option('Öncelik seç',''));
 for(const x of ['Rutin','Orta','Yüksek'])s.add(new Option(x,x));
 s.onchange=()=>{labels[r.id]=s.value;update()};
 a.append(title,p,s);document.querySelector('main').append(a)
}
update();indir.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(labels,null,2)],{type:'application/json'}));a.download='hakem.json';a.click()}
</script></html>`);
