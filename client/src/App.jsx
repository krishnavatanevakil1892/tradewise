import { useState, useEffect, useContext, createContext, useCallback, useMemo } from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink, Link, useParams, Outlet } from 'react-router-dom';
import { BarChart, Bar, CartesianGrid, AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { LayoutDashboard, Search, Star, Briefcase, ReceiptText, LogOut, Trash2, RotateCcw, NotebookPen, BarChart3, Settings as Cog, Pencil } from 'lucide-react';
import { api, inr, getToken, setToken, setCurrency } from './api.js';

const Ctx = createContext();
const loadCur = () => api('/settings').then((s) => setCurrency(s.currency)).catch(() => {});
const useApp = () => useContext(Ctx);
const COLORS = ['#167D63', '#2F6FDE', '#E0A030', '#8A5CC2', '#DC5656', '#4FA9B8', '#8A94A6'];

function Provider({ children }) {
  const [user, setUser] = useState(null), [ready, setReady] = useState(!getToken()), [toasts, setToasts] = useState([]);
  useEffect(() => { if (getToken()) api('/auth/me').then(async (d) => { await loadCur(); setUser(d.user); }).catch(() => setToken(null)).finally(() => setReady(true)); }, []);
  const toast = useCallback((msg, kind = 'ok') => {
    const id = Math.random(); setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  const value = { user, toast, login: (d) => { setToken(d.token); loadCur().then(() => setUser(d.user)); }, logout: () => { setToken(null); setUser(null); } };
  return <Ctx.Provider value={value}>{ready ? children : <div className="center">Loading…</div>}
    <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className={'toast ' + t.kind}>{t.msg}</div>)}</div></Ctx.Provider>;
}

function useData(path) {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  const load = useCallback(() => api(path).then(setD).catch((e) => setErr(e.message)), [path]);
  useEffect(() => { setD(null); load(); }, [load]);
  return [d, load, err];
}
const Pnl = ({ v, pct }) => <span className={v >= 0 ? 'pos' : 'neg'}>{v >= 0 ? '+' : ''}{pct !== undefined ? pct.toFixed(2) + '%' : inr(v)}</span>;
const Empty = ({ title, hint, to, cta }) => <div className="empty"><b>{title}</b><p>{hint}</p>{to && <Link className="btn" to={to}>{cta}</Link>}</div>;
const Loading = () => <div className="skeleton">Loading…</div>;

function AuthPage() {
  const { login, toast } = useApp(), [mode, setMode] = useState('login'), [f, setF] = useState({ name: '', email: '', password: '' }), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { login(await api('/auth/' + mode, 'POST', f)); } catch (er) { toast(er.message, 'err'); } finally { setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <div className="auth">
    <aside className="auth-pitch"><h1>TradeWise</h1><p>Practise investing in Indian stocks with ₹10,00,000 of virtual cash. Every order is simulated; no real money is involved.</p></aside>
    <form className="auth-form" onSubmit={submit}>
      <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
      {mode === 'register' && <label>Full name<input value={f.name} onChange={set('name')} required /></label>}
      <label>Email<input type="email" value={f.email} onChange={set('email')} required /></label>
      <label>Password<input type="password" minLength={6} value={f.password} onChange={set('password')} required /></label>
      <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
      <p className="muted">{mode === 'login' ? 'New here?' : 'Already registered?'}{' '}
        <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); }}>{mode === 'login' ? 'Create an account' : 'Log in'}</a></p>
    </form></div>;
}

const NAV = [['/', 'Dashboard', LayoutDashboard], ['/market', 'Market', Search], ['/watchlist', 'Watchlist', Star], ['/portfolio', 'Portfolio', Briefcase], ['/transactions', 'History', ReceiptText], ['/journal', 'Journal', NotebookPen], ['/analytics', 'Analytics', BarChart3], ['/settings', 'Settings', Cog]];
function Shell() {
  const { user, logout } = useApp();
  if (!user) return <Navigate to="/login" replace />;
  return <div className="shell">
    <nav className="side"><div className="brand">TradeWise</div>
      {NAV.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon size={18} /><span>{label}</span></NavLink>)}
      <button className="link-btn side-out" onClick={logout}><LogOut size={18} /><span>Log out</span></button></nav>
    <div className="main"><header className="top"><span className="sim">Simulated market data · virtual money only</span><span>{user.name}</span></header>
      <main><Outlet /></main></div></div>;
}

const Stat = ({ label, children, sub }) => <div className="card stat"><span className="muted">{label}</span><strong>{children}</strong>{sub && <small>{sub}</small>}</div>;
const Money = ({ p }) => <>{inr(p)}</>;

function Dashboard() {
  const [s] = useData('/dashboard/summary'), [range, setRange] = useState('1M'), [perf] = useData('/dashboard/performance?range=' + range);
  if (!s) return <Loading />;
  const pie = s.holdings.map((h) => ({ name: h.symbol, value: h.value }));
  return <>
    <div className="grid4">
      <Stat label="Portfolio value" sub={<>Day <Pnl v={s.dayChange} /></>}><Money p={s.total} /></Stat>
      <Stat label="Available cash"><Money p={s.cash} /></Stat>
      <Stat label="Invested"><Money p={s.invested} /></Stat>
      <Stat label="Unrealized P&L"><Pnl v={s.pnl} /></Stat>
    </div>
    <div className="grid2">
      <section className="card"><div className="row"><h3>Performance</h3>
        <div className="seg">{['1W', '1M', '3M', '6M', '1Y', 'ALL'].map((r) => <button key={r} className={r === range ? 'on' : ''} onClick={() => setRange(r)}>{r}</button>)}</div></div>
        {perf ? <Chart data={perf} y="value" /> : <Loading />}</section>
      <section className="card"><h3>Allocation</h3>{pie.length ? <Donut data={pie} /> : <Empty title="No holdings yet" hint="Buy your first stock to see allocation." to="/market" cta="Explore market" />}</section>
    </div>
    <div className="grid2">
      <section className="card"><h3>Top holdings</h3>{s.holdings.length ? <table><tbody>{[...s.holdings].sort((a, b) => b.value - a.value).slice(0, 5).map((h) =>
        <tr key={h.symbol}><td><Link to={'/market/' + h.symbol}>{h.symbol}</Link></td><td className="r">{inr(h.value)}</td><td className="r"><Pnl v={h.pnl} pct={h.returnPct} /></td></tr>)}</tbody></table> : <p className="muted">Nothing held.</p>}</section>
      <section className="card"><h3>Recent transactions</h3>{s.recent.length ? <table><tbody>{s.recent.map((t) =>
        <tr key={t.id}><td><span className={'tag ' + t.type}>{t.type}</span> {t.symbol}</td><td className="r">{t.quantity} × {inr(t.price_paise)}</td></tr>)}</tbody></table> : <p className="muted">No trades yet.</p>}</section>
    </div>
    <section className="card"><div className="row"><h3>Watchlist</h3><Link to="/watchlist">View all</Link></div>
      {s.watchlist.length ? <StockTable rows={s.watchlist} /> : <p className="muted">Star a stock on the market page to track it here.</p>}</section>
  </>;
}

function Chart({ data, y }) {
  const lo = Math.min(...data.map((d) => d[y])), hi = Math.max(...data.map((d) => d[y]));
  return <div className="chart"><ResponsiveContainer><AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#167D63" stopOpacity=".18" /><stop offset="1" stopColor="#167D63" stopOpacity="0" /></linearGradient></defs>
    <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 11, fill: '#718096' }} minTickGap={40} axisLine={false} tickLine={false} />
    <YAxis domain={[lo * 0.995, hi * 1.005]} width={64} tickFormatter={(v) => inr(v, 0)} tick={{ fontSize: 11, fill: '#718096' }} axisLine={false} tickLine={false} />
    <Tooltip formatter={(v) => inr(v)} contentStyle={{ borderRadius: 6, border: '1px solid #E8EBF0' }} />
    <Area dataKey={y} stroke="#167D63" strokeWidth={2} fill="url(#g)" dot={false} /></AreaChart></ResponsiveContainer></div>;
}
const Donut = ({ data }) => <div className="donut"><div className="chart sm"><ResponsiveContainer><PieChart><Pie data={data} dataKey="value" innerRadius="60%" outerRadius="90%" paddingAngle={1}>
  {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v) => inr(v)} /></PieChart></ResponsiveContainer></div>
  <ul className="legend">{data.map((d, i) => <li key={d.name}><i style={{ background: COLORS[i % COLORS.length] }} />{d.name}</li>)}</ul></div>;

function StockTable({ rows, onRemove }) {
  return <div className="scroll"><table><thead><tr><th>Stock</th><th>Sector</th><th className="r">Price</th><th className="r">Change</th>{onRemove && <th />}</tr></thead><tbody>
    {rows.map((s) => <tr key={s.symbol}><td><Link to={'/market/' + s.symbol}><b>{s.symbol}</b></Link><div className="muted sm">{s.name}</div></td><td>{s.sector}</td>
      <td className="r">{inr(s.price)}</td><td className="r"><Pnl v={s.changePct} pct={s.changePct} /></td>
      {onRemove && <td className="r"><button className="icon" aria-label="Remove" onClick={() => onRemove(s.id)}><Trash2 size={16} /></button></td>}</tr>)}</tbody></table></div>;
}

function Market() {
  const [all] = useData('/stocks'), [q, setQ] = useState(''), [sec, setSec] = useState(''), [sort, setSort] = useState('symbol');
  const rows = useMemo(() => (all || []).filter((s) => (!sec || s.sector === sec) && (s.symbol + s.name).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => sort === 'symbol' ? a.symbol.localeCompare(b.symbol) : sort === 'price' ? b.price - a.price : b.changePct - a.changePct), [all, q, sec, sort]);
  if (!all) return <Loading />;
  return <section className="card"><div className="filters">
    <input placeholder="Search by name or symbol" value={q} onChange={(e) => setQ(e.target.value)} />
    <select value={sec} onChange={(e) => setSec(e.target.value)}><option value="">All sectors</option>{[...new Set(all.map((s) => s.sector))].map((x) => <option key={x}>{x}</option>)}</select>
    <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="symbol">Sort: A–Z</option><option value="price">Sort: Price</option><option value="change">Sort: % change</option></select></div>
    {rows.length ? <StockTable rows={rows} /> : <Empty title="No matches" hint="Try a different search or sector." />}</section>;
}

function StockDetail() {
  const { symbol } = useParams(), { toast } = useApp(), [d, load] = useData('/stocks/' + symbol), [qty, setQty] = useState('1'), [side, setSide] = useState('buy'), [busy, setBusy] = useState(false);
  if (!d) return <Loading />;
  const { stock: s } = d, n = parseInt(qty, 10) || 0;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api('/trades/' + side, 'POST', { symbol: s.symbol, quantity: n }); toast(`${side === 'buy' ? 'Bought' : 'Sold'} ${n} ${s.symbol} at ${inr(r.price)}`); load(); }
    catch (er) { toast(er.message, 'err'); } finally { setBusy(false); }
  };
  const watch = async () => { try { d.watchId ? await api('/watchlist/' + d.watchId, 'DELETE') : await api('/watchlist', 'POST', { symbol: s.symbol }); load(); } catch (er) { toast(er.message, 'err'); } };
  return <div className="grid2 wide">
    <section className="card"><div className="row"><div><h2>{s.symbol}</h2><span className="muted">{s.name} · {s.sector}</span></div>
      <button className="btn ghost" onClick={watch}><Star size={16} fill={d.watchId ? 'currentColor' : 'none'} /> {d.watchId ? 'Watching' : 'Watch'}</button></div>
      <div className="price">{inr(s.price)} <Pnl v={s.changePct} pct={s.changePct} /></div>
      <Chart data={d.history} y="price" /><p className="muted sm">Simulated 6-month history. Not real market data.</p></section>
    <form className="card order" onSubmit={submit}>
      <div className="seg full"><button type="button" className={side === 'buy' ? 'on' : ''} onClick={() => setSide('buy')}>Buy</button><button type="button" className={side === 'sell' ? 'on sell' : ''} onClick={() => setSide('sell')}>Sell</button></div>
      <label>Quantity<input type="number" min="1" step="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      <dl><dt>Market price</dt><dd>{inr(s.price)}</dd><dt>Order value</dt><dd><b>{inr(s.price * n)}</b></dd><dt>You own</dt><dd>{d.owned} shares</dd></dl>
      <button className={'btn ' + (side === 'sell' ? 'danger' : '')} disabled={busy || n < 1}>{busy ? 'Placing…' : `Confirm ${side}`}</button>
      <p className="muted sm">Executed at the simulated price. Balance is checked on the server.</p></form></div>;
}

function Watchlist() {
  const [rows, load] = useData('/watchlist'), [q, setQ] = useState(''), { toast } = useApp();
  if (!rows) return <Loading />;
  const shown = rows.filter((s) => (s.symbol + s.name).toLowerCase().includes(q.toLowerCase()));
  const remove = async (id) => { try { await api('/watchlist/' + id, 'DELETE'); load(); } catch (e) { toast(e.message, 'err'); } };
  return <section className="card"><div className="filters"><input placeholder="Search saved stocks" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {shown.length ? <StockTable rows={shown} onRemove={remove} /> : <Empty title="Your watchlist is empty" hint="Open any stock and choose Watch." to="/market" cta="Browse market" />}</section>;
}

function Portfolio() {
  const [p, ] = useData('/portfolio');
  if (!p) return <Loading />;
  const sectors = Object.entries(p.holdings.reduce((a, h) => ({ ...a, [h.sector]: (a[h.sector] || 0) + h.value }), {})).map(([name, value]) => ({ name, value }));
  return <>
    <div className="grid4"><Stat label="Current value"><Money p={p.current} /></Stat><Stat label="Invested"><Money p={p.invested} /></Stat><Stat label="Unrealized P&L"><Pnl v={p.pnl} /></Stat><Stat label="Cash"><Money p={p.cash} /></Stat></div>
    {p.holdings.length ? <>
      <section className="card scroll"><table><thead><tr><th>Stock</th><th className="r">Qty</th><th className="r">Avg price</th><th className="r">Price</th><th className="r">Invested</th><th className="r">Value</th><th className="r">P&L</th><th className="r">Return</th></tr></thead><tbody>
        {p.holdings.map((h) => <tr key={h.symbol}><td><Link to={'/market/' + h.symbol}><b>{h.symbol}</b></Link></td><td className="r">{h.quantity}</td><td className="r">{inr(h.avgPrice)}</td><td className="r">{inr(h.price)}</td>
          <td className="r">{inr(h.invested)}</td><td className="r">{inr(h.value)}</td><td className="r"><Pnl v={h.pnl} /></td><td className="r"><Pnl v={h.returnPct} pct={h.returnPct} /></td></tr>)}</tbody></table></section>
      <div className="grid2"><section className="card"><h3>By stock</h3><Donut data={p.holdings.map((h) => ({ name: h.symbol, value: h.value }))} /></section>
        <section className="card"><h3>By sector</h3><Donut data={sectors} /></section></div></>
      : <section className="card"><Empty title="No holdings yet" hint="Your positions will appear here after your first buy." to="/market" cta="Explore market" /></section>}
  </>;
}

function Transactions() {
  const [rows] = useData('/trades'), [q, setQ] = useState(''), [type, setType] = useState(''), [asc, setAsc] = useState(false);
  if (!rows) return <Loading />;
  const shown = rows.filter((t) => (!type || t.type === type) && (t.symbol + t.name).toLowerCase().includes(q.toLowerCase())).sort((a, b) => (asc ? a.id - b.id : b.id - a.id));
  return <section className="card"><div className="filters"><input placeholder="Search stock" value={q} onChange={(e) => setQ(e.target.value)} />
    <select value={type} onChange={(e) => setType(e.target.value)}><option value="">Buy & sell</option><option>BUY</option><option>SELL</option></select>
    <button className="btn ghost" onClick={() => setAsc(!asc)}>{asc ? 'Oldest first' : 'Newest first'}</button></div>
    {shown.length ? <div className="scroll"><table><thead><tr><th>Date</th><th>Stock</th><th>Type</th><th className="r">Qty</th><th className="r">Price</th><th className="r">Total</th></tr></thead><tbody>
      {shown.map((t) => <tr key={t.id}><td>{new Date(t.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td><b>{t.symbol}</b></td>
        <td><span className={'tag ' + t.type}>{t.type}</span></td><td className="r">{t.quantity}</td><td className="r">{inr(t.price_paise)}</td><td className="r">{inr(t.total_paise)}</td></tr>)}</tbody></table></div>
      : <Empty title="No transactions" hint="Executed orders appear here." to="/market" cta="Place a trade" />}
    <div className="foot"><ResetButton /></div></section>;
}

// Destructive action: requires an explicit second click before calling the API.
function ResetButton() {
  const { toast } = useApp(), [sure, setSure] = useState(false);
  const go = async () => { try { await api('/portfolio/reset', 'POST'); toast('Portfolio reset to ₹10,00,000'); setTimeout(() => location.assign('/'), 600); } catch (e) { toast(e.message, 'err'); } };
  return sure ? <span>Delete all trades and restore ₹10,00,000? <button className="btn danger" onClick={go}>Yes, reset</button> <button className="btn ghost" onClick={() => setSure(false)}>Cancel</button></span>
    : <button className="btn ghost" onClick={() => setSure(true)}><RotateCcw size={16} /> Reset virtual portfolio</button>;
}

function Journal() {
  const [rows, load] = useData('/journal'), [stocks] = useData('/stocks'), { toast } = useApp();
  const blank = { symbol: '', trade_type: 'BUY', strategy: '', reason: '', notes: '', entry: '', exit: '' };
  const [f, setF] = useState(blank), [eid, setEid] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    try { await api(eid ? '/journal/' + eid : '/journal', eid ? 'PUT' : 'POST', f); toast(eid ? 'Entry updated' : 'Entry saved'); setF(blank); setEid(null); load(); }
    catch (er) { toast(er.message, 'err'); }
  };
  const edit = (r) => { setEid(r.id); setF({ symbol: r.symbol, trade_type: r.trade_type, strategy: r.strategy || '', reason: r.reason || '', notes: r.notes || '', entry: r.entry_paise / 100, exit: r.exit_paise == null ? '' : r.exit_paise / 100 }); window.scrollTo(0, 0); };
  const del = async (id) => { if (!confirm('Delete this journal entry?')) return; try { await api('/journal/' + id, 'DELETE'); toast('Entry deleted'); load(); } catch (er) { toast(er.message, 'err'); } };
  return <>
    <form className="card jform" onSubmit={submit}><h3>{eid ? 'Edit entry' : 'New journal entry'}</h3>
      <div className="fgrid">
        <label>Stock<select value={f.symbol} onChange={set('symbol')} required><option value="">Select…</option>{(stocks || []).map((s) => <option key={s.symbol}>{s.symbol}</option>)}</select></label>
        <label>Trade type<select value={f.trade_type} onChange={set('trade_type')}><option>BUY</option><option>SELL</option></select></label>
        <label>Entry price (₹)<input type="number" step="0.01" min="0.01" value={f.entry} onChange={set('entry')} required /></label>
        <label>Exit price (₹, optional)<input type="number" step="0.01" min="0.01" value={f.exit} onChange={set('exit')} /></label>
        <label>Strategy<input value={f.strategy} onChange={set('strategy')} placeholder="e.g. Breakout" /></label>
        <label>Reason for trade<input value={f.reason} onChange={set('reason')} /></label></div>
      <label>Notes<textarea rows="3" value={f.notes} onChange={set('notes')} /></label>
      <div className="row"><button className="btn">{eid ? 'Save changes' : 'Add entry'}</button>{eid && <button type="button" className="btn ghost" onClick={() => { setEid(null); setF(blank); }}>Cancel</button>}</div></form>
    {!rows ? <Loading /> : rows.length ? rows.map((r) => <section className="card" key={r.id}><div className="row">
      <div><b>{r.symbol}</b> <span className={'tag ' + r.trade_type}>{r.trade_type}</span> <span className="muted sm">{new Date(r.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span></div>
      <div><button className="icon" aria-label="Edit" onClick={() => edit(r)}><Pencil size={16} /></button><button className="icon" aria-label="Delete" onClick={() => del(r.id)}><Trash2 size={16} /></button></div></div>
      <p className="sm">Entry {inr(r.entry_paise)}{r.exit_paise != null && <> · Exit {inr(r.exit_paise)}</>}{r.strategy && <> · {r.strategy}</>}</p>
      {r.reason && <p><b>Why:</b> {r.reason}</p>}{r.notes && <p className="muted">{r.notes}</p>}</section>)
      : <section className="card"><Empty title="No journal entries" hint="Record why you took a trade. Entries are separate from executed orders." /></section>}
  </>;
}

function Analytics() {
  const [a] = useData('/portfolio/analytics'), [p] = useData('/portfolio');
  if (!a || !p) return <Loading />;
  const tr = (t) => t ? <>{t.symbol} <Pnl v={t.r} /></> : '—';
  return <>
    <div className="grid4"><Stat label="Total trades" sub={`${a.closedTrades} sells`}>{a.totalTrades}</Stat>
      <Stat label="Win rate" sub={`${a.wins} winning · ${a.losses} losing`}>{a.winRate}%</Stat>
      <Stat label="Realized P&L"><Pnl v={a.realized} /></Stat><Stat label="Best / worst sale"><span className="sm">{tr(a.best)}<br />{tr(a.worst)}</span></Stat></div>
    <div className="grid2"><section className="card"><h3>Monthly realized P&L</h3>{a.monthly.length ? <div className="chart"><ResponsiveContainer><BarChart data={a.monthly}>
      <CartesianGrid vertical={false} stroke="#E8EBF0" /><XAxis dataKey="month" tick={{ fontSize: 11, fill: '#718096' }} axisLine={false} tickLine={false} />
      <YAxis width={64} tickFormatter={(v) => inr(v, 0)} tick={{ fontSize: 11, fill: '#718096' }} axisLine={false} tickLine={false} /><Tooltip formatter={(v) => inr(v)} />
      <Bar dataKey="pnl" radius={[3, 3, 0, 0]}>{a.monthly.map((m, i) => <Cell key={i} fill={m.pnl >= 0 ? '#15966B' : '#DC5656'} />)}</Bar></BarChart></ResponsiveContainer></div>
      : <Empty title="No closed trades yet" hint="Sell a holding to see realized results." to="/market" cta="Open market" />}</section>
      <section className="card"><h3>Portfolio allocation</h3>{p.holdings.length ? <Donut data={[...p.holdings.map((h) => ({ name: h.symbol, value: h.value })), { name: 'Cash', value: p.cash }]} /> : <p className="muted">Fully in cash.</p>}</section></div></>;
}

function SettingsPage() {
  const { toast, logout } = useApp(), [s] = useData('/settings'), [name, setName] = useState(null), [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  if (!s) return <Loading />;
  const save = async (body, msg, reload) => { try { await api('/settings', 'PUT', body); toast(msg); if (reload) setTimeout(() => location.reload(), 500); } catch (e) { toast(e.message, 'err'); } };
  return <div className="grid2">
    <section className="card"><h3>Profile</h3><label>Name<input value={name ?? s.name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Email<input value={s.email} disabled /></label><p className="muted sm">Member since {new Date(s.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</p>
      <button className="btn" onClick={() => save({ name: name ?? s.name }, 'Profile saved', true)}>Save profile</button></section>
    <section className="card"><h3>Display currency</h3><label>Currency<select defaultValue={s.currency} onChange={(e) => save({ currency: e.target.value }, 'Currency updated', true)}>
      <option value="INR">Indian rupee (₹)</option><option value="USD">US dollar ($)</option><option value="EUR">Euro (€)</option></select></label>
      <p className="muted sm">Display only, using fixed approximate rates. Trades are always in rupees.</p></section>
    <form className="card" onSubmit={(e) => { e.preventDefault(); save(pw, 'Password changed'); setPw({ currentPassword: '', newPassword: '' }); }}><h3>Change password</h3>
      <label>Current password<input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></label>
      <label>New password<input type="password" minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></label><button className="btn">Update password</button></form>
    <section className="card"><h3>Account</h3><p className="muted">Resetting deletes all trades and holdings and restores ₹10,00,000.</p><ResetButton /><div className="foot"><button className="btn ghost" onClick={logout}><LogOut size={16} /> Log out</button></div></section></div>;
}

export default function App() {
  return <BrowserRouter><Provider><Routes>
    <Route path="/login" element={<AuthGate />} />
    <Route element={<Shell />}><Route index element={<Dashboard />} /><Route path="market" element={<Market />} /><Route path="market/:symbol" element={<StockDetail />} />
      <Route path="watchlist" element={<Watchlist />} /><Route path="portfolio" element={<Portfolio />} /><Route path="transactions" element={<Transactions />} /><Route path="journal" element={<Journal />} /><Route path="analytics" element={<Analytics />} /><Route path="settings" element={<SettingsPage />} /></Route>
    <Route path="*" element={<Navigate to="/" />} /></Routes></Provider></BrowserRouter>;
}
const AuthGate = () => (useApp().user ? <Navigate to="/" replace /> : <AuthPage />);
