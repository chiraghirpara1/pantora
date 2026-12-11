require('dotenv').config();
const express = require('express'), cors = require('cors'), Database = require('better-sqlite3');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), multer = require('multer');
const path = require('path'), fs = require('fs'), crypto = require('crypto');

const PORT = process.env.PORT || 5000, SECRET = process.env.JWT_SECRET;
if (!SECRET) { console.error('Missing JWT_SECRET in server/.env'); process.exit(1); }

fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
const db = new Database(path.join(__dirname, 'store.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY, email TEXT UNIQUE, hash TEXT);
CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT, price INTEGER, mrp INTEGER,
  description TEXT DEFAULT '', details TEXT DEFAULT '', sizes TEXT DEFAULT '[]', colors TEXT DEFAULT '[]',
  images TEXT DEFAULT '[]', sold_out INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, name TEXT, phone TEXT, address TEXT,
  items TEXT, total INTEGER, status TEXT DEFAULT 'New', created TEXT DEFAULT CURRENT_TIMESTAMP);`);

// First admin comes from .env (created once)
if (!db.prepare('SELECT 1 FROM admins').get() && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  db.prepare('INSERT INTO admins (email, hash) VALUES (?, ?)')
    .run(process.env.ADMIN_EMAIL.toLowerCase(), bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10));
  console.log('Admin created:', process.env.ADMIN_EMAIL);
}

const app = express();
app.use(cors()); app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const out = r => ({ ...r, sizes: JSON.parse(r.sizes), colors: JSON.parse(r.colors), images: JSON.parse(r.images), sold_out: !!r.sold_out });
const auth = (req, res, next) => {
  try { req.admin = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET); next(); }
  catch { res.status(401).json({ error: 'Admin login required' }); }
};

// --- Admin login (max 10 wrong tries per IP per 15 min)
const fails = {};
app.post('/api/login', (req, res) => {
  const ip = req.ip, f = fails[ip] || { n: 0, t: Date.now() };
  if (Date.now() - f.t > 9e5) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 10) return res.status(429).json({ error: 'Too many attempts. Try later.' });
  const a = db.prepare('SELECT * FROM admins WHERE email = ?').get(String(req.body.email || '').toLowerCase());
  if (!a || !bcrypt.compareSync(String(req.body.password || ''), a.hash)) {
    fails[ip] = { n: f.n + 1, t: f.t }; return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ token: jwt.sign({ id: a.id }, SECRET, { expiresIn: '7d' }) });
});

// --- Products (read: public, write: admin)
app.get('/api/products', (_, res) => res.json(db.prepare('SELECT * FROM products ORDER BY id DESC').all().map(out)));
const fields = b => [String(b.name || '').slice(0, 120), +b.price || 0, +b.mrp || 0, String(b.description || ''), String(b.details || ''),
  JSON.stringify(b.sizes || []), JSON.stringify(b.colors || []), JSON.stringify(b.images || []), b.sold_out ? 1 : 0];
app.post('/api/products', auth, (req, res) => {
  const r = db.prepare('INSERT INTO products (name,price,mrp,description,details,sizes,colors,images,sold_out) VALUES (?,?,?,?,?,?,?,?,?)').run(...fields(req.body));
  res.json(out(db.prepare('SELECT * FROM products WHERE id=?').get(r.lastInsertRowid)));
});
app.put('/api/products/:id', auth, (req, res) => {
  db.prepare('UPDATE products SET name=?,price=?,mrp=?,description=?,details=?,sizes=?,colors=?,images=?,sold_out=? WHERE id=?').run(...fields(req.body), req.params.id);
  res.json({ ok: true });
});
app.delete('/api/products/:id', auth, (req, res) => { db.prepare('DELETE FROM products WHERE id=?').run(req.params.id); res.json({ ok: true }); });

// --- Photo upload (admin only, images up to 5 MB)
const up = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, 'uploads'),
    filename: (_, f, cb) => cb(null, crypto.randomBytes(8).toString('hex') + path.extname(f.originalname).toLowerCase())
  }),
  limits: { fileSize: 5e6 },
  fileFilter: (_, f, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(f.mimetype))
});
app.post('/api/upload', auth, up.array('photos', 10), (req, res) => res.json({ urls: (req.files || []).map(f => '/uploads/' + f.filename) }));

// --- Orders (create: public, view/update: admin). Prices are re-read from the database.
app.post('/api/orders', (req, res) => {
  const { name, phone, address, items } = req.body;
  if (!name || !/^\d{10,12}$/.test(String(phone || '').replace(/\D/g, '')) || !address || !Array.isArray(items) || !items.length)
    return res.status(400).json({ error: 'Please fill name, phone, address and add items.' });
  let total = 0; const lines = [];
  for (const i of items) {
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(i.id);
    const q = Math.max(1, Math.min(20, +i.qty || 1));
    if (!p || p.sold_out) return res.status(400).json({ error: 'An item is unavailable.' });
    total += p.price * q; lines.push({ id: p.id, name: p.name, price: p.price, color: i.color, size: i.size, qty: q });
  }
  const r = db.prepare('INSERT INTO orders (name,phone,address,items,total) VALUES (?,?,?,?,?)')
    .run(String(name).slice(0, 80), String(phone).replace(/\D/g, ''), String(address).slice(0, 400), JSON.stringify(lines), total);
  res.json({ id: r.lastInsertRowid, total, items: lines });
});
app.get('/api/orders', auth, (_, res) => res.json(db.prepare('SELECT * FROM orders ORDER BY id DESC').all().map(o => ({ ...o, items: JSON.parse(o.items) }))));
app.patch('/api/orders/:id', auth, (req, res) => {
  if (!['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'].includes(req.body.status)) return res.status(400).json({ error: 'Bad status' });
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(req.body.status, req.params.id); res.json({ ok: true });
});

// --- Serve the built website (after `npm run build` in client)
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html'))); }

app.listen(PORT, () => console.log('Store running on http://localhost:' + PORT));
