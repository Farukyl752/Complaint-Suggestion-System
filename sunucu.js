import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes, timingSafeEqual, createHash} from 'node:crypto';
import {mkdirSync, readFileSync} from 'node:fs';
import {dirname, extname, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {departments, allDepartments, statuses, validReport, prioritize} from './basvuru-kurallari.js';
import {orderComplaintList} from './complaint_ordering.js';

const publicDir = fileURLToPath(new URL('./arayuz', import.meta.url));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};
const digest = value => createHash('sha256').update(String(value ?? '')).digest();

const UNIT_SLUGS = Object.freeze({
  'Fen İşleri Müdürlüğü': 'fen-isleri',
  'Temizlik İşleri Müdürlüğü': 'temizlik-isleri',
  'Park ve Bahçeler Müdürlüğü': 'park-bahceler',
  'Su ve Kanalizasyon Birimi': 'su-kanalizasyon',
  'Ulaşım Hizmetleri Müdürlüğü': 'ulasim-hizmetleri',
  'Vatandaş İletişim Birimi': 'vatandas-iletisim'
});

function buildStaffAccounts(adminPassword, customAccounts) {
  const accounts = [];
  const secretBase = adminPassword || 'dev-admin-secret';

  // Genel koordinatör (admin)
  accounts.push({
    username: 'koordinator',
    role: 'admin',
    department: null,
    token: adminPassword || 'admin-token'
  });

  // 6 müdürlük / birim hesabı
  for (const dept of allDepartments) {
    const slug = UNIT_SLUGS[dept] || dept.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const override = customAccounts?.[slug] || customAccounts?.[dept];
    accounts.push({
      username: override?.username || slug,
      role: 'staff',
      department: dept,
      token: override?.token || `${slug}-token-${createHash('sha256').update(`${secretBase}:${dept}`).digest('hex').slice(0, 12)}`
    });
  }

  return accounts;
}

function authenticateStaff(authHeader, accounts) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const provided = authHeader.slice('Bearer '.length);
  for (const acc of accounts) {
    if (timingSafeEqual(digest(provided), digest(acc.token))) {
      return acc;
    }
  }
  return null;
}

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64000) throw Error('input');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString();
  return text ? JSON.parse(text) : {};
}

export function application({database, password, key, geminiKey, model = 'gpt-4o-mini', staffAccounts}) {
  if (database !== ':memory:') mkdirSync(dirname(database), {recursive: true});
  const db = new DatabaseSync(database);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS reports (
      code TEXT PRIMARY KEY, kind TEXT, category TEXT, department TEXT, description TEXT,
      lat REAL, lng REAL, score INTEGER, reason TEXT, source TEXT, status TEXT, created TEXT,
      region TEXT DEFAULT '', model TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, code TEXT REFERENCES reports(code), status TEXT, at TEXT, actor TEXT DEFAULT 'sistem');`);

  try { db.exec(`ALTER TABLE reports ADD COLUMN region TEXT DEFAULT ''`); } catch { /* var */ }
  try { db.exec(`ALTER TABLE reports ADD COLUMN model TEXT DEFAULT ''`); } catch { /* var */ }
  try { db.exec(`ALTER TABLE events ADD COLUMN actor TEXT DEFAULT 'sistem'`); } catch { /* var */ }

  const accounts = buildStaffAccounts(password, staffAccounts);
  const activeKey = geminiKey || key;
  const activeModel = geminiKey && (!model || model === 'gpt-4o-mini') ? 'gemini-2.5-flash' : model;

  const server = http.createServer(async (req, res) => {
    function json(status, value) {
      res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
      res.end(JSON.stringify(value));
    }
    try {
      const path = new URL(req.url, 'http://localhost').pathname;

      let staff = null;
      if (path.startsWith('/api/staff')) {
        staff = authenticateStaff(req.headers.authorization, accounts);
        if (!staff) {
          return json(401, {error: 'Personel kimliği veya parolası geçersiz.'});
        }
      }

      if (path === '/api/config' && req.method === 'GET') {
        return json(200, {departments, statuses});
      }

      if (path === '/api/reports' && req.method === 'POST') {
        const r = await body(req);
        if (!validReport(r)) {
          return json(400, {error: 'Tür, kategori, Adana hizmet sınırı içi konum ve açıklama alanlarını kontrol edin.'});
        }
        const p = await prioritize(r, activeKey, activeModel);
        const code = 'KB-' + randomBytes(10).toString('hex').toUpperCase();
        const now = new Date().toISOString();
        const region = typeof r.region === 'string' ? r.region.trim() : '';
        db.exec('BEGIN');
        try {
          db.prepare(
            `INSERT INTO reports (code,kind,category,department,description,lat,lng,score,reason,source,status,created,region,model)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
          ).run(
            code, r.kind, r.category, departments[r.category], r.description.trim(),
            r.lat, r.lng, p.score, p.reason, p.source, statuses[0], now, region, p.model || ''
          );
          db.prepare('INSERT INTO events(code,status,at,actor) VALUES (?,?,?,?)').run(code, statuses[0], now, 'vatandas');
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        return json(201, {code, department: departments[r.category], region});
      }

      if (path.startsWith('/api/track/') && req.method === 'GET') {
        const code = path.slice('/api/track/'.length).toUpperCase();
        const r = db.prepare('SELECT code,kind,category,department,region,status,created FROM reports WHERE code=?').get(code);
        if (!r) return json(404, {error: 'Bu numarayla eşleşen başvuru bulunamadı.'});
        r.events = db.prepare('SELECT status,at,actor FROM events WHERE code=? ORDER BY id').all(code);
        return json(200, r);
      }

      if (path === '/api/staff' && req.method === 'GET') {
        if (staff.role === 'admin') {
          return json(200, db.prepare('SELECT * FROM reports ORDER BY score DESC, created').all());
        }
        return json(
          200,
          db.prepare('SELECT * FROM reports WHERE department=? ORDER BY score DESC, created').all(staff.department)
        );
      }

      if (path === '/api/staff/reorder' && req.method === 'POST') {
        const current = staff.role === 'admin'
          ? db.prepare('SELECT * FROM reports ORDER BY score DESC, created').all()
          : db.prepare('SELECT * FROM reports WHERE department=? ORDER BY score DESC, created').all(staff.department);
        const ordered = await orderComplaintList(current, geminiKey || activeKey, activeModel);
        db.exec('BEGIN');
        try {
          const stmt = db.prepare('UPDATE reports SET score=?, reason=?, source=?, model=? WHERE code=?');
          for (const item of ordered) {
            if (item.code && Number.isInteger(item.score)) {
              stmt.run(item.score, item.reason, item.source, item.model || '', item.code);
            }
          }
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        return json(
          200,
          staff.role === 'admin'
            ? db.prepare('SELECT * FROM reports ORDER BY score DESC, created').all()
            : db.prepare('SELECT * FROM reports WHERE department=? ORDER BY score DESC, created').all(staff.department)
        );
      }

      // Birim yeniden atama ucu: PATCH /api/staff/:code/reassign
      if (path.startsWith('/api/staff/') && path.endsWith('/reassign') && req.method === 'PATCH') {
        const code = path.slice('/api/staff/'.length, -'/reassign'.length);
        const existing = db.prepare('SELECT * FROM reports WHERE code=?').get(code);
        if (!existing) return json(404, {error: 'Başvuru bulunamadı.'});

        if (staff.role !== 'admin' && existing.department !== staff.department) {
          return json(403, {error: 'Başka birimin başvurusunu yeniden atama yetkiniz yok.'});
        }

        const payload = await body(req);
        const nextCategory = payload.category ?? existing.category;
        const nextDepartment = payload.department
          ? payload.department
          : (Object.hasOwn(departments, nextCategory) ? departments[nextCategory] : null);

        if (!nextDepartment || !allDepartments.includes(nextDepartment)) {
          return json(400, {error: 'Geçerli bir hedef müdürlük veya kategori belirtin.'});
        }

        const now = new Date().toISOString();
        db.exec('BEGIN');
        try {
          db.prepare('UPDATE reports SET category=?, department=? WHERE code=?').run(nextCategory, nextDepartment, code);
          db.prepare('INSERT INTO events(code,status,at,actor) VALUES (?,?,?,?)').run(
            code,
            `Yeniden Atandı (${nextDepartment})`,
            now,
            staff.username
          );
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }

        return json(200, {code, category: nextCategory, department: nextDepartment, actor: staff.username});
      }

      // Durum güncelleme ucu: PATCH /api/staff/:code
      if (path.startsWith('/api/staff/') && req.method === 'PATCH') {
        const code = path.slice('/api/staff/'.length);
        const existing = db.prepare('SELECT * FROM reports WHERE code=?').get(code);
        if (!existing) return json(404, {error: 'Başvuru bulunamadı.'});

        if (staff.role !== 'admin' && existing.department !== staff.department) {
          return json(403, {error: 'Başka birimin başvurusunu güncelleme yetkiniz yok.'});
        }

        const {status, previous} = await body(req);
        if (!statuses.includes(previous) || statuses.indexOf(status) !== statuses.indexOf(previous) + 1) {
          return json(400, {error: 'Sıradaki durumu seçin.'});
        }

        db.exec('BEGIN');
        try {
          const change = db.prepare('UPDATE reports SET status=? WHERE code=? AND status=?').run(status, code, previous);
          if (!change.changes) {
            db.exec('ROLLBACK');
            return json(409, {error: 'Kayıt değişti. Listeyi yenileyin.'});
          }
          db.prepare('INSERT INTO events(code,status,at,actor) VALUES (?,?,?,?)').run(
            code,
            status,
            new Date().toISOString(),
            staff.username
          );
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        return json(200, {status, actor: staff.username});
      }

      if (req.method === 'GET') {
        const file = resolve(publicDir, '.' + (path === '/' ? '/ana-sayfa.html' : path));
        if (file.startsWith(resolve(publicDir) + sep) && mime[extname(file)]) {
          try {
            const bytes = readFileSync(file);
            res.writeHead(200, {'Content-Type': mime[extname(file)], 'Referrer-Policy': 'strict-origin-when-cross-origin'});
            return res.end(bytes);
          } catch { /* Bilinmeyen dosya */ }
        }
      }
      json(404, {error: 'Bulunamadı.'});
    } catch (error) {
      const invalid = error instanceof SyntaxError || error.message === 'input' || error instanceof TypeError;
      json(invalid ? 400 : 500, {error: invalid ? 'Geçersiz istek.' : 'İşlem tamamlanamadı.'});
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const password = process.env.ADMIN_PASSWORD || randomBytes(16).toString('hex');
  if (!process.env.ADMIN_PASSWORD) console.log('Geçici koordinatör parolası:', password);
  const port = Number(process.env.PORT || 3000);
  const customAccounts = process.env.STAFF_ACCOUNTS_JSON ? JSON.parse(process.env.STAFF_ACCOUNTS_JSON) : undefined;
  application({
    database: 'data/kent.db',
    password,
    key: process.env.OPENAI_API_KEY,
    geminiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || process.env.OPENAI_MODEL || undefined,
    staffAccounts: customAccounts
  }).listen(port, () => console.log(`KentBildir: http://127.0.0.1:${port} (veya http://localhost:${port})`));
}
