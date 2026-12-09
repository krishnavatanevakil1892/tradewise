// Priority-2 routes: journal, analytics, settings. Every query is scoped by user_id from the JWT.
export default function mount(app, { db, auth, wrap, bad, stocks, bcrypt }) {
  const toP = (v) => (v === '' || v == null ? null : Math.round(Number(v) * 100));
  const entry = (b) => {
    const symbol = String(b.symbol || '').toUpperCase(), e = toP(b.entry), x = toP(b.exit);
    if (!stocks.has(symbol)) throw bad('Choose a valid stock');
    if (!['BUY', 'SELL'].includes(b.trade_type)) throw bad('Trade type must be BUY or SELL');
    if (!(e > 0) || (x !== null && !(x > 0))) throw bad('Enter a valid entry price (and exit price if used)');
    return [symbol, b.trade_type, String(b.strategy || '').slice(0, 100), String(b.reason || '').slice(0, 1000), String(b.notes || '').slice(0, 2000), e, x];
  };
  // Journal entries are notes only; they never touch holdings, cash or transactions.
  app.get('/api/journal', auth, wrap((req, res) => res.json(db.prepare('SELECT * FROM trading_journal WHERE user_id=? ORDER BY id DESC').all(req.uid))));
  app.post('/api/journal', auth, wrap((req, res) => {
    const id = db.prepare('INSERT INTO trading_journal(user_id,symbol,trade_type,strategy,reason,notes,entry_paise,exit_paise) VALUES(?,?,?,?,?,?,?,?)').run(req.uid, ...entry(req.body || {})).lastInsertRowid;
    res.status(201).json({ id });
  }));
  app.put('/api/journal/:id', auth, wrap((req, res) => {
    const r = db.prepare('UPDATE trading_journal SET symbol=?,trade_type=?,strategy=?,reason=?,notes=?,entry_paise=?,exit_paise=? WHERE id=? AND user_id=?').run(...entry(req.body || {}), req.params.id, req.uid);
    if (!r.changes) throw bad('Entry not found', 404);
    res.json({ ok: true });
  }));
  app.delete('/api/journal/:id', auth, wrap((req, res) => {
    if (!db.prepare('DELETE FROM trading_journal WHERE id=? AND user_id=?').run(req.params.id, req.uid).changes) throw bad('Entry not found', 404);
    res.json({ ok: true });
  }));

  // A "trade" for win/loss purposes is a completed SELL; its profit (realized_paise) was fixed at execution time.
  app.get('/api/portfolio/analytics', auth, wrap((req, res) => {
    const tx = db.prepare('SELECT symbol,type,realized_paise r,created_at FROM transactions WHERE user_id=?').all(req.uid);
    const sells = tx.filter((t) => t.type === 'SELL'), sorted = [...sells].sort((a, b) => b.r - a.r), byM = {};
    sells.forEach((t) => { const m = t.created_at.slice(0, 7); byM[m] = (byM[m] || 0) + t.r; });
    const wins = sells.filter((t) => t.r > 0).length, losses = sells.filter((t) => t.r < 0).length;
    res.json({ totalTrades: tx.length, closedTrades: sells.length, wins, losses, winRate: wins + losses ? +((wins / (wins + losses)) * 100).toFixed(1) : 0,
      realized: sells.reduce((a, t) => a + t.r, 0), best: sorted[0] || null, worst: sorted.length ? sorted[sorted.length - 1] : null,
      monthly: Object.entries(byM).sort().map(([month, pnl]) => ({ month, pnl })) });
  }));

  app.get('/api/settings', auth, wrap((req, res) => res.json(db.prepare('SELECT u.name,u.email,u.created_at,s.currency FROM users u JOIN user_settings s ON s.user_id=u.id WHERE u.id=?').get(req.uid))));
  app.put('/api/settings', auth, wrap((req, res) => {
    const { name, currency, currentPassword, newPassword } = req.body || {};
    if (currency !== undefined) {
      if (!['INR', 'USD', 'EUR'].includes(currency)) throw bad('Unsupported currency');
      db.prepare('UPDATE user_settings SET currency=? WHERE user_id=?').run(currency, req.uid);
    }
    if (name !== undefined) {
      if (!String(name).trim()) throw bad('Name cannot be empty');
      db.prepare('UPDATE users SET name=? WHERE id=?').run(String(name).trim(), req.uid);
    }
    if (newPassword !== undefined) {
      if (String(newPassword).length < 6) throw bad('New password must be 6+ characters');
      const u = db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.uid);
      if (!bcrypt.compareSync(String(currentPassword || ''), u.password_hash)) throw bad('Current password is incorrect');
      db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(String(newPassword), 10), req.uid);
    }
    res.json({ ok: true });
  }));
}
