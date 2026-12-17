import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {application} from '../sunucu.js';
import {prioritize, validReport} from '../basvuru-kurallari.js';
import {analyzeWithGemini, localPrioritize, orderComplaintList} from '../complaint_ordering.js';

const report = {
  kind: 'Şikâyet',
  category: 'Yol ve kaldırım',
  description: 'Kaldırımın ortasında açık rögar var.',
  lat: 37.0038,
  lng: 35.3176,
  region: 'Adana - Seyhan / Gazipaşa Bulvarı'
};

test('1. Kayıt, otomatik atama, yetki, durum geçişi ve takip geçmişi', async t => {
  const server = application({database: ':memory:', password: 'sample'});
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise(done => server.close(done)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/';
  const post = data => fetch(url + 'reports', {method: 'POST', body: JSON.stringify(data)});

  assert.equal((await post({...report, lat: null})).status, 400);
  const response = await post(report);
  assert.equal(response.status, 201);
  const {code, department, region} = await response.json();
  assert.equal(department, 'Fen İşleri Müdürlüğü');
  assert.equal(region, report.region);
  assert.match(code, /^KB-[A-F0-9]{20}$/);

  assert.equal((await fetch(url + 'staff')).status, 401);
  const headers = {Authorization: 'Bearer sample'};
  const [item] = await (await fetch(url + 'staff', {headers})).json();
  assert.equal(item.score, 85);
  assert.equal(item.lat, report.lat);
  assert.equal(item.region, report.region);
  assert.equal(item.source, 'Yerel kural');

  const patch = (previous, status) => fetch(url + 'staff/' + code, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({previous, status})
  });
  assert.equal((await patch('Alındı', 'Sonuçlandı')).status, 400);
  assert.equal((await patch('Alındı', 'İnceleniyor')).status, 200);
  assert.equal((await patch('Alındı', 'İnceleniyor')).status, 409);
  assert.equal((await patch('İnceleniyor', 'İşlemde')).status, 200);
  assert.equal((await patch('İşlemde', 'Sonuçlandı')).status, 200);

  const tracked = await (await fetch(url + 'track/' + code)).json();
  assert.deepEqual(tracked.events.map(e => e.status), ['Alındı', 'İnceleniyor', 'İşlemde', 'Sonuçlandı']);
  assert.equal(tracked.events.at(-1).actor, 'koordinator');
  assert.equal(tracked.status, 'Sonuçlandı');
  assert.equal(tracked.description, undefined);
  assert.equal(tracked.score, undefined);
  assert.equal((await fetch(url + 'track/unknown')).status, 404);
});

test('2. LLM puanını ve gerekçesini saklar, isteğe koordinat eklemez', async () => {
  const mock = async (url, options) => {
    const user = JSON.parse(JSON.parse(options.body).messages[1].content);
    assert.deepEqual(Object.keys(user), ['type', 'category', 'text']);
    return Response.json({choices: [{message: {content: '{"score":91,"reason":"Açık rögar düşme riski oluşturuyor."}'}}]});
  };
  const result = await prioritize(report, 'test-key', 'gpt-4o-mini', mock);
  assert.equal(result.score, 91);
  assert.equal(result.source, 'LLM');
  assert.equal(result.model, 'gpt-4o-mini');
});

test('3. Bozuk LLM yanıtında yerel puana döner', async () => {
  const result = await prioritize(report, 'test-key', 'gpt-4o-mini', async () => Response.json({choices: []}));
  assert.equal(result.source, 'Yerel kural');
});

test('4. Kategori, Adana hizmet sınırı ve konum sınırları denetlenir', () => {
  assert.ok(validReport({...report, kind: 'Öneri'}));
  for (const fields of [
    {category: 'constructor'},
    {lng: 181},
    {lat: -91},
    {lat: 41.0082, lng: 28.9784}, // İstanbul - Adana sınırı dışı
    {description: 'Kısa'}
  ]) {
    assert.ok(!validReport({...report, ...fields}));
  }
});

test('5. Türkçe olumsuzlama kontrolü (Rapor Tablo 4.2 yanlıs alarm düzeltmesi)', () => {
  const realHazard = localPrioritize({kind: 'Şikâyet', description: 'Kaldırımın ortasında açık rögar var.'});
  const negatedHazard = localPrioritize({kind: 'Şikâyet', description: 'Kaldırımda açık rögar yok, yalnızca boyası solmuş.'});
  const suggestion = localPrioritize({kind: 'Öneri', description: 'Parka gölge sağlayacak ağaçlar dikilebilir.'});

  assert.equal(realHazard.score, 85);
  assert.equal(negatedHazard.score, 50);
  assert.equal(suggestion.score, 25);
});

test('6. Gemini LLM analizi (koordinatsız payload) ve toplu sıralama', async () => {
  const geminiMock = async (url, options) => {
    const body = JSON.parse(options.body);
    const promptText = body.contents[0].parts[0].text;
    assert.ok(!promptText.includes('37.0038'));
    return Response.json({
      candidates: [{content: {parts: [{text: '{"score":94,"reason":"Yüksek düşme ve yaralanma riski."}'}]}}]
    });
  };
  const res = await analyzeWithGemini(report, 'AIzaSyTestKey', 'gemini-2.5-flash', geminiMock);
  assert.equal(res.score, 94);
  assert.equal(res.source, 'LLM');
  assert.equal(res.model, 'gemini-2.5-flash');

  const ordered = await orderComplaintList([
    {kind: 'Öneri', description: 'Parka gölge sağlayacak ağaçlar dikilebilir.'},
    {kind: 'Şikâyet', description: 'Kaldırımda açık rögar yok, yalnızca boyası solmuş.'},
    {kind: 'Şikâyet', description: 'Okul önünde kopmuş kablo ve açık rögar var!'}
  ], '');
  assert.equal(ordered[0].score, 85);
  assert.equal(ordered[1].score, 50);
  assert.equal(ordered[2].score, 25);
});

test('7. Birim izolasyonu (403), yeniden atama ve actor kaydı', async t => {
  const staffAccounts = {
    'fen-isleri': {username: 'fen_personel', token: 'fen-tok'},
    'temizlik-isleri': {username: 'temizlik_personel', token: 'temizlik-tok'}
  };
  const server = application({database: ':memory:', password: 'admin-pass', staffAccounts});
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise(done => server.close(done)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/';

  const createRes = await fetch(url + 'reports', {
    method: 'POST',
    body: JSON.stringify(report) // Fen İşleri Müdürlüğü
  });
  const {code} = await createRes.json();

  // Temizlik personeli kendi listesinde Fen İşleri kaydını görmemeli
  const temizlikList = await (await fetch(url + 'staff', {
    headers: {Authorization: 'Bearer temizlik-tok'}
  })).json();
  assert.equal(temizlikList.length, 0);

  // Temizlik personeli başka birimin kaydını güncelleyemez -> 403
  const forbiddenPatch = await fetch(url + 'staff/' + code, {
    method: 'PATCH',
    headers: {Authorization: 'Bearer temizlik-tok'},
    body: JSON.stringify({previous: 'Alındı', status: 'İnceleniyor'})
  });
  assert.equal(forbiddenPatch.status, 403);

  // Fen personeli kaydı İnceleniyor'a alır -> actor kaydedilir
  const allowedPatch = await fetch(url + 'staff/' + code, {
    method: 'PATCH',
    headers: {Authorization: 'Bearer fen-tok'},
    body: JSON.stringify({previous: 'Alındı', status: 'İnceleniyor'})
  });
  assert.equal(allowedPatch.status, 200);

  // Yanlış kategorili başvuru yeniden atanır -> actor ve hedef birim kaydedilir
  const reassignRes = await fetch(url + 'staff/' + code + '/reassign', {
    method: 'PATCH',
    headers: {Authorization: 'Bearer fen-tok'},
    body: JSON.stringify({category: 'Atık ve temizlik'})
  });
  assert.equal(reassignRes.status, 200);
  const reassigned = await reassignRes.json();
  assert.equal(reassigned.department, 'Temizlik İşleri Müdürlüğü');
  assert.equal(reassigned.actor, 'fen_personel');

  // Artık temizlik personeli kaydı görebilir
  const temizlikAfter = await (await fetch(url + 'staff', {
    headers: {Authorization: 'Bearer temizlik-tok'}
  })).json();
  assert.equal(temizlikAfter.length, 1);
  assert.equal(temizlikAfter[0].code, code);

  const tracked = await (await fetch(url + 'track/' + code)).json();
  assert.equal(tracked.events[1].actor, 'fen_personel');
  assert.match(tracked.events[2].status, /Yeniden Atandı/);
  assert.equal(tracked.events[2].actor, 'fen_personel');
});

test('8. Sınır dışı koordinat (400) ve disk kalıcılığı', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'kentbildir-'));
  const dbPath = join(dir, 'kent.sqlite');
  t.after(() => rmSync(dir, {recursive: true, force: true}));

  const s1 = application({database: dbPath, password: 'admin-pass'});
  await new Promise(done => s1.listen(0, '127.0.0.1', done));
  const url1 = 'http://127.0.0.1:' + s1.address().port + '/api/';

  const outOfBounds = await fetch(url1 + 'reports', {
    method: 'POST',
    body: JSON.stringify({...report, lat: 39.9334, lng: 32.8597})
  });
  assert.equal(outOfBounds.status, 400);

  const okRes = await fetch(url1 + 'reports', {
    method: 'POST',
    body: JSON.stringify(report)
  });
  assert.equal(okRes.status, 201);
  const {code} = await okRes.json();

  await new Promise(done => s1.close(done));

  // Yeni sunucu örneği aynı SQLite dosyasından veriyi okumalı
  const s2 = application({database: dbPath, password: 'admin-pass'});
  await new Promise(done => s2.listen(0, '127.0.0.1', done));
  t.after(() => new Promise(done => s2.close(done)));
  const url2 = 'http://127.0.0.1:' + s2.address().port + '/api/';

  const tracked = await (await fetch(url2 + 'track/' + code)).json();
  assert.equal(tracked.code, code);
  assert.equal(tracked.department, 'Fen İşleri Müdürlüğü');
});
