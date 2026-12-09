import Database from 'better-sqlite3';
import { SEED } from './prices.js';

const db = new Database(process.env.DB_PATH || 'tradewise.db');
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

// All money is stored as integer paise (₹1 = 100 paise) to avoid floating-point errors.
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE IF NOT EXISTS portfolios(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  cash_paise INTEGER NOT NULL CHECK(cash_paise >= 0));
CREATE TABLE IF NOT EXISTS stocks(symbol TEXT PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL, base_paise INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS holdings(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL REFERENCES stocks(symbol), quantity INTEGER NOT NULL CHECK(quantity >= 0),
  invested_paise INTEGER NOT NULL CHECK(invested_paise >= 0), UNIQUE(user_id, symbol));
CREATE TABLE IF NOT EXISTS transactions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL REFERENCES stocks(symbol), type TEXT NOT NULL CHECK(type IN ('BUY','SELL')),
  quantity INTEGER NOT NULL CHECK(quantity > 0), price_paise INTEGER NOT NULL, total_paise INTEGER NOT NULL,
  realized_paise INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, created_at);
CREATE TABLE IF NOT EXISTS watchlists(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL REFERENCES stocks(symbol), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(user_id, symbol));
CREATE TABLE IF NOT EXISTS trading_journal(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL, trade_type TEXT NOT NULL, strategy TEXT, reason TEXT, notes TEXT, entry_paise INTEGER, exit_paise INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE IF NOT EXISTS user_settings(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, currency TEXT NOT NULL DEFAULT 'INR');
`);
const ins = db.prepare('INSERT OR IGNORE INTO stocks VALUES(?,?,?,?)');
SEED.forEach(([s, n, sec, b]) => ins.run(s, n, sec, b * 100));
export default db;
