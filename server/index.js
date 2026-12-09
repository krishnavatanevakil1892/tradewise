import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from './db.js';
import { priceOn, today } from './prices.js';
import mountExtra from './extra.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const START_CASH = 100000000; // ₹10,00,000 in paise
const app = express();
app.use(cors());
app.use(express.json());

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const wrap = (fn) => (req, res, next) => { try { fn(req, res); } catch (e) { next(e); } };
const stocks = new Map(db.prepare('SELECT * FROM stocks').all().map((s) => [s.symbol, s]));
const quote = (s, off = 0) => priceOn(s.symbol, s.base_paise, today() + off);
const stockView = (s) => {
  const price = quote(s), prev = quote(s, -1);
  return { symbol: s.symbol, name: s.name, sector: s.sector, price, prevClose: prev, changePct: +(((price - prev) / prev) * 100).toFixed(2) };
};
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

// Security: every protected route derives the user id from the verified JWT, never from request input.
function auth(req, res, next) {
  try { req.uid = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).uid; next(); }
  catch { res.status(401).json({ error: 'Please log in again' }); }
}
const session = (id) => {
  const user = db.prepare('SELECT id,name,email FROM users WHERE id=?').get(id);
  return { token: jwt.sign({ uid: id }, SECRET, { expiresIn: '7d' }), user };
};

app.post('/api/auth/register', wrap((req, res) => {
  const { name, email, password } = req.body || {};
  if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 6)
    throw bad('Enter a name, a valid email and a password of 6+ characters');
  const mail = email.toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(mail)) throw bad('Email is already registered', 409);
  const id = db.transaction(() => {
    const uid = db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name.trim(), mail, bcrypt.hashSync(password, 10)).lastInsertRowid;
    db.prepare('INSERT INTO portfolios(user_id,cash_paise) VALUES(?,?)').run(uid, START_CASH);
    db.prepare('INSERT INTO user_settings(user_id) VALUES(?)').run(uid);
    return uid;
  })();
  res.status(201).json(session(id));
}));
app.post('/api/auth/login', wrap((req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(req.body?.email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(String(req.body?.password || ''), u.password_hash)) throw bad('Incorrect email or password', 401);
  res.json(session(u.id));
}));
app.get('/api/auth/me', auth, wrap((req, res) => res.json({ user: db.prepare('SELECT id,name,email FROM users WHERE id=?').get(req.uid) })));

// Stocks (public simulated data; still behind auth for consistency)
const listStocks = wrap((req, res) => {
  const q = String(req.query.q || '').toLowerCase(), sec = req.query.sector;
  res.json([...stocks.values()].filter((s) => (!sec || s.sector === sec) && (s.symbol + s.name).toLowerCase().includes(q)).map(stockView));
});
app.get('/api/stocks', auth, listStocks);
app.get('/api/stocks/search', auth, listStocks);
app.get('/api/stocks/:symbol', auth, wrap((req, res) => {
  const s = stocks.get(req.params.symbol.toUpperCase());
  if (!s) throw bad('Stock not found', 404);
  const d = today(), history = [];
  for (let i = 179; i >= 0; i--) history.push({ date: new Date((d - i) * 864e5).toISOString().slice(0, 10), price: priceOn(s.symbol, s.base_paise, d - i) });
  const owned = db.prepare('SELECT quantity FROM holdings WHERE user_id=? AND symbol=?').get(req.uid, s.symbol);
  const w = db.prepare('SELECT id FROM watchlists WHERE user_id=? AND symbol=?').get(req.uid, s.symbol);
  res.json({ stock: stockView(s), history, owned: owned?.quantity || 0, watchId: w?.id || null });
}));

// Watchlist
app.get('/api/watchlist', auth, wrap((req, res) =>
  res.json(db.prepare('SELECT id,symbol FROM watchlists WHERE user_id=? ORDER BY id DESC').all(req.uid).map((w) => ({ id: w.id, ...stockView(stocks.get(w.symbol)) })))));
app.post('/api/watchlist', auth, wrap((req, res) => {
  const s = stocks.get(String(req.body?.symbol || '').toUpperCase());
  if (!s) throw bad('Stock not found', 404);
  db.prepare('INSERT OR IGNORE INTO watchlists(user_id,symbol) VALUES(?,?)').run(req.uid, s.symbol);
  res.status(201).json({ id: db.prepare('SELECT id FROM watchlists WHERE user_id=? AND symbol=?').get(req.uid, s.symbol).id });
}));
app.delete('/api/watchlist/:id', auth, wrap((req, res) => {
  db.prepare('DELETE FROM watchlists WHERE id=? AND user_id=?').run(req.params.id, req.uid); // ownership enforced in SQL
  res.json({ ok: true });
}));

// Trading. Price is always taken from the server, never from the client.
// Average-cost method: holdings keep total invested paise; a sale removes cost proportionally.
const trade = (type) => wrap((req, res) => {
  const s = stocks.get(String(req.body?.symbol || '').toUpperCase()), qty = req.body?.quantity;
  if (!s) throw bad('Stock not found', 404);
  if (!Number.isInteger(qty) || qty < 1 || qty > 100000) throw bad('Quantity must be a whole number of 1 or more');
  const price = quote(s), total = price * qty;
  db.transaction(() => {
    const cash = db.prepare('SELECT cash_paise FROM portfolios WHERE user_id=?').get(req.uid).cash_paise;
    const h = db.prepare('SELECT * FROM holdings WHERE user_id=? AND symbol=?').get(req.uid, s.symbol);
    let realized = 0;
    if (type === 'BUY') {
      if (total > cash) throw bad('Not enough virtual cash for this order');
      db.prepare(`INSERT INTO holdings(user_id,symbol,quantity,invested_paise) VALUES(?,?,?,?)
        ON CONFLICT(user_id,symbol) DO UPDATE SET quantity=quantity+excluded.quantity, invested_paise=invested_paise+excluded.invested_paise`).run(req.uid, s.symbol, qty, total);
      db.prepare('UPDATE portfolios SET cash_paise=cash_paise-? WHERE user_id=?').run(total, req.uid);
    } else {
      if (!h || h.quantity < qty) throw bad('You cannot sell more shares than you own');
      const cost = Math.round((h.invested_paise * qty) / h.quantity);
      realized = total - cost;
      db.prepare('UPDATE holdings SET quantity=quantity-?, invested_paise=invested_paise-? WHERE id=?').run(qty, cost, h.id);
      db.prepare('UPDATE portfolios SET cash_paise=cash_paise+? WHERE user_id=?').run(total, req.uid);
    }
    db.prepare('INSERT INTO transactions(user_id,symbol,type,quantity,price_paise,total_paise,realized_paise) VALUES(?,?,?,?,?,?,?)').run(req.uid, s.symbol, type, qty, price, total, realized);
  }).immediate(); // takes the write lock up front so concurrent orders can't interleave
  res.status(201).json({ ok: true, price, total });
});
app.post('/api/trades/buy', auth, trade('BUY'));
app.post('/api/trades/sell', auth, trade('SELL'));
app.get('/api/trades', auth, wrap((req, res) =>
  res.json(db.prepare('SELECT * FROM transactions WHERE user_id=? ORDER BY id DESC').all(req.uid).map((t) => ({ ...t, name: stocks.get(t.symbol).name })))));

function portfolio(uid) {
  const cash = db.prepare('SELECT cash_paise FROM portfolios WHERE user_id=?').get(uid).cash_paise;
  const holdings = db.prepare('SELECT * FROM holdings WHERE user_id=? AND quantity>0').all(uid).map((h) => {
    const s = stocks.get(h.symbol), p = quote(s), value = p * h.quantity;
    return { symbol: s.symbol, name: s.name, sector: s.sector, quantity: h.quantity, avgPrice: Math.round(h.invested_paise / h.quantity), price: p,
      invested: h.invested_paise, value, pnl: value - h.invested_paise, returnPct: +(((value - h.invested_paise) / h.invested_paise) * 100).toFixed(2),
      dayChange: (p - quote(s, -1)) * h.quantity };
  });
  const invested = sum(holdings, (h) => h.invested), current = sum(holdings, (h) => h.value);
  return { cash, invested, current, total: cash + current, pnl: current - invested, dayChange: sum(holdings, (h) => h.dayChange), holdings };
}
app.get('/api/portfolio', auth, wrap((req, res) => res.json(portfolio(req.uid))));
app.get('/api/dashboard/summary', auth, wrap((req, res) => res.json({
  ...portfolio(req.uid),
  recent: db.prepare('SELECT * FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT 5').all(req.uid),
  watchlist: db.prepare('SELECT id,symbol FROM watchlists WHERE user_id=? ORDER BY id DESC LIMIT 5').all(req.uid).map((w) => stockView(stocks.get(w.symbol))),
})));
// Portfolio value per day, rebuilt by replaying the user's transactions against the deterministic price curve.
app.get('/api/dashboard/performance', auth, wrap((req, res) => {
  const days = { '1W': 7, '1M': 30, '3M': 90, '6M': 180 }[req.query.range] || 365;
  const txs = db.prepare('SELECT symbol,type,quantity,total_paise,created_at FROM transactions WHERE user_id=? ORDER BY id').all(req.uid)
    .map((t) => ({ ...t, day: Math.floor(Date.parse(t.created_at) / 864e5) }));
  const end = today(), out = [];
  for (let d = end - days + 1; d <= end; d++) {
    let cash = START_CASH; const q = {};
    for (const t of txs) { if (t.day > d) break; const sg = t.type === 'BUY' ? 1 : -1; cash -= sg * t.total_paise; q[t.symbol] = (q[t.symbol] || 0) + sg * t.quantity; }
    let v = cash; for (const sym in q) v += q[sym] * priceOn(sym, stocks.get(sym).base_paise, d);
    out.push({ date: new Date(d * 864e5).toISOString().slice(0, 10), value: v });
  }
  res.json(out);
}));
app.post('/api/portfolio/reset', auth, wrap((req, res) => {
  db.transaction(() => {
    db.prepare('DELETE FROM holdings WHERE user_id=?').run(req.uid);
    db.prepare('DELETE FROM transactions WHERE user_id=?').run(req.uid);
    db.prepare('UPDATE portfolios SET cash_paise=? WHERE user_id=?').run(START_CASH, req.uid);
  })();
  res.json({ ok: true });
}));

mountExtra(app, { db, auth, wrap, bad, stocks, bcrypt });

app.use((e, req, res, next) => {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong on the server' });
});
app.listen(process.env.PORT || 4000, () => console.log('TradeWise API on :' + (process.env.PORT || 4000)));
